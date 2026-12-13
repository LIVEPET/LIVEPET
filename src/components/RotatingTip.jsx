import { useEffect, useState } from "react";
import { Pause, Play } from "lucide-react";

export const TIP_INTERVAL_MS = 8000;

const prefersReducedMotion = () =>
  Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);

// Selo que troca de frase sozinho. Um toque ou clique pausa e continua.
// Quem pede "menos movimento" no aparelho começa com as frases paradas.
const RotatingTip = ({ tips }) => {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(prefersReducedMotion);

  useEffect(() => {
    if (paused || tips.length < 2) return undefined;
    const timer = setTimeout(
      () => setIndex((current) => (current + 1) % tips.length),
      TIP_INTERVAL_MS,
    );
    return () => clearTimeout(timer);
  }, [index, paused, tips.length]);

  const action = paused ? "Continuar frases" : "Pausar frases";
  const Icon = paused ? Play : Pause;

  return (
    <button
      type="button"
      title={action}
      onClick={() => setPaused((value) => !value)}
      className="inline-flex min-h-[34px] w-fit max-w-full items-center gap-2 rounded-full border border-primary/20 bg-card/80 px-4 py-2 text-left text-xs font-semibold text-primary backdrop-blur"
    >
      <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-warm" />
      <span key={index} className="animate-[fade-in_0.5s_ease-out]">
        {tips[index]}
      </span>
      <span className="sr-only">. {action}</span>
    </button>
  );
};

export default RotatingTip;
