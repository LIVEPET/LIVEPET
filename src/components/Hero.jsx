import { Link } from "react-router-dom";
import { ArrowRight, Sparkles, Heart, PawPrint } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import heroPets from "@/assets/hero-tutora-pets.webp";

const Hero = ({ stats, loading, error }) => {
  return (
    <section className="relative overflow-hidden gradient-mesh">
      <div className="blob h-[420px] w-[420px] -left-20 top-10 bg-warm/40" />
      <div className="blob h-[500px] w-[500px] -right-32 -top-20 bg-primary/30 animate-blob" />
      <div className="blob h-[300px] w-[300px] left-1/3 bottom-0 bg-yellow/20" />

      {/* No celular: título, foto e botão. No computador: texto à esquerda e foto à direita. */}
      <div className="container relative grid gap-5 py-6 sm:gap-7 sm:py-10 lg:grid-cols-[1.1fr_1fr] lg:grid-rows-[auto_auto] lg:items-center lg:gap-x-12 lg:py-12 [@media(max-height:760px)]:lg:py-8">
        <div className="flex flex-col gap-4 animate-fade-up sm:gap-6 lg:col-start-1 lg:row-start-1 lg:self-end">
          <span className="inline-flex w-fit items-center gap-2 rounded-full border border-primary/20 bg-card/80 px-4 py-2 text-xs font-semibold text-primary backdrop-blur">
            <Sparkles className="h-3.5 w-3.5 text-warm" />
            Para o seu pet e quem cuida
          </span>

          <h1 className="font-display text-4xl font-bold leading-[1.02] text-foreground text-balance sm:text-5xl lg:text-6xl [@media(max-height:760px)]:lg:text-5xl">
            Todo pet tem uma história.{" "}
            <span className="italic text-primary">Cuide da dele.</span>
          </h1>
        </div>

        <div className="order-last flex flex-col gap-5 animate-fade-up lg:order-none lg:col-start-1 lg:row-start-2 lg:self-start">
          <p className="max-w-lg text-base text-muted-foreground sm:text-lg">
            Vacinas, árvore genealógica e Cartão Animal com QR Code do seu pet.
            E ainda: adoção responsável e clínicas.
          </p>

          {/* CTA group — destaque máximo */}
          <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-center sm:gap-5">
            <div className="relative w-full sm:w-auto">
              {/* glow pulse atrás do CTA */}
              <span className="pointer-events-none absolute inset-0 -z-10 rounded-full bg-warm/50 blur-2xl animate-pulse" />
              <Button
                asChild
                size="lg"
                className="group h-14 w-full rounded-full bg-warm px-8 text-base font-bold text-warm-foreground shadow-warm ring-2 ring-warm/30 ring-offset-2 ring-offset-background transition-bounce hover:scale-[1.04] hover:bg-warm/90 sm:h-16 sm:w-auto sm:px-10 sm:text-lg [@media(max-height:760px)]:lg:h-14"
              >
                <Link to="/login">
                  <PawPrint className="mr-2 h-5 w-5 animate-wiggle-slow" />
                  Começar grátis
                  <ArrowRight className="ml-2 h-5 w-5 transition-smooth group-hover:translate-x-1" />
                </Link>
              </Button>
            </div>
            <a
              href="#features"
              className="inline-flex min-h-[44px] items-center text-sm font-semibold text-foreground underline-offset-4 hover:text-primary hover:underline"
            >
              Ver o que dá pra fazer →
            </a>
          </div>

          <div className="flex items-center justify-center gap-3 sm:justify-start">
            <span
              className="text-xs font-medium text-muted-foreground"
              aria-live="polite"
            >
              {loading ? (
                <Skeleton className="h-4 w-28" />
              ) : error ? (
                "— tutores"
              ) : (
                `+${stats.tutores} tutores já fazem parte`
              )}
            </span>
          </div>
        </div>

        {/* Foto principal: tutora e pets */}
        <div
          className="relative mx-auto w-full max-w-md animate-fade-up sm:max-w-lg lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:max-w-[min(32rem,calc(100svh-10.5rem))]"
          style={{ animationDelay: "120ms" }}
        >
          {/* halo gradiente */}
          <div className="absolute inset-0 -z-10 rounded-full bg-gradient-to-br from-warm/30 via-yellow/20 to-primary/20 blur-3xl" />

          {/* circle backdrop */}
          <div className="relative aspect-[6/5] sm:aspect-square">
            {/* hearts and paws decor */}
            <Heart
              className="absolute -left-2 top-10 z-10 h-6 w-6 fill-warm/80 text-warm/80 animate-float-y"
              style={{ animationDelay: "0.2s" }}
            />

            <PawPrint
              className="absolute -right-2 top-6 z-10 h-5 w-5 text-primary/70 animate-float-y"
              style={{ animationDelay: "0.6s" }}
            />

            <Sparkles className="absolute right-2 bottom-12 z-10 h-5 w-5 text-accent-yellow animate-twinkle" />

            <Heart
              className="absolute left-2 bottom-8 z-10 h-4 w-4 fill-primary/60 text-primary/60 animate-float-y"
              style={{ animationDelay: "1.1s" }}
            />

            {/* moldura arredondada da foto */}
            <div className="relative h-full w-full overflow-hidden rounded-3xl shadow-glow lg:rounded-[2.5rem] ring-4 ring-card/70">
              <img
                src={heroPets}
                alt="Tutora sorrindo no sofá com um buldogue francês e um gato siamês"
                width={1200}
                height={1200}
                className="h-full w-full object-cover object-[50%_40%] sm:object-center"
              />

              <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-primary/10 via-transparent to-warm/10" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Hero;
