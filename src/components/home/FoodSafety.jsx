import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Pause,
  Play,
  XCircle,
} from "lucide-react";
import puppyAndDog from "@/assets/pedigree-adulto-filhote.webp";
import { alimentosPets, LIDO_EM, VEREDITOS } from "@/data/alimentosPets";

export const ALIMENTO_INTERVAL_MS = 12000;

const prefersReducedMotion = () =>
  Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);

// Cada veredito tem texto, ícone e cor: a cor nunca é a única pista.
const ESTILO = {
  nao: {
    Icone: XCircle,
    classe: "bg-red-700 text-white dark:bg-destructive dark:text-destructive-foreground",
  },
  cuidado: { Icone: CheckCircle2, classe: "bg-primary text-primary-foreground" },
  aviso: { Icone: AlertTriangle, classe: "bg-foreground text-background" },
};

// Os cartões ficam empilhados no mesmo lugar para a altura não pular; os que não
// aparecem ficam escondidos também de leitores de tela. Quem pede "menos movimento"
// no aparelho começa parado.
const FoodSafety = ({ itens = alimentosPets }) => {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(prefersReducedMotion);

  useEffect(() => {
    if (paused || itens.length < 2) return undefined;
    const timer = setTimeout(
      () => setIndex((atual) => (atual + 1) % itens.length),
      ALIMENTO_INTERVAL_MS,
    );
    return () => clearTimeout(timer);
  }, [index, paused, itens.length]);

  const ir = (passo) => setIndex((atual) => (atual + passo + itens.length) % itens.length);
  const PlayIcon = paused ? Play : Pause;
  const botao =
    "inline-flex h-11 w-11 items-center justify-center rounded-full border border-primary/30 bg-background text-primary transition-smooth hover:bg-primary hover:text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

  return (
    <section aria-labelledby="alimentos-titulo" className="container px-4 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto grid max-w-5xl overflow-hidden rounded-3xl bg-primary-soft md:grid-cols-[2fr_3fr]">
        <img
          src={puppyAndDog}
          alt="Filhote apoiado sobre um golden retriever adulto"
          loading="lazy"
          width={1000}
          height={1000}
          className="h-44 w-full object-cover sm:h-56 md:h-full"
        />
        <div className="p-5 sm:p-7">
          <h2 id="alimentos-titulo" className="font-display text-2xl font-bold text-foreground text-balance sm:text-3xl">
            Fora do pote do seu pet
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">O que cães e gatos podem ou não comer.</p>

          <div
            role="group"
            aria-roledescription="carrossel"
            aria-label="Alimentos que o pet pode ou não comer"
            className="mt-4"
          >
            <div aria-live={paused ? "polite" : "off"} className="grid">
              {itens.map((item, posicao) => {
                const ativo = posicao === index;
                const { Icone, classe } = ESTILO[item.veredito];
                return (
                  <article
                    key={item.id}
                    aria-hidden={!ativo}
                    aria-label={`${posicao + 1} de ${itens.length}`}
                    className={`col-start-1 row-start-1 ${ativo ? "animate-[fade-in_0.5s_ease-out]" : "invisible"}`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${classe}`}
                      >
                        <Icone aria-hidden="true" className="h-4 w-4" />
                        {VEREDITOS[item.veredito]}
                      </span>
                      <span className="text-[13px] font-semibold text-primary">{item.quem}</span>
                    </div>
                    <h3 className="mt-2 font-display text-xl font-bold leading-snug text-foreground">
                      {item.nome}
                    </h3>
                    <p className="mt-1 text-[15px] leading-relaxed text-foreground">{item.texto}</p>
                    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                      {item.fontes.length > 1 ? "Fontes: " : "Fonte: "}
                      {item.fontes.map((fonte, i) => (
                        <span key={fonte.url}>
                          {i > 0 && "; "}
                          <a
                            href={fonte.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            tabIndex={ativo ? 0 : -1}
                            className="font-semibold underline underline-offset-2 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                          >
                            {fonte.nome}, {fonte.titulo}
                            <ExternalLink aria-hidden="true" className="ml-1 inline h-3 w-3 align-[-1px]" />
                            <span className="sr-only"> (abre em nova aba, em inglês)</span>
                          </a>
                        </span>
                      ))}
                      . Lido em {LIDO_EM}.
                    </p>
                  </article>
                );
              })}
            </div>

            {itens.length > 1 && (
              <div className="mt-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => ir(-1)} className={botao} aria-label="Alimento anterior">
                    <ChevronLeft aria-hidden="true" className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaused((valor) => !valor)}
                    className={botao}
                    aria-label={paused ? "Continuar a troca automática" : "Pausar a troca automática"}
                  >
                    <PlayIcon aria-hidden="true" className="h-4 w-4" />
                  </button>
                  <button type="button" onClick={() => ir(1)} className={botao} aria-label="Próximo alimento">
                    <ChevronRight aria-hidden="true" className="h-5 w-5" />
                  </button>
                </div>
                <p className="text-xs font-bold text-muted-foreground" aria-hidden="true">
                  {index + 1} de {itens.length}
                </p>
              </div>
            )}
          </div>

          <p className="mt-3 text-sm text-foreground">Comeu algo que não devia? Ligue para um veterinário.</p>
        </div>
      </div>
    </section>
  );
};

export default FoodSafety;
