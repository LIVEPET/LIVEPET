import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Mail,
  Lock,
  PawPrint,
  Stethoscope,
  Network,
  Syringe,
  User,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { z } from "zod";
import Logo from "@/components/Logo";
import loginDesktop from "@/assets/login-tutores-desktop.webp";
import loginMobile from "@/assets/login-tutores-mobile.webp";
import { authService } from "@/services/api";
import { versaoDosTermos } from "@/content/legal";
import GoogleButton from "@/components/auth/GoogleButton";
import GoogleAceite from "@/components/auth/GoogleAceite";
import { googleClientId } from "@/lib/googleLogin";
import { TEXTOS_EXCLUSAO, trechos } from "@/components/profile/excluirContaTextos";

const FALTA_ACEITE = "Aceite os Termos para criar sua conta.";

const BENEFITS = [
  { icon: Stethoscope, title: "Prontuário", text: "Histórico de saúde sempre à mão" },
  { icon: Syringe, title: "Vacinas", text: "As vacinas do pet, bem organizadas" },
  { icon: Network, title: "Pedigree", text: "A origem do seu pet registrada" },
];

const inputClass =
  "h-12 rounded-xl border-input bg-background/70 pl-11 text-base transition-[border-color,box-shadow,background-color] duration-200 hover:border-primary/40 focus-visible:border-primary focus-visible:bg-card focus-visible:ring-4 focus-visible:ring-primary/15 focus-visible:ring-offset-0 aria-[invalid=true]:border-destructive md:text-base";

const iconClass =
  "pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground transition-colors peer-focus-visible:text-primary";

const FieldError = ({ id, message }) =>
  message ? (
    <p id={id} className="text-sm font-medium text-destructive">
      {message}
    </p>
  ) : null;

// Recado no alto do formulário: explica por que a pessoa veio parar em "Entrar".
const Aviso = ({ icon: Icon, role, children }) => (
  <p
    role={role}
    className="flex items-start gap-3 rounded-xl border border-primary/20 bg-primary-soft px-4 py-3 text-sm font-semibold leading-snug text-foreground motion-safe:animate-fade-up"
  >
    <Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
    <span>{children}</span>
  </p>
);

const credSchema = z.object({
  email: z.string().trim().email("E-mail inválido").max(255),
  password: z
    .string()
    .min(6, "Senha precisa ter ao menos 6 caracteres")
    .max(72),
});

// Despedida de quem acabou de excluir a conta (vem do perfil).
const Despedida = () => {
  const D = TEXTOS_EXCLUSAO.despedida;
  const titulo = useRef(null);

  // O leitor de tela anuncia a despedida assim que ela aparece.
  useEffect(() => {
    titulo.current?.focus();
  }, []);

  return (
    <section aria-labelledby="despedida-titulo" className="flex flex-col items-center py-4 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-primary-soft text-primary motion-safe:animate-float">
        <PawPrint aria-hidden="true" className="h-8 w-8" />
      </span>
      <h2
        id="despedida-titulo"
        ref={titulo}
        tabIndex={-1}
        className="mt-5 font-display text-2xl font-bold leading-tight text-foreground outline-none sm:text-[1.75rem]"
      >
        {D.titulo}
      </h2>
      <p className="mt-3 text-base font-semibold text-foreground">{D.pronto}</p>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        {trechos(D.copias).map((parte, i) =>
          parte.forte ? (
            <strong key={i} className="font-bold text-foreground">
              {parte.texto}
            </strong>
          ) : (
            parte.texto
          ),
        )}
      </p>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{D.clinicas}</p>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        {googleClientId() ? D.voltarComGoogle : D.voltar}
      </p>
      <Link
        to="/"
        className="mt-6 flex min-h-[3.25rem] w-full items-center justify-center rounded-xl bg-primary px-6 text-base font-semibold text-primary-foreground shadow-sm transition-[background-color,transform] duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-safe:active:scale-[0.98] [@media(hover:hover)]:hover:bg-[hsl(152_76%_20%)] dark:[@media(hover:hover)]:hover:bg-primary-glow"
      >
        {D.botao}
      </Link>
    </section>
  );
};

const Login = () => {
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  // "Criar conta" na barra do topo abre direto o cadastro (/login?tab=signup).
  const { search, state } = useLocation();
  // Quem veio de uma página protegida volta para ela depois de entrar.
  const from = state?.from;
  const destino = from ? `${from.pathname}${from.search || ""}` : "/perfil";
  // Veio do perfil para entrar de novo e excluir a conta: depois de entrar, a exclusão abre de novo.
  const voltarParaExcluir = state?.voltarParaExcluir === true;
  const [tab, setTab] = useState(() =>
    new URLSearchParams(search).get("tab") === "signup" ? "signup" : "login",
  );
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  // Aba "Entrar": o Google confirmou a pessoa, mas a conta ainda não existe e falta o aceite.
  // A identificação fica só na memória desta tela, até aceitar ou desistir.
  const [googlePendente, setGooglePendente] = useState(null);
  const [aceiteGoogle, setAceiteGoogle] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  // Quem acabou de excluir a conta chega aqui e vê a despedida no lugar do formulário.
  const [despedida] = useState(() => state?.contaExcluida === true);
  const [capsLock, setCapsLock] = useState(false);
  const [errors, setErrors] = useState({});

  const clearError = (field) =>
    setErrors((current) => ({ ...current, [field]: undefined }));

  const changeTab = (next) => {
    setTab(next);
    setErrors({});
    setGooglePendente(null);
  };

  // O erro aparece embaixo do campo e também no aviso flutuante.
  const fail = (field, message) => {
    setErrors({ [field]: message });
    toast.error(message);
  };

  useEffect(() => {
    if (authService.isAuthenticated()) {
      navigate(destino, { replace: true });
    }
  }, [navigate, destino]);

  // Conta nova não tem o que excluir: só quem entrou numa conta que já existia volta à exclusão.
  const irAoDestino = (contaNova = false) =>
    navigate(destino, {
      replace: true,
      ...(voltarParaExcluir && !contaNova && { state: { excluirConta: true } }),
    });

  // A despedida aparece uma vez só: recarregar a página volta ao formulário.
  useEffect(() => {
    if (state?.contaExcluida) navigate({ search }, { replace: true, state: null });
  }, [state, search, navigate]);

  // Erro no aceite: o foco vai para a caixa, para a pessoa ver o que falta.
  useEffect(() => {
    if (!errors.terms) return;
    const caixa = document.getElementById("terms");
    caixa?.focus();
    caixa?.scrollIntoView?.({ block: "center" });
  }, [errors.terms]);

  // E-mail que já tem conta com senha: o foco vai para o campo de e-mail.
  useEffect(() => {
    if (errors.contaComSenha) document.getElementById("email")?.focus();
  }, [errors.contaComSenha]);

  // Pedido de aceite na aba "Entrar": o foco vai para a caixa nova.
  useEffect(() => {
    if (!googlePendente && !errors.googleAceite) return;
    const caixa = document.getElementById("terms-google");
    caixa?.focus();
    caixa?.scrollIntoView?.({ block: "center" });
  }, [googlePendente, errors.googleAceite]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (tab === "signup" && (!name || name.trim().length < 2)) {
      fail("name", "Nome deve ter ao menos 2 caracteres.");
      return;
    }
    const parsed = credSchema.safeParse({ email, password });
    if (!parsed.success) {
      // zod 4: `error.errors` foi removido e virou `error.issues`.
      const [issue] = parsed.error.issues;
      fail(issue.path[0], issue.message);
      return;
    }
    if (tab === "signup" && !acceptedTerms) {
      fail("terms", FALTA_ACEITE);
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      if (tab === "signup") {
        // Sem texto final e versão, o pedido segue sem os campos do aceite.
        const versaoTermos = versaoDosTermos();
        await authService.register({
          nome: name,
          email,
          senha: password,
          ...(versaoTermos && { aceita_termos: true, versao_termos: versaoTermos }),
        });
        toast.success("Conta criada com sucesso!", {
          description: "Sua conta foi criada e sua sessão já está iniciada.",
        });
        irAoDestino(true);
      } else {
        await authService.login({
          email,
          senha: password,
        });
        toast.success("Bem-vindo de volta!");
        irAoDestino();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro";
      // Recusa do aceite pelo servidor aparece também junto da caixa.
      if (tab === "signup" && err?.status === 422 && /termos|política de privacidade/i.test(msg)) {
        setErrors({ terms: msg });
      }
      toast.error("Não foi possível continuar", { description: msg });
    } finally {
      setLoading(false);
    }
  };

  // O servidor confere a identificação do Google ("credential") e abre a sessão.
  const entrarComGoogle = async (credential, comAceite) => {
    setErrors({});
    setGoogleLoading(true);
    try {
      const versaoTermos = versaoDosTermos();
      await authService.google({
        credential,
        ...(comAceite && {
          aceita_termos: true,
          ...(versaoTermos && { versao_termos: versaoTermos }),
        }),
      });
      toast.success("Você entrou com o Google.");
      irAoDestino(Boolean(comAceite));
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : "Tente de novo.";
      if (err?.precisaAceite && !comAceite) {
        // Ainda não há conta com esse e-mail do Google: criar pede o aceite.
        setAceiteGoogle(false);
        setGooglePendente({ credential, mensagem: msg });
        return;
      }
      if (err?.status === 409 && err.codigo === "conta_com_senha") {
        // Este e-mail já tem conta com senha e o servidor não junta as duas: o caminho é e-mail e senha.
        setGooglePendente(null);
        setTab("login");
        setErrors({ contaComSenha: msg });
        toast.error("Não foi possível continuar", { description: msg });
        return;
      }
      // Falha passageira (internet, servidor ocupado): o pedido de aceite continua na tela.
      const passageira = !err?.status || err.status >= 500 || err.status === 429;
      if (googlePendente && passageira) {
        setErrors({ googleAceite: msg });
      } else {
        // Identificação recusada ou vencida: é preciso tocar no Google de novo.
        setGooglePendente(null);
        setErrors({ google: msg });
      }
      toast.error("Não foi possível continuar", { description: msg });
    } finally {
      setGoogleLoading(false);
    }
  };

  // O Google devolveu a identificação.
  const handleGoogle = (credential) => {
    if (!credential || loading || googleLoading) return;
    const criando = tab === "signup";
    // Sem o aceite marcado, a identificação do Google é descartada.
    if (criando && !acceptedTerms) {
      fail("terms", FALTA_ACEITE);
      return;
    }
    entrarComGoogle(credential, criando);
  };

  // "Aceitar e criar conta": só reenvia com a caixa marcada.
  const criarComGoogle = () => {
    if (!googlePendente || loading || googleLoading) return;
    if (!aceiteGoogle) {
      fail("googleAceite", FALTA_ACEITE);
      return;
    }
    entrarComGoogle(googlePendente.credential, true);
  };

  return (
    <div className="relative min-h-screen bg-background pt-[4.75rem] lg:pt-0 lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:items-start">
      {/* Computador: painel verde com a foto, na altura toda da janela */}
      <section className="superficie-clara relative mx-4 overflow-hidden rounded-3xl bg-primary shadow-card sm:mx-auto sm:max-w-[440px] lg:sticky lg:top-3 lg:mx-0 lg:ml-3 lg:mt-3 lg:flex lg:h-[calc(100vh-1.5rem)] lg:min-h-[560px] lg:max-w-none lg:flex-col lg:rounded-[1.75rem]">
        <div className="relative h-40 sm:h-52 lg:h-auto lg:min-h-0 lg:flex-1">
          <picture>
            <source media="(min-width: 1024px)" srcSet={loginDesktop} />
            <img
              src={loginMobile}
              alt="Casal sorrindo na grama com o cachorro no colo"
              className="absolute inset-0 h-full w-full object-cover object-[50%_40%] lg:object-[50%_20%]"
            />
          </picture>
          <div className="absolute inset-0 bg-gradient-to-r from-primary via-primary/55 to-transparent lg:bg-gradient-to-t lg:via-transparent lg:via-20% lg:to-transparent" />
        </div>

        <div className="absolute inset-y-0 left-0 flex max-w-[75%] flex-col justify-center p-5 text-primary-foreground lg:static lg:max-w-none lg:px-10 lg:pb-8 lg:pt-1 xl:px-12">
          <h1 className="font-display text-lg font-bold leading-tight sm:text-2xl lg:text-[2.25rem] lg:leading-[1.1] xl:text-[2.75rem] [@media(max-height:760px)]:lg:text-[2rem]">
            Mais{" "}
            <span className="relative whitespace-nowrap">
              carinho.
              <svg
                aria-hidden="true"
                viewBox="0 0 120 12"
                preserveAspectRatio="none"
                className="absolute -bottom-1 left-0 h-2 w-full text-yellow lg:h-3"
              >
                <path d="M2 9C28 3 74 2 118 6" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
              </svg>
            </span>{" "}
            <span className="block">Menos planilhas.</span>
          </h1>
          <p className="mt-3 hidden text-base text-white/85 lg:block [@media(max-height:760px)]:mt-2 [@media(max-height:760px)]:text-sm">
            A saúde e a história do seu pet, juntas em um só lugar.
          </p>
          <ul className="mt-5 hidden grid-cols-3 gap-3 lg:grid [@media(max-height:760px)]:mt-4 [@media(max-height:760px)]:gap-2 [@media(min-height:820px)]:mt-7">
            {BENEFITS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="rounded-2xl border border-white/15 bg-white/10 p-3.5 [@media(max-height:760px)]:flex [@media(max-height:760px)]:items-center [@media(max-height:760px)]:gap-2 [@media(max-height:760px)]:p-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl superficie-clara bg-white text-primary [@media(max-height:760px)]:h-8 [@media(max-height:760px)]:w-8 [@media(max-height:760px)]:shrink-0">
                  <Icon aria-hidden="true" className="h-[18px] w-[18px]" />
                </span>
                <p className="mt-2.5 text-sm font-semibold [@media(max-height:760px)]:mt-0">{title}</p>
                <p className="mt-0.5 text-xs leading-snug text-white/80 [@media(max-height:760px)]:sr-only">{text}</p>
              </li>
            ))}
          </ul>
        </div>

        {/* Logo sobre a foto, só no computador */}
        <div className="absolute left-8 top-7 hidden rounded-2xl superficie-clara bg-white/95 px-4 py-2 shadow-card lg:block xl:left-10">
          <Logo />
        </div>
      </section>

      <main className="flex flex-col lg:relative px-4 pb-8 pt-4 sm:px-8 lg:min-h-screen lg:pb-4">
        {/* Enfeites discretos, sem atrapalhar a leitura */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 hidden overflow-hidden lg:block">
          <div className="absolute -right-40 -top-40 h-[420px] w-[420px] rounded-full bg-primary-soft blur-3xl" />
          <PawPrint className="absolute bottom-10 right-8 h-24 w-24 -rotate-12 text-primary/[0.06]" />
          <PawPrint className="absolute bottom-40 right-32 h-12 w-12 rotate-12 text-primary/[0.06]" />
        </div>

        <header className="absolute inset-x-0 top-3 z-10 flex items-center justify-between px-4 sm:px-8 lg:static lg:justify-end lg:px-0">
          <div className="lg:hidden">
            <Logo />
          </div>
          <Link
            to="/"
            className="group inline-flex min-h-[44px] items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-medium text-muted-foreground transition-[color,border-color,transform] duration-200 ease-out hover:border-primary/40 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-safe:active:scale-[0.98]"
          >
            <ArrowLeft
              aria-hidden="true"
              className="h-4 w-4 transition-transform duration-200 ease-out motion-safe:group-hover:-translate-x-0.5"
            />
            Voltar ao site
          </Link>
        </header>

        <div className="relative flex flex-1 items-center justify-center lg:py-3">
          <div className="w-full max-w-[440px] motion-safe:animate-fade-up sm:rounded-[1.75rem] sm:border sm:border-border sm:bg-card sm:p-8 sm:shadow-card [@media(max-height:760px)]:sm:py-6">
            {despedida ? (
              <Despedida />
            ) : (
              <>
            {/* Abas: a pílula branca desliza até a aba escolhida */}
            <div className="relative grid grid-cols-2 rounded-2xl bg-muted p-1">
              <span
                aria-hidden="true"
                className={`absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-xl bg-card shadow-sm ring-1 ring-black/5 motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out ${tab === "signup" ? "translate-x-full" : "translate-x-0"}`}
              />
              {[
                { id: "login", label: "Entrar" },
                { id: "signup", label: "Criar conta" },
              ].map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={tab === id}
                  onClick={() => changeTab(id)}
                  className={`relative min-h-[44px] rounded-xl px-4 text-sm font-semibold transition-[color,transform] duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-safe:active:scale-[0.98] ${tab === id ? "text-primary" : "text-muted-foreground hover:text-foreground"}`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="mt-5">
              <h2 className="font-display text-2xl font-bold leading-tight text-foreground sm:text-[1.75rem]">
                {tab === "login" ? "Bem-vindo de volta!" : "Vamos começar?"}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {tab === "login"
                  ? "Entre e continue cuidando com carinho."
                  : "É grátis. Crie sua conta e comece a cuidar."}
              </p>
            </div>

            <form noValidate onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">
              {tab === "login" && errors.contaComSenha ? (
                <Aviso icon={Mail} role="alert">
                  {errors.contaComSenha}
                </Aviso>
              ) : (
                tab === "login" &&
                voltarParaExcluir && (
                  <Aviso icon={Lock} role="status">
                    {TEXTOS_EXCLUSAO.entrarDeNovo.texto}
                  </Aviso>
                )
              )}
              {tab === "signup" && (
                <div className="space-y-1.5">
                  <Label htmlFor="name" className="text-sm font-semibold text-foreground">
                    Nome completo
                  </Label>
                  <div className="relative">
                    <Input
                      id="name"
                      type="text"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        clearError("name");
                      }}
                      placeholder="Seu nome"
                      autoComplete="name"
                      aria-invalid={Boolean(errors.name)}
                      aria-describedby={errors.name ? "name-error" : undefined}
                      className={`peer ${inputClass}`}
                    />
                    <User aria-hidden="true" className={iconClass} />
                  </div>
                  <FieldError id="name-error" message={errors.name} />
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="email" className="text-sm font-semibold text-foreground">
                  E-mail
                </Label>
                <div className="relative">
                  <Input
                    id="email"
                    type="email"
                    inputMode="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      clearError("email");
                    }}
                    placeholder="voce@email.com"
                    autoComplete="email"
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={errors.email ? "email-error" : undefined}
                    className={`peer ${inputClass}`}
                  />
                  <Mail aria-hidden="true" className={iconClass} />
                </div>
                <FieldError id="email-error" message={errors.email} />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password" className="text-sm font-semibold text-foreground">
                  Senha
                </Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      clearError("password");
                    }}
                    onKeyUp={(e) => setCapsLock(Boolean(e.getModifierState?.("CapsLock")))}
                    onBlur={() => setCapsLock(false)}
                    placeholder={tab === "login" ? "Digite sua senha" : "Crie uma senha"}
                    autoComplete={tab === "login" ? "current-password" : "new-password"}
                    aria-invalid={Boolean(errors.password)}
                    aria-describedby={errors.password ? "password-error" : undefined}
                    className={`peer pr-12 ${inputClass}`}
                  />
                  <Lock aria-hidden="true" className={iconClass} />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <FieldError id="password-error" message={errors.password} />
                {capsLock && (
                  <p role="status" className="text-sm text-muted-foreground">
                    A tecla Caps Lock está ligada.
                  </p>
                )}
                {tab === "signup" && !errors.password && (
                  <p className="text-xs text-muted-foreground">Use pelo menos 6 caracteres.</p>
                )}
              </div>

              {tab === "signup" && (
                <div className="space-y-1.5">
                  <label
                    className={`flex items-start gap-2 rounded-lg text-sm text-muted-foreground motion-safe:transition-[background-color,box-shadow] motion-safe:duration-200 ${errors.terms ? "bg-destructive/5 shadow-[0_0_0_6px_hsl(var(--destructive)/0.05)]" : ""}`}
                  >
                    <Checkbox
                      id="terms"
                      className="mt-0.5"
                      checked={acceptedTerms}
                      aria-invalid={Boolean(errors.terms)}
                      aria-describedby={errors.terms ? "terms-error" : undefined}
                      onCheckedChange={(checked) => {
                        setAcceptedTerms(checked === true);
                        clearError("terms");
                      }}
                    />
                    <span>
                      Aceito os{" "}
                      {/* Outra aba: o que já foi digitado continua aqui. */}
                      <Link
                        to="/termos"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-primary underline-offset-2 hover:underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        aria-describedby="abre-nova-aba"
                      >
                        Termos
                      </Link>{" "}
                      e a{" "}
                      <Link
                        to="/privacidade"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-primary underline-offset-2 hover:underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        aria-describedby="abre-nova-aba"
                      >
                        Política de Privacidade
                      </Link>
                      .
                    </span>
                  </label>
                  <FieldError id="terms-error" message={errors.terms} />
                  <span id="abre-nova-aba" hidden>
                    Abre em nova aba
                  </span>
                </div>
              )}

              <Button
                type="submit"
                disabled={loading || googleLoading}
                aria-busy={loading}
                className="mt-1 h-[3.25rem] gap-2 rounded-xl bg-primary px-6 text-base font-semibold text-primary-foreground shadow-sm transition-[background-color,box-shadow,transform] duration-200 ease-out active:bg-[hsl(152_76%_17%)] active:shadow-none focus-visible:ring-offset-card disabled:bg-[hsl(152_76%_20%)] disabled:opacity-100 dark:active:bg-primary-glow dark:disabled:bg-primary/70 [@media(hover:hover)]:dark:hover:bg-primary-glow [@media(hover:hover)]:hover:bg-[hsl(152_76%_20%)] [@media(hover:hover)]:hover:shadow-md [@media(hover:hover)]:motion-safe:hover:-translate-y-px motion-safe:active:translate-y-0 motion-safe:active:scale-[0.98]"
              >
                {loading ? (
                  <>
                    <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin opacity-80 motion-reduce:hidden" />
                    {tab === "login" ? "Entrando..." : "Criando sua conta..."}
                  </>
                ) : tab === "login" ? (
                  "Entrar na minha conta"
                ) : (
                  "Criar conta grátis"
                )}
              </Button>

              {tab === "login" && googlePendente ? (
                <GoogleAceite
                  mensagem={googlePendente.mensagem}
                  marcado={aceiteGoogle}
                  onMarcar={(marcado) => {
                    setAceiteGoogle(marcado);
                    clearError("googleAceite");
                  }}
                  ocupado={googleLoading}
                  erro={errors.googleAceite}
                  onCriar={criarComGoogle}
                  onCancelar={() => {
                    setGooglePendente(null);
                    setErrors({});
                  }}
                />
              ) : (
                <GoogleButton
                  bloqueado={tab === "signup" && !acceptedTerms}
                  ocupado={googleLoading}
                  erro={errors.google}
                  onBloqueado={() => fail("terms", FALTA_ACEITE)}
                  onCredential={handleGoogle}
                />
              )}
            </form>

            <Link
              to="/clinica/entrar"
              className="mt-5 flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 py-2 text-sm text-muted-foreground transition-[background-color,border-color,transform] duration-200 ease-out hover:border-foreground/25 hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-safe:active:scale-[0.98]"
            >
              <Stethoscope aria-hidden="true" className="h-4 w-4 shrink-0 text-primary" />
              <span>
                É uma clínica? <span className="font-semibold text-primary">Acesse aqui</span>
              </span>
            </Link>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default Login;
