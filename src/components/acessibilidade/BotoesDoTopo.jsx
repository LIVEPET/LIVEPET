import { Moon, PersonStanding, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { abrirAcessibilidade } from "./eventos";

const CLASSE =
  "h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-card text-primary outline-none transition-smooth hover:border-primary/40 hover:shadow-soft focus-visible:ring-2 focus-visible:ring-primary";

const BotoesDoTopo = () => {
  const { resolvedTheme, setTheme } = useTheme();
  const escuro = resolvedTheme === "dark";
  const rotulo = escuro ? "Usar tema claro" : "Usar tema escuro";
  const Icone = escuro ? Sun : Moon;

  return (
    <>
      {/* Em telas muito estreitas o tema fica dentro do botão de acessibilidade. */}
      <button
        type="button"
        onClick={() => setTheme(escuro ? "light" : "dark")}
        aria-label={rotulo}
        title={rotulo}
        className={`hidden min-[380px]:inline-flex ${CLASSE}`}
      >
        <Icone aria-hidden="true" className="h-5 w-5" />
      </button>
      <button
        type="button"
        onClick={abrirAcessibilidade}
        aria-label="Acessibilidade e voz"
        title="Acessibilidade e voz"
        aria-haspopup="dialog"
        className={`inline-flex ${CLASSE}`}
      >
        <PersonStanding aria-hidden="true" className="h-6 w-6" />
      </button>
    </>
  );
};

export default BotoesDoTopo;
