import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import RotatingTip from "@/components/RotatingTip";
import { PET_TIPS } from "@/lib/petTips";
import heroPets from "@/assets/hero-tutora-golden.webp";

// `children` troca o texto e o botão abaixo do título (usado por quem já entrou na conta).
const Hero = ({ children }) => {
  return (
    <section className="relative overflow-hidden gradient-soft">
      {/* No celular: título, foto e botão. No computador: texto à esquerda e foto à direita. */}
      <div className="container relative grid gap-5 py-6 sm:gap-7 sm:py-10 lg:grid-cols-[1.1fr_1fr] lg:grid-rows-[auto_auto] lg:items-center lg:gap-x-12 lg:py-12 [@media(max-height:760px)]:lg:py-8">
        <div className="flex flex-col gap-4 animate-fade-up sm:gap-6 lg:col-start-1 lg:row-start-1 lg:self-end">
          <RotatingTip tips={PET_TIPS} />

          <h1 className="font-display text-4xl font-bold leading-[1.02] text-foreground text-balance sm:text-5xl lg:text-6xl [@media(max-height:760px)]:lg:text-5xl">
            Todo pet tem uma história.{" "}
            <span className="text-primary">Cuide da dele.</span>
          </h1>
        </div>

        <div className="order-last flex flex-col gap-5 animate-fade-up lg:order-none lg:col-start-1 lg:row-start-2 lg:self-start">
          {children ?? (
            <>
              <p className="max-w-lg text-base text-muted-foreground sm:text-lg">
                Guarde as vacinas e o pedigree do seu pet num lugar só, com um QR
                Code para quem encontrar o bichinho falar com você.
              </p>

              {/* CTA group — destaque máximo */}
              <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-center sm:gap-5">
                <div className="w-full sm:w-auto">
                  <Button
                    asChild
                    size="lg"
                    className="shine group h-14 w-full rounded-full px-8 text-base font-bold shadow-soft transition-smooth hover:-translate-y-0.5 hover:shadow-glow sm:h-16 sm:w-auto sm:px-10 sm:text-lg [@media(max-height:760px)]:lg:h-14"
                  >
                    <Link to="/login?tab=signup">
                      Criar conta grátis
                      <ArrowRight className="ml-2 h-5 w-5 transition-smooth group-hover:translate-x-1" />
                    </Link>
                  </Button>
                </div>
                <a
                  href="#features"
                  className="inline-flex min-h-[44px] items-center gap-1 text-sm font-semibold text-foreground underline-offset-4 hover:text-primary hover:underline"
                >
                  Ver o que dá para fazer <span aria-hidden="true">→</span>
                </a>
              </div>
            </>
          )}
        </div>

        {/* Foto principal: tutora e cachorro (foto real, ver src/assets/CREDITOS.md) */}
        <div
          className="relative mx-auto w-full max-w-md animate-fade-up sm:max-w-lg lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:max-w-[min(32rem,calc(100svh-10.5rem))]"
          style={{ animationDelay: "120ms" }}
        >
          <div className="relative aspect-[6/5] sm:aspect-square">
            {/* moldura arredondada da foto */}
            <div className="relative h-full w-full overflow-hidden rounded-3xl shadow-card">
              <img
                src={heroPets}
                alt="Tutora sorrindo de olhos fechados abraçada a um golden retriever no jardim"
                width={1200}
                height={1200}
                className="h-full w-full object-cover object-[50%_40%] sm:object-center"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Hero;
