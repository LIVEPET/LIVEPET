from typing import Optional

from fastapi import APIRouter, Body, Depends, HTTPException, Request, status
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.api.deps import get_current_user
from app.core.config import settings
from app.core.database import get_db
from app.core.exclusao_conta import excluir_conta
from app.core.google_login import (
    SENHA_INDISPONIVEL,
    GoogleIndisponivel,
    TokenGoogleInvalido,
    conferir_credential,
    nome_para_a_conta,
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
from app.models.user_photo import UserPhoto
from app.schemas.user import (
    ExclusaoContaRequest,
    GoogleLoginRequest,
    LoginRequest,
    Token,
    UserCreate,
    UserPhotoCreate,
    UserPhotoResponse,
    UserResponse,
    UserUpdate,
)

router = APIRouter(prefix="/auth", tags=["Autenticação"])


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


MENSAGEM_GOOGLE_SEM_ACEITE = "Para criar sua conta, aceite os Termos de Uso e a Política de Privacidade."
CODIGO_GOOGLE_SEM_ACEITE = "aceite_termos_obrigatorio"
MENSAGEM_GOOGLE_INVALIDO = "Não foi possível entrar com o Google. Tente de novo."


@router.post(
    "/google",
    response_model=Token,
    summary="Entrar ou criar conta com o Google",
)
def login_google(request: Request, dados: GoogleLoginRequest, db: Session = Depends(get_db)):
    """
    Recebe o ID token do Google ("credential"), confere com a biblioteca oficial (assinatura, validade,
    público = ID do cliente, emissor) e exige e-mail verificado pelo Google.
    E-mail já cadastrado: entra nessa conta. E-mail novo: cria a conta sem senha, desde que o aceite dos
    Termos venha junto. A resposta é a mesma do login com e-mail e senha.
    Sem GOOGLE_CLIENT_ID no servidor, responde 503 e nada mais muda.
    """
    if not settings.GOOGLE_CLIENT_ID:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="O login com Google não está ligado neste momento.",
        )

    client_ip = get_client_ip(request)
    if not login_rate_limiter.is_allowed(client_ip):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Muitas tentativas de login consecutivas. Por favor, aguarde um minuto.",
        )

    try:
        info = conferir_credential(dados.credential, settings.GOOGLE_CLIENT_ID)
    except GoogleIndisponivel:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Não foi possível falar com o Google agora. Tente de novo em instantes.",
        )
    except TokenGoogleInvalido:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=MENSAGEM_GOOGLE_INVALIDO,
            headers={"WWW-Authenticate": "Bearer"},
        )

    email = info["email"].strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if user is None:
        # Conta nova: sem o aceite dos Termos não se cria.
        if dados.aceita_termos is not True:
            return JSONResponse(
                status_code=422,
                content={"detail": MENSAGEM_GOOGLE_SEM_ACEITE, "codigo": CODIGO_GOOGLE_SEM_ACEITE},
            )
        user = User(
            nome=nome_para_a_conta(info),
            email=email,
            # Sem senha: o valor guardado não é um hash, então nenhuma senha confere com ele.
            senha_hash=SENHA_INDISPONIVEL,
        )
        try:
            db.add(user)
            db.commit()
            db.refresh(user)
        except IntegrityError:
            # Duas entradas ao mesmo tempo com o mesmo e-mail: vale a conta que ficou.
            db.rollback()
            user = db.query(User).filter(User.email == email).first()
            if user is None:
                raise HTTPException(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail="Não foi possível criar a conta agora. Tente de novo.",
                )

    token = create_access_token(subject=user.id)
    return {
        "access_token": token,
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


@router.delete(
    "/me",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Excluir a conta do tutor autenticado",
)
def delete_me(
    dados: Optional[ExclusaoContaRequest] = Body(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Exclui a conta de quem está logado, junto com os pets e tudo que depende deles. Só vale com o corpo
    {"confirmacao": "EXCLUIR"} (palavra exata). Tudo é apagado numa transação só, ou nada é.
    O que a clínica registrou nas tabelas dela fica com a clínica; os vínculos com clínicas terminam.
    Depois disso o token antigo deixa de valer.
    """
    if dados is None or dados.confirmacao != "EXCLUIR":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail='Para excluir a conta, envie a confirmação "EXCLUIR".',
        )
    try:
        existia = excluir_conta(db, current_user.id)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Não foi possível excluir a conta agora. Nada foi apagado. Tente de novo.",
        )
    if not existia:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Usuário associado ao token não foi encontrado.",
            headers={"WWW-Authenticate": "Bearer"},
        )


LIMITE_FOTOS = 6


@router.get(
    "/me/fotos",
    response_model=list[UserPhotoResponse],
    summary="Listar o álbum de fotos do tutor autenticado",
)
def list_my_photos(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.query(UserPhoto).filter(UserPhoto.user_id == current_user.id).order_by(UserPhoto.id).all()


@router.post(
    "/me/fotos",
    response_model=UserPhotoResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Adicionar uma foto ao álbum",
)
def add_my_photo(
    photo_in: UserPhotoCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Trava a linha do tutor para dois envios ao mesmo tempo não passarem do limite.
    db.query(User.id).filter(User.id == current_user.id).with_for_update().first()
    total = db.query(UserPhoto).filter(UserPhoto.user_id == current_user.id).count()
    if total >= LIMITE_FOTOS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Seu álbum já tem {LIMITE_FOTOS} fotos. Apague uma para colocar outra.",
        )

    photo = UserPhoto(user_id=current_user.id, foto=photo_in.foto)
    db.add(photo)
    db.commit()
    db.refresh(photo)
    return photo


@router.delete(
    "/me/fotos/{foto_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Apagar uma foto do álbum",
)
def delete_my_photo(
    foto_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    photo = (
        db.query(UserPhoto)
        .filter(UserPhoto.id == foto_id, UserPhoto.user_id == current_user.id)
        .first()
    )
    if not photo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Foto não encontrada.")
    db.delete(photo)
    db.commit()
