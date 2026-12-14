import { useCallback, useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import FAQ from "@/components/FAQ";
import Hero from "@/components/Hero";
import QuickTasks from "@/components/QuickTasks";
import { petsService } from "@/services/api";
import FoodSafety from "./FoodSafety";
import MemberPanel from "./MemberPanel";

/** Pets do tutor: `pets` nulo enquanto carrega; falha nunca vira "zero pets". */
const useMyPets = () => {
  const [state, setState] = useState({ pets: null, error: false });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setState({ pets: null, error: false });

    const load = async () => {
      try {
        const pets = await petsService.list();
        if (!Array.isArray(pets)) throw new Error("Resposta inválida.");
        if (active) setState({ pets, error: false });
      } catch {
        if (active) setState({ pets: null, error: true });
      }
    };

    load();
    return () => {
      active = false;
    };
  }, [attempt]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  return { ...state, retry };
};

const Welcome = ({ name, pets, error }) => {
  const first = !error && pets?.length === 0;

  return (
    <>
      <div>
        <h2 className="font-display text-2xl font-bold text-foreground text-balance sm:text-3xl">
          Seja bem-vindo{name ? `, ${name}` : ""}!
        </h2>
        <p className="mt-2 max-w-lg text-base text-muted-foreground sm:text-lg">
          {first
            ? "Sua conta está pronta. Agora é a vez de contar a história do seu pet."
            : "Que bom ver você de novo. Veja como os seus pets estão."}
        </p>
      </div>
      <Button
        asChild
        size="lg"
        className="shine group h-14 w-full rounded-full px-8 text-base font-bold shadow-soft transition-smooth hover:-translate-y-0.5 hover:shadow-glow sm:h-16 sm:w-fit sm:px-10 sm:text-lg [@media(max-height:760px)]:lg:h-14"
      >
        <Link to={first ? "/pets/novo" : "/pets"}>
          {first ? "Cadastrar meu primeiro pet" : "Ver meus pets"}
          <ArrowRight aria-hidden="true" className="ml-2 h-5 w-5 transition-smooth group-hover:translate-x-1" />
        </Link>
      </Button>
    </>
  );
};

/** Início de quem já entrou na conta. */
const MemberHome = ({ user }) => {
  const { pets, error, retry } = useMyPets();
  const { hash } = useLocation();
  // A ajuda fica guardada: só aparece para quem tocar em "Central de Ajuda" no rodapé.
  const showHelp = hash === "#faq";

  useEffect(() => {
    if (showHelp) document.getElementById("faq")?.scrollIntoView?.();
  }, [showHelp]);

  const name = user.nome?.trim().split(/\s+/)[0];

  return (
    <div className="bg-background [&>section]:scroll-mt-24">
      <Hero>
        <Welcome name={name} pets={pets} error={error} />
      </Hero>
      <MemberPanel user={user} pets={pets} error={error} onRetry={retry} />
      <QuickTasks member />
      <FoodSafety />
      {showHelp && <FAQ />}
    </div>
  );
};

export default MemberHome;
