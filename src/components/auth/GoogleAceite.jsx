import { Loader2 } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import TextoAceite from "./TextoAceite";

/**
 * Aba "Entrar": a pessoa tocou no Google, mas ainda não há conta com esse e-mail.
 * Antes de criar, a tela pede o aceite dos Termos e da Política. Só com a caixa
 * marcada e o toque em "Aceitar e criar conta" o pedido é enviado de novo.
 */
const GoogleAceite = ({ mensagem, marcado, onMarcar, ocupado = false, erro, onCriar, onCancelar }) => (
  <div className="flex flex-col gap-2.5" data-testid="google-aceite">
    <div className="relative my-1 flex items-center" aria-hidden="true">
      <div className="flex-1 border-t border-border" />
      <span className="px-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">ou</span>
      <div className="flex-1 border-t border-border" />
    </div>

    <div
      role="group"
      aria-labelledby="google-aceite-titulo"
      className="rounded-2xl border border-primary/30 bg-primary-soft/60 p-4 motion-safe:animate-fade-up"
    >
      <p id="google-aceite-titulo" role="status" className="text-sm font-semibold leading-snug text-foreground">
        {mensagem}
      </p>

      <label
        className={`mt-3 flex items-start gap-2 rounded-lg text-sm text-muted-foreground motion-safe:transition-[background-color,box-shadow] motion-safe:duration-200 ${erro ? "bg-destructive/5 shadow-[0_0_0_6px_hsl(var(--destructive)/0.05)]" : ""}`}
      >
        <Checkbox
          id="terms-google"
          className="mt-0.5 bg-card"
          checked={marcado}
          disabled={ocupado}
          aria-invalid={Boolean(erro)}
          aria-describedby={erro ? "terms-google-error" : undefined}
          onCheckedChange={(checked) => onMarcar(checked === true)}
        />
        <TextoAceite avisoId="abre-nova-aba-google" />
      </label>
      <span id="abre-nova-aba-google" hidden>
        Abre em nova aba
      </span>
      {erro && (
        <p id="terms-google-error" role="alert" className="mt-1.5 text-sm font-medium text-destructive">
          {erro}
        </p>
      )}

      <div className="mt-3 flex flex-col gap-1 sm:flex-row-reverse sm:gap-2">
        <button
          type="button"
          onClick={onCriar}
          disabled={ocupado}
          aria-busy={ocupado}
          className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition-[background-color,transform,opacity] duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-safe:active:scale-[0.98] disabled:opacity-80 [@media(hover:hover)]:hover:bg-[hsl(152_76%_20%)] dark:[@media(hover:hover)]:hover:bg-primary-glow"
        >
          {ocupado ? (
            <>
              <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:hidden" />
              Criando sua conta...
            </>
          ) : (
            "Aceitar e criar conta"
          )}
        </button>
        <button
          type="button"
          onClick={onCancelar}
          disabled={ocupado}
          className="min-h-[48px] rounded-xl px-4 text-sm font-semibold text-muted-foreground transition-colors hover:bg-card hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-safe:active:scale-[0.98] disabled:opacity-60"
        >
          Agora não
        </button>
      </div>
    </div>
  </div>
);

export default GoogleAceite;
