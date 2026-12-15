import { useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Pause,
  Play,
} from "lucide-react";
import { curiosidadesPedigree } from "@/data/curiosidadesPedigree";

export const CURIOSIDADE_INTERVAL_MS = 12000;

const prefersReducedMotion = () =>
  Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);

// Cartão "Você sabia?" que troca sozinho. Quem pede "menos movimento" no aparelho
// começa parado. Todos os cartões ficam empilhados no mesmo lugar para a altura
// não pular; os que não aparecem ficam escondidos também de leitores de tela.
const CuriosidadesPedigree = ({ itens = curiosidadesPedigree }) => {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(prefersReducedMotion);

  useEffect(() => {
    if (paused || itens.length < 2) return undefined;
    const timer = setTimeout(
      () => setIndex((atual) => (atual + 1) % itens.length),
      CURIOSIDADE_INTERVAL_MS,
    );
    return () => clearTimeout(timer);
  }, [index, paused, itens.length]);

  const ir = (passo) =>
    setIndex((atual) => (atual + passo + itens.length) % itens.length);
  const PlayIcon = paused ? Play : Pause;
  const botao =
    "inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white transition-smooth hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white";

  return (
    <section
      aria-roledescription="carrossel"
      aria-label="Você sabia? Curiosidades sobre pedigree e cuidados"
      className="w-full rounded-2xl border border-white/20 bg-white/10 p-4 text-left text-white lg:col-span-2 lg:flex lg:items-center lg:gap-6 lg:px-6"
    >
      <div aria-live={paused ? "polite" : "off"} className="grid lg:flex-1">
        {itens.map((item, posicao) => {
          const ativo = posicao === index;
          return (
            <article
              key={item.id}
              aria-hidden={!ativo}
              aria-label={`${posicao + 1} de ${itens.length}`}
              className={`col-start-1 row-start-1 ${ativo ? "animate-[fade-in_0.5s_ease-out]" : "invisible"}`}
            >
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-[hsl(var(--accent-yellow))]">
                Você sabia? · {item.tema}
              </p>
              <h2 className="mt-1 font-display text-lg font-bold leading-snug">
                {item.titulo}
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-white/90">
                {item.texto}
              </p>
              <p className="mt-2 text-xs leading-relaxed text-white/80">
                Fonte:{" "}
                <a
                  href={item.fonte.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  tabIndex={ativo ? 0 : -1}
                  className="inline-flex items-center gap-1 font-semibold text-white underline underline-offset-2 hover:text-[hsl(var(--accent-yellow))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  {item.fonte.nome}, {item.fonte.titulo}
                  <ExternalLink
                    aria-hidden="true"
                    className="h-3 w-3 shrink-0"
                  />
                  <span className="sr-only"> (abre em nova aba)</span>
                </a>
                . Lido em {item.fonte.lido}.
              </p>
            </article>
          );
        })}
      </div>

      {itens.length > 1 && (
        <div className="mt-3 flex items-center justify-between gap-2 lg:mt-0 lg:shrink-0 lg:flex-col lg:items-end lg:gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => ir(-1)}
              className={botao}
              aria-label="Curiosidade anterior"
            >
              <ChevronLeft aria-hidden="true" className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setPaused((valor) => !valor)}
              className={botao}
              aria-label={
                paused
                  ? "Continuar a troca automática"
                  : "Pausar a troca automática"
              }
            >
              <PlayIcon aria-hidden="true" className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => ir(1)}
              className={botao}
              aria-label="Próxima curiosidade"
            >
              <ChevronRight aria-hidden="true" className="h-5 w-5" />
            </button>
          </div>
          <p className="text-xs font-bold text-white/85" aria-hidden="true">
            {index + 1} de {itens.length}
          </p>
        </div>
      )}
    </section>
  );
};

export default CuriosidadesPedigree;
