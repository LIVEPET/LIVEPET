import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { carregarGoogle, googleLoginConfig } from "@/lib/googleLogin";
import { authService } from "@/services/api";

const linkClass =
  "font-medium text-primary underline-offset-2 hover:underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const campoClass = "h-12 rounded-xl text-base md:text-base aria-[invalid=true]:border-destructive";

const Erro = ({ id, message }) =>
  message ? (
    <p id={id} className="text-sm font-medium text-destructive">
      {message}
    </p>
  ) : null;

const hojeISO = () => {
  const d = new Date();
  const dois = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
};

const CAMPOS_VAZIOS = { nascimento: "", termos: false, privacidade: false, senha: "" };

// Botão oficial do Google e os dois passos que o servidor pode pedir:
// "cadastro" (data de nascimento e aceites) e "ligar" (senha do LivePet).
// O comprovante do Google fica só na memória desta tela: não vai para
// localStorage, URL nem console. Quem decide tudo é o servidor.
const GoogleLoginAtivo = ({ clientId, disabled }) => {
  const navigate = useNavigate();
  const botaoRef = useRef(null);
  const credencialRef = useRef(null);
  const [falhaCarga, setFalhaCarga] = useState(false);
  const [etapa, setEtapa] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [campos, setCampos] = useState(CAMPOS_VAZIOS);
  const [erros, setErros] = useState({});

  const mudar = (campo, valor) => {
    setCampos((atual) => ({ ...atual, [campo]: valor }));
    setErros((atual) => ({ ...atual, [campo]: undefined, aceites: undefined }));
  };

  const fechar = useCallback(() => {
    credencialRef.current = null;
    setEtapa(null);
    setCampos(CAMPOS_VAZIOS);
    setErros({});
  }, []);

  const enviar = useCallback(
    async (extra = {}) => {
      const credential = credencialRef.current;
      if (!credential) return;
      setEnviando(true);
      try {
        const resposta = await authService.google({ credential, ...extra });
        if (resposta?.status === "ok") {
          fechar();
          toast.success("Bem-vindo ao LivePet!");
          navigate("/perfil");
        } else if (resposta?.status === "cadastro" && !extra.dataNascimento) {
          setEtapa({ tipo: "cadastro", email: resposta.email });
        } else if (resposta?.status === "ligar" && !extra.senha) {
          setEtapa({ tipo: "ligar", email: resposta.email });
        } else {
          fechar();
          toast.error("Não foi possível entrar com o Google", { description: "Tente de novo." });
        }
      } catch (err) {
        // Só a mensagem do servidor; o pedido (com o comprovante e a senha) nunca é registrado.
        const status = err?.status;
        const mensagem = err instanceof Error && err.message ? err.message : "Tente de novo.";
        if (extra.senha && (status === 401 || status === 429)) {
          setErros({ senha: mensagem });
        } else if (extra.dataNascimento && (status === 400 || status === 422)) {
          setErros({ nascimento: status === 400 ? mensagem : "Confira a data de nascimento." });
        } else {
          fechar();
          toast.error("Não foi possível entrar com o Google", {
            description:
              status === 404 ? "A entrada com Google não está disponível agora. Use e-mail e senha." : mensagem,
          });
        }
      } finally {
        setEnviando(false);
      }
    },
    [fechar, navigate],
  );

  const receber = useCallback(
    (resposta) => {
      const credential = resposta?.credential;
      if (typeof credential !== "string" || credential === "") {
        toast.error("Não foi possível entrar com o Google", { description: "Tente de novo." });
        return;
      }
      credencialRef.current = credential;
      setCampos(CAMPOS_VAZIOS);
      setErros({});
      enviar();
    },
    [enviar],
  );

  useEffect(() => {
    let ativo = true;
    carregarGoogle()
      .then((google) => {
        const alvo = botaoRef.current;
        if (!ativo || !alvo) return;
        // Só o botão: sem o aviso automático ("One Tap") e sem entrada automática.
        google.accounts.id.initialize({ client_id: clientId, callback: receber, auto_select: false });
        const largura = Math.max(200, Math.min(400, Math.round(alvo.offsetWidth) || 320));
        google.accounts.id.renderButton(alvo, {
          type: "standard",
          theme: "outline",
          size: "large",
          text: "continue_with",
          shape: "rectangular",
          logo_alignment: "center",
          width: largura,
          locale: "pt-BR",
        });
      })
      .catch(() => {
        if (ativo) setFalhaCarga(true);
      });
    return () => {
      ativo = false;
    };
  }, [clientId, receber]);

  const enviarCadastro = (e) => {
    e.preventDefault();
    const novos = {};
    if (!campos.nascimento) novos.nascimento = "Informe a sua data de nascimento.";
    if (!campos.termos || !campos.privacidade) novos.aceites = "Marque as duas caixas para criar a conta.";
    if (Object.keys(novos).length > 0) {
      setErros(novos);
      return;
    }
    setErros({});
    enviar({ dataNascimento: campos.nascimento, aceiteTermos: true, aceitePrivacidade: true });
  };

  const enviarLigacao = (e) => {
    e.preventDefault();
    if (!campos.senha) {
      setErros({ senha: "Digite a senha do LivePet." });
      return;
    }
    setErros({});
    enviar({ senha: campos.senha });
  };

  const botoes = (rotulo) => (
    <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
      <Button type="button" variant="outline" onClick={fechar} disabled={enviando} className="h-11 rounded-xl">
        Cancelar
      </Button>
      <Button
        type="submit"
        disabled={enviando}
        aria-busy={enviando}
        className="h-11 gap-2 rounded-xl bg-primary font-semibold text-primary-foreground"
      >
        {enviando && <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:hidden" />}
        {rotulo}
      </Button>
    </div>
  );

  return (
    <div className="mt-4 flex flex-col gap-4">
      <div className="relative flex items-center">
        <div className="flex-1 border-t border-border" />
        <span className="px-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
          ou continue com
        </span>
        <div className="flex-1 border-t border-border" />
      </div>

      {/* O Google desenha o botão dentro deste bloco */}
      <div
        ref={botaoRef}
        data-testid="google-botao"
        aria-busy={enviando}
        className={`flex min-h-[44px] w-full items-center justify-center ${disabled || enviando ? "pointer-events-none opacity-60" : ""}`}
      />

      {enviando && !etapa && (
        <p role="status" className="text-center text-sm text-muted-foreground">
          Conferindo a sua conta Google...
        </p>
      )}
      {falhaCarga && (
        <p role="status" className="text-center text-sm text-muted-foreground">
          Não foi possível carregar a entrada com Google. Use e-mail e senha.
        </p>
      )}

      <Dialog
        open={Boolean(etapa)}
        onOpenChange={(aberto) => {
          if (!aberto && !enviando) fechar();
        }}
      >
        {/* O "X" padrão da janela tem rótulo em inglês; aqui quem fecha é o botão Cancelar */}
        <DialogContent className="max-h-[calc(100vh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl sm:rounded-2xl [&>button:last-child]:hidden">
          {etapa?.tipo === "cadastro" && (
            <>
              <DialogHeader>
                <DialogTitle>Falta pouco para criar a sua conta</DialogTitle>
                <DialogDescription>
                  A conta será criada com o e-mail {etapa.email}. Informe a sua data de nascimento e aceite os
                  documentos.
                </DialogDescription>
              </DialogHeader>
              <form noValidate onSubmit={enviarCadastro} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="google-nascimento" className="text-sm font-semibold text-foreground">
                    Data de nascimento
                  </Label>
                  <Input
                    id="google-nascimento"
                    type="date"
                    min="1900-01-01"
                    max={hojeISO()}
                    value={campos.nascimento}
                    onChange={(e) => mudar("nascimento", e.target.value)}
                    autoComplete="bday"
                    aria-invalid={Boolean(erros.nascimento)}
                    aria-describedby={erros.nascimento ? "google-nascimento-erro" : "google-nascimento-dica"}
                    className={campoClass}
                  />
                  {!erros.nascimento && (
                    <p id="google-nascimento-dica" className="text-xs text-muted-foreground">
                      É preciso ter 18 anos ou mais.
                    </p>
                  )}
                  <Erro id="google-nascimento-erro" message={erros.nascimento} />
                </div>

                <div className="space-y-1">
                  <label className="flex min-h-[44px] items-center gap-3 text-sm text-muted-foreground">
                    <Checkbox
                      id="google-termos"
                      checked={campos.termos}
                      onCheckedChange={(marcado) => mudar("termos", marcado === true)}
                      aria-describedby={erros.aceites ? "google-aceites-erro" : undefined}
                    />
                    <span>
                      Li e aceito os{" "}
                      <Link to="/termos" target="_blank" rel="noopener noreferrer" className={linkClass}>
                        Termos de Uso
                      </Link>
                      .
                    </span>
                  </label>
                  <label className="flex min-h-[44px] items-center gap-3 text-sm text-muted-foreground">
                    <Checkbox
                      id="google-privacidade"
                      checked={campos.privacidade}
                      onCheckedChange={(marcado) => mudar("privacidade", marcado === true)}
                      aria-describedby={erros.aceites ? "google-aceites-erro" : undefined}
                    />
                    <span>
                      Li e aceito a{" "}
                      <Link to="/privacidade" target="_blank" rel="noopener noreferrer" className={linkClass}>
                        Política de Privacidade
                      </Link>
                      .
                    </span>
                  </label>
                  <Erro id="google-aceites-erro" message={erros.aceites} />
                </div>

                {botoes(enviando ? "Criando a conta..." : "Criar conta")}
              </form>
            </>
          )}

          {etapa?.tipo === "ligar" && (
            <>
              <DialogHeader>
                <DialogTitle>Este e-mail já tem conta no LivePet</DialogTitle>
                <DialogDescription>
                  Para ligar a sua conta Google a {etapa.email}, digite a senha do LivePet uma vez. Depois, é só
                  entrar com o Google.
                </DialogDescription>
              </DialogHeader>
              <form noValidate onSubmit={enviarLigacao} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="google-senha" className="text-sm font-semibold text-foreground">
                    Senha do LivePet
                  </Label>
                  <Input
                    id="google-senha"
                    type="password"
                    value={campos.senha}
                    onChange={(e) => mudar("senha", e.target.value)}
                    autoComplete="current-password"
                    maxLength={72}
                    aria-invalid={Boolean(erros.senha)}
                    aria-describedby={erros.senha ? "google-senha-erro" : undefined}
                    className={campoClass}
                  />
                  <Erro id="google-senha-erro" message={erros.senha} />
                </div>
                <p className="text-sm text-muted-foreground">
                  Não lembra a senha?{" "}
                  <Link to="/esqueci-senha" target="_blank" rel="noopener noreferrer" className={linkClass}>
                    Veja como pedir uma nova
                  </Link>
                  .
                </p>

                {botoes(enviando ? "Conferindo..." : "Ligar e entrar")}
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

// Sem as duas variáveis do site, nada aparece e nada é buscado no Google.
const GoogleLogin = ({ disabled = false }) => {
  const { enabled, clientId } = googleLoginConfig();
  return enabled ? <GoogleLoginAtivo clientId={clientId} disabled={disabled} /> : null;
};

export default GoogleLogin;
