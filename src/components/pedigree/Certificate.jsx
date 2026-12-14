import { useState } from "react";
import { BadgeCheck, FilePlus2, PawPrint } from "lucide-react";
import HaveRegistry from "./HaveRegistry";
import NewRequest from "./NewRequest";
import { speciesOf } from "./officialData";

const MODES = [
  ["new", "Quero tirar", FilePlus2],
  ["have", "Já tenho", BadgeCheck],
];

// Os dois caminhos do pedigree oficial: pedir um novo ou guardar o que já existe.
const Certificate = ({ pet, lineage, onSaved }) => {
  const species = speciesOf(pet);
  const [mode, setMode] = useState(lineage?.registro ? "have" : "new");

  if (!species) {
    return (
      <p className="flex items-start gap-2 rounded-2xl bg-muted p-3 text-sm text-foreground">
        <PawPrint className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        Por enquanto o pedido de pedigree cobre cães e gatos. A família de {pet.nome} pode ser guardada na aba Família.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div role="group" aria-label="O que você precisa" className="grid grid-cols-2 gap-2">
        {MODES.map(([value, label, Icon]) => (
          <button
            key={value}
            type="button"
            aria-pressed={mode === value}
            onClick={() => setMode(value)}
            className={`flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border-2 text-sm font-extrabold ${mode === value ? "border-primary bg-primary-soft text-primary" : "border-border text-muted-foreground"}`}
          >
            <Icon className="h-5 w-5 shrink-0" aria-hidden="true" /> {label}
          </button>
        ))}
      </div>
      {/* Os dois ficam montados para não perder o que foi digitado ao alternar. */}
      <div hidden={mode !== "new"}>
        <NewRequest pet={pet} lineage={lineage} species={species} />
      </div>
      <div hidden={mode !== "have"}>
        <HaveRegistry pet={pet} lineage={lineage} species={species} onSaved={onSaved} />
      </div>
    </div>
  );
};

export default Certificate;
