import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Award, Heart, PawPrint, QrCode, Syringe } from "lucide-react";
import { Button } from "@/components/ui/button";

const benefits = [
  { icon: Syringe, title: "Vacinas", text: "Datas e doses registradas pela clínica." },
  { icon: QrCode, title: "QR Code", text: "Quem encontrar o bichinho fala com você." },
  { icon: Award, title: "Pedigree", text: "A linhagem organizada e fácil de achar." },
];

// Trilha de patinhas que "caminha" no fundo, só como enfeite.
const paws = [
  { top: "72%", left: "4%", rotate: 70 },
  { top: "84%", left: "14%", rotate: 100 },
  { top: "70%", left: "24%", rotate: 70 },
  { top: "14%", left: "80%", rotate: 40 },
  { top: "6%", left: "90%", rotate: 70 },
];

/** Vira verdadeiro quando o bloco aparece na tela (sem suporte, já começa visível). */
const useReveal = () => {
  const ref = useRef(null);
  const [shown, setShown] = useState(() => typeof IntersectionObserver === "undefined");

  useEffect(() => {
    if (shown || !ref.current) return undefined;
    const observer = new IntersectionObserver(
      (entries) => entries.some((entry) => entry.isIntersecting) && setShown(true),
      { threshold: 0.2 },
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [shown]);

  return [ref, shown];
};

const CTABanner = () => {
  const [ref, shown] = useReveal();
  const enter = `transition-all duration-700 ease-out motion-reduce:transition-none ${
    shown ? "translate-x-0 translate-y-0 opacity-100" : "translate-y-6 opacity-0"
  }`;

  return (
    <section ref={ref} className="container py-8 sm:py-12" aria-labelledby="cta-titulo">
      <div className="superficie-clara relative isolate overflow-hidden rounded-3xl bg-[linear-gradient(135deg,hsl(155_70%_14%),hsl(152_76%_23%),hsl(150_72%_27%))] px-6 py-10 shadow-glow sm:px-10 md:px-14 md:py-14">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/10 blur-2xl motion-safe:animate-float-y" />
          <div className="absolute -bottom-24 left-1/4 h-64 w-64 rounded-full bg-warm/25 blur-3xl motion-safe:animate-float-y [animation-delay:1.5s]" />
          {paws.map((paw, index) => (
            <span
              key={`${paw.top}-${paw.left}`}
              className="absolute motion-safe:animate-[pulse_3s_ease-in-out_infinite]"
              style={{ top: paw.top, left: paw.left, animationDelay: `${index * 0.45}s` }}
            >
              <PawPrint className="h-7 w-7 text-white/15" style={{ transform: `rotate(${paw.rotate}deg)` }} />
            </span>
          ))}
        </div>

        <div className="grid items-center gap-8 lg:grid-cols-[1.1fr_1fr] lg:gap-12">
          <div className={`flex flex-col items-center gap-4 text-center lg:items-start lg:text-left ${enter}`}>
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
              <Heart aria-hidden="true" className="h-6 w-6 fill-warm text-warm motion-safe:animate-heartbeat" />
            </span>
            <h2
              id="cta-titulo"
              className="font-display text-3xl font-bold leading-tight text-primary-foreground text-balance md:text-4xl"
            >
              Cuide melhor do seu pet hoje.
            </h2>
            <p className="max-w-md text-base text-primary-foreground/90">
              É de graça. Basta nome, e-mail e senha.
            </p>
            <Button
              asChild
              size="lg"
              className="superficie-clara shine group mt-2 h-14 w-full rounded-full bg-white px-8 text-base font-bold text-primary shadow-soft transition-bounce hover:scale-[1.04] hover:bg-white focus-visible:ring-white sm:w-auto"
            >
              <Link to="/login?tab=signup">
                Criar conta grátis
                <ArrowRight
                  aria-hidden="true"
                  className="ml-2 h-5 w-5 transition-smooth group-hover:translate-x-1.5"
                />
              </Link>
            </Button>
          </div>

          <ul className="grid gap-3">
            {benefits.map(({ icon: Icon, title, text }, index) => (
              <li
                key={title}
                className={enter}
                style={{ transitionDelay: `${200 + index * 150}ms` }}
              >
                <div
                  className={`group flex items-center gap-4 rounded-2xl border border-white/20 bg-white/10 p-4 backdrop-blur transition-smooth hover:-translate-y-1 hover:bg-white/20 ${
                    index === 1 ? "lg:translate-x-6" : ""
                  }`}
                >
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl superficie-clara bg-white text-primary transition-bounce group-hover:-rotate-6 group-hover:scale-110">
                    <Icon aria-hidden="true" className="h-6 w-6" />
                  </span>
                  <span className="text-primary-foreground">
                    <span className="block font-display text-lg font-bold leading-tight">{title}</span>
                    <span className="block text-sm text-primary-foreground/90">{text}</span>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
};

export default CTABanner;
