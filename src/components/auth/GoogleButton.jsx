import { useEffect, useRef, useState } from "react";
import { Loader2, Lock } from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";
import { googleClientId, ouvirGoogle, prepararGoogle } from "@/lib/googleLogin";

// O botão oficial aceita de 200 a 400 px de largura.
const LARGURA_MINIMA = 200;
const LARGURA_MAXIMA = 400;

/**
 * "Continuar com o Google": o botão é desenhado pelo próprio Google, dentro da caixa abaixo.
 * Sem VITE_GOOGLE_CLIENT_ID, nada aparece e nada do Google é carregado.
 *
 * - bloqueado: falta o aceite dos Termos; o botão fica apagado e o toque só avisa (onBloqueado).
 * - ocupado: a tela está conferindo a conta no servidor.
 * - onCredential(credential): chamado quando o Google devolve a identificação.
 */
const GoogleButton = ({ bloqueado = false, ocupado = false, erro, onBloqueado, onCredential }) => {
  const clientId = googleClientId();
  const { resolvedTheme } = useTheme();
  const caixa = useRef(null);
  const alvo = useRef(null);
  const aoReceber = useRef(onCredential);
  const [estado, setEstado] = useState("carregando");
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    aoReceber.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    if (!clientId) return undefined;
    let vivo = true;
    let observador;
    let larguraDesenhada = 0;
    setEstado("carregando");
    const parar = ouvirGoogle((credential) => aoReceber.current?.(credential));

    prepararGoogle(clientId)
      .then((google) => {
        if (!vivo || !alvo.current) return;
        const desenhar = () => {
          if (!alvo.current) return;
          const disponivel = caixa.current?.clientWidth || LARGURA_MAXIMA;
          const largura = Math.round(Math.min(LARGURA_MAXIMA, Math.max(LARGURA_MINIMA, disponivel)));
          if (largura === larguraDesenhada) return;
          larguraDesenhada = largura;
          google.accounts.id.renderButton(alvo.current, {
            type: "standard",
            theme: resolvedTheme === "dark" ? "filled_black" : "outline",
            size: "large",
            text: "continue_with",
            shape: "pill",
            logo_alignment: "left",
            width: String(largura),
            locale: "pt-BR",
          });
        };
        desenhar();
        // Girar o celular ou mudar a janela: o botão acompanha a largura do cartão.
        if (typeof ResizeObserver !== "undefined" && caixa.current) {
          observador = new ResizeObserver(desenhar);
          observador.observe(caixa.current);
        }
        setEstado("pronto");
      })
      .catch(() => {
        if (vivo) setEstado("falhou");
      });

    return () => {
      vivo = false;
      observador?.disconnect();
      parar();
    };
  }, [clientId, resolvedTheme, tentativa]);

  if (!clientId) return null;

  const parado = bloqueado || ocupado;

  return (
    <div className="flex flex-col gap-2.5" data-testid="google-entrada">
      <div className="relative my-1 flex items-center" aria-hidden="true">
        <div className="flex-1 border-t border-border" />
        <span className="px-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">ou</span>
        <div className="flex-1 border-t border-border" />
      </div>

      <div ref={caixa} className="relative flex min-h-[44px] w-full items-center justify-center">
        {estado === "carregando" && (
          <div
            role="status"
            className="h-11 w-full max-w-[400px] rounded-full border border-border bg-muted/60 motion-safe:animate-pulse"
          >
            <span className="sr-only">Carregando a entrada com Google...</span>
          </div>
        )}

        {/* O Google desenha o botão aqui dentro. */}
        <div
          ref={alvo}
          data-testid="google-botao"
          inert={parado ? "" : undefined}
          aria-hidden={parado ? "true" : undefined}
          className={cn(
            "flex justify-center motion-safe:transition-[opacity,filter,transform] motion-safe:duration-300 motion-safe:ease-out",
            estado !== "pronto" && "hidden",
            parado && "pointer-events-none opacity-45 saturate-50",
            !parado && "motion-safe:active:scale-[0.99]",
          )}
        />

        {/* Sem o aceite, o toque não chega ao Google: só mostra o que falta. */}
        {estado === "pronto" && bloqueado && !ocupado && (
          <button
            type="button"
            onClick={onBloqueado}
            aria-describedby="google-falta-aceite"
            className="absolute inset-0 z-10 cursor-not-allowed rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <span className="sr-only">Continuar com o Google</span>
          </button>
        )}

        {estado === "falhou" && (
          <div role="alert" className="w-full rounded-xl border border-border bg-muted/50 px-4 py-3 text-center text-sm text-muted-foreground">
            Não foi possível carregar a entrada com Google. Use e-mail e senha.
            <button
              type="button"
              onClick={() => setTentativa((n) => n + 1)}
              className="ml-1 inline-flex min-h-[32px] items-center rounded font-semibold text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Tentar de novo
            </button>
          </div>
        )}
      </div>

      {estado === "pronto" && ocupado && (
        <p role="status" className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:hidden" />
          Conferindo a sua conta Google...
        </p>
      )}

      {estado === "pronto" && bloqueado && !ocupado && (
        <p
          id="google-falta-aceite"
          className="flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground motion-safe:animate-fade-up"
        >
          <Lock aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
          Marque a caixa de aceite para liberar o Google.
        </p>
      )}

      {erro && (
        <p id="google-error" role="alert" className="text-center text-sm font-medium text-destructive">
          {erro}
        </p>
      )}
    </div>
  );
};

export default GoogleButton;
