import logging
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.api.deps import get_current_user
from app.core.database import get_db
from app.core.google_auth import (
    SENHA_SEM_USO,
    GoogleIndisponivel,
    TokenGoogleInvalido,
    banco_pronto_para_google,
    google_ativo,
    verificar_token_google,
)
from app.core.security import (
    create_access_token,
    get_client_ip,
    get_password_hash,
    login_account_limiter,
    login_rate_limiter,
    password_change_limiter,
    register_rate_limiter,
    verify_password,
)
from app.models.user import User
from app.schemas.user import (
    GoogleLoginRequest,
    GoogleLoginResponse,
    LoginRequest,
    Token,
    UserCreate,
    UserResponse,
    UserUpdate,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["Autenticação"])

IDADE_MINIMA = 18


@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Cadastrar novo tutor",
)
def register(request: Request, user_in: UserCreate, db: Session = Depends(get_db)):
    """
    Cadastra um novo tutor com validação de unicidade de e-mail e hash seguro de senha.
    Protegido por rate limiting para mitigar abusos e criação automatizada em massa.
    """
    client_ip = get_client_ip(request)
    if not register_rate_limiter.is_allowed(client_ip):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Muitas tentativas de cadastro. Por favor, aguarde alguns minutos.",
        )

    existing_user = db.query(User).filter(User.email == user_in.email.lower()).first()
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Já existe um usuário cadastrado com este e-mail.",
        )

    user = User(
        nome=user_in.nome,
        email=user_in.email.lower(),
        senha_hash=get_password_hash(user_in.senha),
        telefone=user_in.telefone,
    )
    try:
        db.add(user)
        db.commit()
        db.refresh(user)
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Já existe um usuário cadastrado com este e-mail.",
        )
    return user


@router.post(
    "/login",
    response_model=Token,
    summary="Autenticar tutor e obter token JWT",
)
def login(request: Request, login_data: LoginRequest, db: Session = Depends(get_db)):
    """
    Autentica um tutor com e-mail e senha, retornando um Bearer token JWT.
    Protegido contra ataques de força bruta por rate limiting por IP.
    """
    client_ip = get_client_ip(request)
    if not login_rate_limiter.is_allowed(client_ip):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Muitas tentativas de login consecutivas. Por favor, aguarde um minuto.",
        )

    account_key = f"tutor:{login_data.email.lower()}"
    if not login_account_limiter.is_allowed(account_key):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Muitas tentativas para esta conta. Por favor, aguarde alguns minutos.",
        )

    user = db.query(User).filter(User.email == login_data.email.lower()).first()
    if not user or not verify_password(login_data.senha, user.senha_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="E-mail ou senha incorretos.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    login_account_limiter.reset(account_key)
    token = create_access_token(subject=user.id)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": user,
    }


@router.post(
    "/google",
    response_model=GoogleLoginResponse,
    summary="Entrar com a conta Google (tutores)",
)
def login_google(request: Request, dados: GoogleLoginRequest, db: Session = Depends(get_db)):
    """
    Confere o token do botão oficial do Google e entra, cria ou liga a conta do tutor.
    Sem GOOGLE_CLIENT_ID a rota não existe (404). A conta é reconhecida pelo identificador
    do Google (sub), nunca só pelo e-mail.
    """
    if not google_ativo():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not Found")

    client_ip = get_client_ip(request)
    if not login_rate_limiter.is_allowed(client_ip):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Muitas tentativas de login consecutivas. Por favor, aguarde um minuto.",
        )

    if not banco_pronto_para_google(db.connection()):
        logger.error("Entrada com Google recusada: o banco ainda não tem users.google_sub com índice único.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="A entrada com Google não está disponível agora. Entre com e-mail e senha.",
        )

    try:
        google = verificar_token_google(dados.credential)
    except GoogleIndisponivel:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Não foi possível falar com o Google agora. Tente de novo em instantes.",
        )
    except TokenGoogleInvalido:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Não foi possível confirmar a sua conta Google. Tente de novo.",
        )

    # 1. Conta Google já ligada: entra. O e-mail do LivePet não muda.
    user = db.query(User).filter(User.google_sub == google["sub"]).first()
    if user:
        return _sessao_google(user)

    user = db.query(User).filter(User.email == google["email"]).first()

    # 2. O e-mail já tem conta no LivePet: só liga com a senha do LivePet, uma vez.
    if user:
        if user.google_sub:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Esta conta já está ligada a outra conta Google. Fale com o suporte.",
            )
        if not dados.senha:
            return {"status": "ligar", "email": user.email}

        account_key = f"tutor:{user.email}"
        if not login_account_limiter.is_allowed(account_key):
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Muitas tentativas para esta conta. Por favor, aguarde alguns minutos.",
            )
        if not verify_password(dados.senha, user.senha_hash):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Senha incorreta.",
            )
        user.google_sub = google["sub"]
        _gravar_google(db, user)
        login_account_limiter.reset(account_key)
        return _sessao_google(user)

    # 3. Conta nova: só depois da idade mínima e dos dois aceites.
    if dados.data_nascimento is None or not dados.aceite_termos or not dados.aceite_privacidade:
        return {"status": "cadastro", "email": google["email"], "nome": google["nome"] or None}

    idade = _idade_em_anos(dados.data_nascimento)
    if idade < 0 or idade > 120:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Confira a data de nascimento.",
        )
    if idade < IDADE_MINIMA:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="É preciso ter 18 anos ou mais para criar uma conta.",
        )

    if not register_rate_limiter.is_allowed(client_ip):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Muitas tentativas de cadastro. Por favor, aguarde alguns minutos.",
        )

    nome = google["nome"][:150].strip()
    if len(nome) < 2:
        nome = google["email"].split("@")[0][:150]
    if len(nome) < 2:
        nome = "Tutor"
    user = User(
        nome=nome,
        email=google["email"],
        senha_hash=SENHA_SEM_USO,
        google_sub=google["sub"],
    )
    _gravar_google(db, user)
    return _sessao_google(user)


def _idade_em_anos(nascimento: date) -> int:
    hoje = datetime.now(timezone(timedelta(hours=-3))).date()  # horário de Brasília
    return hoje.year - nascimento.year - ((hoje.month, hoje.day) < (nascimento.month, nascimento.day))


def _gravar_google(db: Session, user: User) -> None:
    try:
        db.add(user)
        db.commit()
        db.refresh(user)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Não foi possível concluir a entrada com Google. Tente de novo.",
        )


def _sessao_google(user: User) -> dict:
    return {
        "status": "ok",
        "access_token": create_access_token(subject=user.id),
        "token_type": "bearer",
        "user": user,
    }


@router.get(
    "/me",
    response_model=UserResponse,
    summary="Consultar dados do tutor autenticado",
)
def get_me(current_user: User = Depends(get_current_user)):
    """Retorna os dados cadastrais do tutor associado ao token JWT ativo."""
    return current_user


@router.put(
    "/me",
    response_model=UserResponse,
    summary="Atualizar dados do perfil do tutor autenticado",
)
def update_me(
    user_in: UserUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Atualiza informações do perfil do tutor autenticado (nome, telefone, foto, cidade, estado, canil, bio).
    Para trocar a senha é preciso informar a senha atual (senha_atual).
    """
    if user_in.senha is not None:
        limit_key = f"senha:{current_user.id}"
        if not password_change_limiter.is_allowed(limit_key):
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Muitas tentativas de troca de senha. Por favor, aguarde alguns minutos.",
            )
        if not user_in.senha_atual or not verify_password(user_in.senha_atual, current_user.senha_hash):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Senha atual incorreta.",
            )
        password_change_limiter.reset(limit_key)

    if user_in.nome is not None:
        current_user.nome = user_in.nome
    if user_in.telefone is not None:
        current_user.telefone = user_in.telefone
    if user_in.foto_url is not None:
        current_user.foto_url = user_in.foto_url
    if user_in.cidade is not None:
        current_user.cidade = user_in.cidade
    if user_in.estado is not None:
        current_user.estado = user_in.estado
    if user_in.nome_canil is not None:
        current_user.nome_canil = user_in.nome_canil
    if user_in.bio is not None:
        current_user.bio = user_in.bio
    if user_in.senha is not None:
        current_user.senha_hash = get_password_hash(user_in.senha)

    db.add(current_user)
    db.commit()
    db.refresh(current_user)
    return current_user

