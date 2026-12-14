import { useEffect, useState } from "react";
import { ArrowLeft, Eye, EyeOff, KeyRound, Loader2, Lock, Mail } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authService } from "@/services/api";
import { FieldError, iconClass, inputClass, linkClass, submitClass } from "./fields";

const emailSchema = z.string().trim().email("E-mail inválido").max(255);
const ESPERA_REENVIO = 60;

const Campo = ({ id, label, icon: Icon, error, children, ...props }) => (
  <div className="space-y-1.5">
    <Label htmlFor={id} className="text-sm font-semibold text-foreground">
      {label}
    </Label>
    <div className="relative">
      <Input
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        {...props}
        className={`peer ${inputClass} ${children ? "pr-12" : ""}`}
      />
      <Icon aria-hidden="true" className={iconClass} />
      {children}
    </div>
    <FieldError id={`${id}-error`} message={error} />
  </div>
);

/**
 * "Esqueci minha senha": pede o e-mail, envia um código e cria a nova senha.
 * `onDone` recebe o e-mail e a senha nova para o login entrar direto.
 */
const ForgotPassword = ({ initialEmail = "", onBack, onDone }) => {
  const [step, setStep] = useState("email");
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [wait, setWait] = useState(0);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (wait <= 0) return undefined;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const change = (field, setter) => (e) => {
    setter(e.target.value);
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const fail = (field, message) => {
    setErrors({ [field]: message });
    toast.error(message);
  };

  const sendCode = async () => {
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      fail("email", parsed.error.issues[0].message);
      return;
    }
    setLoading(true);
    try {
      await authService.requestPasswordReset({ email });
      setStep("code");
      setCode("");
      setErrors({});
      setWait(ESPERA_REENVIO);
    } catch (err) {
      toast.error("Não foi possível enviar o código", { description: err.message });
    } finally {
      setLoading(false);
    }
  };

  const savePassword = async () => {
    if (!/^\d{6}$/.test(code)) return fail("code", "Digite os 6 números do código.");
    if (password.length < 6 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      return fail("password", "Use pelo menos 6 caracteres, com letra e número.");
    }
    if (password !== confirm) return fail("confirm", "As duas senhas precisam ser iguais.");
    setLoading(true);
    try {
      await authService.resetPassword({ email, codigo: code, senha: password });
      await onDone({ email, senha: password });
    } catch (err) {
      fail("code", err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (step === "email") sendCode();
    else savePassword();
  };

  const spinner = (
    <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin opacity-80 motion-reduce:hidden" />
  );

  return (
    <div>
      <button
        type="button"
        onClick={onBack}
        className={`inline-flex min-h-[44px] items-center gap-2 text-sm ${linkClass}`}
      >
        <ArrowLeft aria-hidden="true" className="h-4 w-4" />
        Voltar para entrar
      </button>

      <h2 className="mt-2 font-display text-2xl font-bold leading-tight text-foreground sm:text-[1.75rem]">
        {step === "email" ? "Esqueceu a senha?" : "Crie sua nova senha"}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground" role="status">
        {step === "email" ? (
          "Informe o e-mail do cadastro. Vamos enviar um código de 6 números."
        ) : (
          <>
            Se <strong className="break-all text-foreground">{email.trim()}</strong> tiver cadastro, o
            código chega em instantes. Ele vale por 15 minutos. Olhe também a caixa de spam.
          </>
        )}
      </p>

      <form noValidate onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">
        {step === "email" ? (
          <Campo
            id="reset-email"
            label="E-mail"
            icon={Mail}
            error={errors.email}
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="voce@email.com"
            value={email}
            onChange={change("email", setEmail)}
          />
        ) : (
          <>
            <Campo
              id="reset-code"
              label="Código recebido por e-mail"
              icon={KeyRound}
              error={errors.code}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              value={code}
              onChange={(e) =>
                change("code", setCode)({ target: { value: e.target.value.replace(/\D/g, "") } })
              }
            />
            <Campo
              id="reset-password"
              label="Nova senha"
              icon={Lock}
              error={errors.password}
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Letra e número, mínimo 6"
              maxLength={72}
              value={password}
              onChange={change("password", setPassword)}
            >
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </Campo>
            <Campo
              id="reset-confirm"
              label="Repita a nova senha"
              icon={Lock}
              error={errors.confirm}
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Digite de novo"
              maxLength={72}
              value={confirm}
              onChange={change("confirm", setConfirm)}
            />
          </>
        )}

        <Button type="submit" disabled={loading} aria-busy={loading} className={submitClass}>
          {loading && spinner}
          {step === "email" ? "Enviar código" : "Salvar nova senha"}
        </Button>

        {step === "code" && (
          <p className="text-center text-sm text-muted-foreground">
            Não chegou?{" "}
            {wait > 0 ? (
              <span>Reenvie em {wait} s.</span>
            ) : (
              <button type="button" onClick={sendCode} disabled={loading} className={linkClass}>
                Reenviar código
              </button>
            )}{" "}
            <button type="button" onClick={() => setStep("email")} className={linkClass}>
              Trocar e-mail
            </button>
          </p>
        )}
      </form>
    </div>
  );
};

export default ForgotPassword;
