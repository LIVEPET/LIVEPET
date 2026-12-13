import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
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

// O login com Google ainda não existe na API. O botão só aparece quando
// VITE_GOOGLE_LOGIN="true" estiver configurado, para não exibir algo que
// não funciona.
const GOOGLE_LOGIN_ENABLED = import.meta.env.VITE_GOOGLE_LOGIN === "true";

const credSchema = z.object({
  email: z.string().trim().email("E-mail inválido").max(255),
  password: z
    .string()
    .min(6, "Senha precisa ter ao menos 6 caracteres")
    .max(72),
});

const Login = () => {
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [tab, setTab] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (authService.isAuthenticated()) {
      navigate("/perfil");
    }
  }, [navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (tab === "signup" && (!name || name.trim().length < 2)) {
      toast.error("Nome deve ter ao menos 2 caracteres.");
      return;
    }
    const parsed = credSchema.safeParse({ email, password });
    if (!parsed.success) {
      // zod 4: `error.errors` foi removido e virou `error.issues`.
      toast.error(parsed.error.issues[0].message);
      return;
    }
    setLoading(true);
    try {
      if (tab === "signup") {
        await authService.register({
          nome: name,
          email,
          senha: password,
        });
        toast.success("Conta criada com sucesso!", {
          description: "Sua conta foi criada e sua sessão já está iniciada.",
        });
        navigate("/perfil");
      } else {
        await authService.login({
          email,
          senha: password,
        });
        toast.success("Bem-vindo de volta!");
        navigate("/perfil");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro";
      toast.error("Não foi possível continuar", { description: msg });
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = () => {
    toast.info("Login com Google em breve", {
      description: "Por favor, utilize o cadastro direto com e-mail e senha.",
    });
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-br from-secondary via-background to-primary-soft">
      <div className="pointer-events-none absolute inset-0 gradient-mesh opacity-70" />
      <div className="blob h-[520px] w-[520px] -left-40 -top-32 bg-primary/30 animate-blob" />
      <div
        className="blob h-[460px] w-[460px] -right-32 bottom-0 bg-accent-warm/25 animate-blob"
        style={{ animationDelay: "2s" }}
      />

      <header className="relative z-10 flex items-center justify-between px-6 py-4 sm:px-10 lg:py-6">
        <Logo />
        <Link
          to="/"
          className="group inline-flex min-h-[44px] items-center gap-2 rounded-full border border-border/60 bg-card/80 px-4 py-2 text-sm font-medium text-muted-foreground backdrop-blur transition-smooth hover:border-primary/40 hover:bg-card hover:text-primary hover:shadow-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-safe:active:scale-[0.97]"
        >
          <ArrowLeft
            aria-hidden="true"
            className="h-4 w-4 transition-transform duration-300 motion-safe:group-hover:-translate-x-1 motion-safe:group-focus-visible:-translate-x-1"
          />
          Voltar ao site
        </Link>
      </header>

      <main className="relative z-10 mx-auto grid w-full max-w-6xl items-center gap-5 px-6 pb-12 pt-0 lg:grid-cols-[1.05fr_1fr] lg:items-stretch lg:gap-12 lg:px-10 lg:pb-10">
        {/* Foto: faixa no celular, painel alto no computador */}
        <section className="relative lg:h-full lg:min-h-[660px] lg:overflow-hidden lg:rounded-[2rem] lg:bg-primary lg:shadow-card">
          <picture>
            <source media="(min-width: 1024px)" srcSet={loginDesktop} />
            <img
              src={loginMobile}
              alt="Casal sorrindo na grama com o cachorro no colo"
              className="aspect-[9/5] w-full rounded-[1.75rem] object-cover shadow-card lg:absolute lg:inset-0 lg:aspect-auto lg:h-full lg:rounded-none lg:object-top lg:shadow-none"
            />
          </picture>
          <div className="pt-4 text-center text-foreground lg:absolute lg:inset-x-0 lg:bottom-0 lg:p-9 lg:text-left lg:text-white">
            <h1 className="font-display text-xl font-bold leading-tight sm:text-2xl lg:text-[2.5rem] lg:leading-[1.1]">
              Mais carinho. <span className="lg:block">Menos planilhas.</span>
            </h1>
            <p className="mt-3 hidden max-w-sm text-base text-white/90 lg:block">
              Prontuário, vacinas e pedigree do seu pet em um só lugar.
            </p>
            <ul className="mt-5 hidden flex-wrap gap-2 lg:flex">
              {[
                { icon: Stethoscope, title: "Prontuário" },
                { icon: Syringe, title: "Vacinas" },
                { icon: Network, title: "Pedigree" },
              ].map(({ icon: Icon, title }) => (
                <li
                  key={title}
                  className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-2 text-sm font-semibold text-primary"
                >
                  <Icon className="h-4 w-4" />
                  {title}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="relative">
          <div className="absolute -inset-1 rounded-[2.25rem] gradient-primary opacity-30 blur-2xl" />
          <div className="relative rounded-[2rem] border border-border/60 bg-card/95 p-7 shadow-glow backdrop-blur-xl sm:p-9">
            <div className="mb-5 grid grid-cols-2 gap-2">
              {/* Escolha atual: borda cheia e marca de seleção */}
              <div
                aria-current="page"
                className="flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-2xl border-2 border-primary bg-primary-soft px-3 py-2 text-sm font-semibold text-primary"
              >
                <PawPrint aria-hidden="true" className="h-4 w-4" />
                Sou tutor
                <Check aria-hidden="true" className="hidden h-3.5 w-3.5 sm:block" strokeWidth={3} />
              </div>
              <Link
                to="/clinica/entrar"
                className="group flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-2xl border-2 border-border bg-card px-3 py-2 text-sm font-medium text-muted-foreground transition-colors duration-200 hover:border-primary/50 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-safe:transition-[color,border-color,transform] motion-safe:active:scale-[0.97]"
              >
                <Stethoscope aria-hidden="true" className="h-4 w-4" />
                Sou clínica
                <ArrowUpRight
                  aria-hidden="true"
                  className="hidden h-3.5 w-3.5 transition-transform duration-200 sm:block motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:translate-x-0.5"
                />
              </Link>
            </div>

            {/* Abas: a pílula branca desliza até a aba escolhida */}
            <div className="relative mb-7 grid grid-cols-2 rounded-full bg-muted p-1">
              <span
                aria-hidden="true"
                className={`absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-card shadow-soft motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out ${tab === "signup" ? "translate-x-full" : "translate-x-0"}`}
              />
              {[
                { id: "login", label: "Entrar" },
                { id: "signup", label: "Criar conta" },
              ].map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={tab === id}
                  onClick={() => setTab(id)}
                  className={`relative min-h-[44px] rounded-full px-4 py-2 text-sm font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-safe:active:scale-[0.97] ${tab === id ? "text-primary" : "text-muted-foreground hover:text-foreground"}`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl gradient-primary text-primary-foreground shadow-soft">
                <PawPrint className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-display text-2xl font-bold leading-tight text-foreground">
                  {tab === "login" ? "Bem-vindo de volta!" : "Vamos começar?"}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {tab === "login"
                    ? "Que bom te ver de novo por aqui."
                    : "É grátis."}
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
              {tab === "signup" && (
                <div className="space-y-1.5">
                  <Label
                    htmlFor="name"
                    className="text-sm font-semibold text-foreground"
                  >
                    Nome completo
                  </Label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Seu nome"
                      className="h-12 rounded-2xl border-border bg-background pl-11 text-base"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <Label
                  htmlFor="email"
                  className="text-sm font-semibold text-foreground"
                >
                  E-mail
                </Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="voce@email.com"
                    autoComplete="email"
                    className="h-12 rounded-2xl border-border bg-background pl-11 text-base"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="password"
                  className="text-sm font-semibold text-foreground"
                >
                  Senha
                </Label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete={
                      tab === "login" ? "current-password" : "new-password"
                    }
                    className="h-12 rounded-2xl border-border bg-background pl-11 pr-11 text-base"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label={
                      showPassword ? "Ocultar senha" : "Mostrar senha"
                    }
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {tab === "signup" && (
                <label className="flex items-start gap-2 text-sm text-muted-foreground">
                  <Checkbox id="terms" className="mt-0.5" required />
                  <span>
                    Aceito os{" "}
                    <a href="#" className="font-medium text-primary">
                      Termos
                    </a>{" "}
                    e a{" "}
                    <a href="#" className="font-medium text-primary">
                      Política de Privacidade
                    </a>
                    .
                  </span>
                </label>
              )}

              <Button
                type="submit"
                disabled={loading}
                aria-busy={loading}
                className="group mt-2 h-12 gap-2.5 rounded-full bg-primary px-6 text-base font-semibold text-primary-foreground shadow-[0_12px_24px_-12px_hsl(152_70%_18%/0.65)] transition-[background-color,box-shadow,transform] duration-200 ease-out hover:bg-[hsl(152_76%_19%)] hover:shadow-[0_18px_32px_-14px_hsl(152_70%_18%/0.75)] active:bg-[hsl(152_76%_17%)] active:shadow-soft focus-visible:ring-offset-card disabled:bg-[hsl(152_76%_19%)] disabled:opacity-100 [@media(hover:hover)]:motion-safe:hover:-translate-y-0.5 motion-safe:active:translate-y-0 motion-safe:active:scale-[0.98]"
              >
                {loading ? (
                  <>
                    <Loader2 aria-hidden="true" className="animate-spin" />
                    {tab === "login" ? "Entrando..." : "Criando sua conta..."}
                  </>
                ) : (
                  <>
                    {tab === "login" ? "Entrar na minha conta" : "Criar conta grátis"}
                    {/* Seta num círculo: acende e anda para a frente no hover, no foco e no toque */}
                    <span
                      aria-hidden="true"
                      className="-mr-2 flex h-8 w-8 items-center justify-center rounded-full bg-white/15 transition-colors duration-200 group-hover:bg-white group-hover:text-primary group-focus-visible:bg-white group-focus-visible:text-primary group-active:bg-white group-active:text-primary"
                    >
                      <ArrowRight className="transition-transform duration-200 ease-out motion-safe:group-hover:translate-x-0.5 motion-safe:group-focus-visible:translate-x-0.5 motion-safe:group-active:translate-x-1" />
                    </span>
                  </>
                )}
              </Button>

              {GOOGLE_LOGIN_ENABLED && (
                <>
                  <div className="relative my-1 flex items-center">
                    <div className="flex-1 border-t border-border" />
                    <span className="px-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      ou continue com
                    </span>
                    <div className="flex-1 border-t border-border" />
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleGoogle}
                    disabled={loading}
                    className="h-12 rounded-2xl border-border bg-background font-medium hover:bg-muted"
                  >
                    <svg className="h-4 w-4" viewBox="0 0 24 24">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                      />
                    </svg>
                    Entrar com Google
                  </Button>
                </>
              )}
            </form>

            <p className="mt-6 text-center text-sm text-muted-foreground">
              {tab === "login" ? (
                <>
                  Ainda não tem conta?{" "}
                  <button
                    type="button"
                    onClick={() => setTab("signup")}
                    className="group inline-flex min-h-[44px] items-center gap-1 rounded-md px-1 font-semibold text-primary underline decoration-primary/30 decoration-2 underline-offset-4 transition-colors duration-200 hover:decoration-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Criar conta grátis
                    <ArrowRight
                      aria-hidden="true"
                      className="h-3.5 w-3.5 transition-transform duration-200 motion-safe:group-hover:translate-x-0.5"
                    />
                  </button>
                </>
              ) : (
                <>
                  Já tem conta?{" "}
                  <button
                    type="button"
                    onClick={() => setTab("login")}
                    className="group inline-flex min-h-[44px] items-center gap-1 rounded-md px-1 font-semibold text-primary underline decoration-primary/30 decoration-2 underline-offset-4 transition-colors duration-200 hover:decoration-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Entrar
                    <ArrowRight
                      aria-hidden="true"
                      className="h-3.5 w-3.5 transition-transform duration-200 motion-safe:group-hover:translate-x-0.5"
                    />
                  </button>
                </>
              )}
            </p>
          </div>
        </section>
      </main>
    </div>
  );
};

export default Login;