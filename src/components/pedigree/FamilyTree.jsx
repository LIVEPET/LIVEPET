import { Clock, PawPrint, PencilLine, Plus, ShieldCheck } from "lucide-react";
import { showRegistry, sideStatus } from "./lineageData";

const STATUS = {
  linked: { icon: ShieldCheck, label: "Aprovado", tone: "bg-primary-soft text-primary" },
  pending: { icon: Clock, label: "Aguardando", tone: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" },
  typed: { icon: PencilLine, label: "Você informou", tone: "bg-muted text-muted-foreground" },
};

const Seal = ({ status }) => {
  const { icon: Icon, label, tone } = STATUS[status];
  return (
    <span className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${tone}`}>
      <Icon className="h-3 w-3" aria-hidden="true" /> {label}
    </span>
  );
};

const Slot = ({ role, name, registry, status, fallback, onAdd, small }) => {
  const box = `flex w-full min-w-0 flex-col items-center rounded-2xl px-2 text-center ${small ? "py-2" : "py-3"}`;
  if (!name && !status) {
    return (
      <button
        type="button"
        onClick={onAdd}
        className={`${box} min-h-[64px] justify-center border-2 border-dashed border-border text-muted-foreground transition-colors hover:border-primary hover:text-primary`}
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        <span className="text-xs font-bold">
          <span className="sr-only">Adicionar </span>
          {role}
        </span>
      </button>
    );
  }
  return (
    <div className={`${box} border border-border bg-card`}>
      <span className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">{role}</span>
      <span className={`max-w-full break-words font-display font-bold text-foreground ${small ? "text-sm" : "text-base"}`}>
        {name || fallback}
      </span>
      {registry && <span className="max-w-full break-all text-[11px] text-muted-foreground">{registry}</span>}
      {status && <Seal status={status} />}
    </div>
  );
};

// Três gerações: o pet, os pais e os avós.
const FamilyTree = ({ pet, photo, lineage, sent, onAdd }) => {
  const column = (side) => {
    const male = side === "pai";
    const status = sideStatus(lineage, side, pet.id, sent);
    const branch = male ? "pat" : "mat";
    const grand = [
      { key: `avo_${branch}_m`, role: male ? "Avô paterno" : "Avô materno" },
      { key: `avo_${branch}_f`, role: male ? "Avó paterna" : "Avó materna" },
    ];
    return (
      <li className="relative flex min-w-0 flex-col items-center gap-2 pt-3 before:absolute before:left-1/2 before:top-0 before:h-3 before:w-0.5 before:-translate-x-1/2 before:bg-primary/60">
        <Slot
          role={male ? "Pai" : "Mãe"}
          name={lineage?.[`${side}_nome`]}
          registry={showRegistry(lineage?.[`${side}_registro`], status === "linked")}
          status={status}
          fallback={status === "pending" ? "Pedido enviado" : "Pet do LivePet"}
          onAdd={onAdd}
        />
        <ul className="grid w-full grid-cols-1 gap-2 border-t-2 border-primary/60 pt-2 sm:grid-cols-2">
          {grand.map(({ key, role }) => (
            <li key={key} className="min-w-0">
              <Slot
                small
                role={role}
                name={lineage?.[`${key}_nome`]}
                registry={showRegistry(lineage?.[`${key}_registro`])}
                onAdd={onAdd}
              />
            </li>
          ))}
        </ul>
      </li>
    );
  };

  return (
    <div role="group" aria-label={`Árvore genealógica de ${pet.nome}`}>
      <div className="flex flex-col items-center">
        <img src={photo} alt="" className="h-20 w-20 rounded-full object-cover ring-4 ring-primary-soft" />
        <p className="mt-1.5 max-w-full break-words font-display text-lg font-extrabold text-foreground">{pet.nome}</p>
        <p className="flex items-center gap-1 text-xs text-muted-foreground">
          <PawPrint className="h-3 w-3" aria-hidden="true" /> {pet.raca || "Raça não informada"}
        </p>
        <span className="h-3 w-0.5 bg-primary/60" aria-hidden="true" />
      </div>
      <ul className="relative grid grid-cols-2 gap-2 before:absolute before:left-[calc(25%-2px)] before:right-[calc(25%-2px)] before:top-0 before:h-0.5 before:bg-primary/60 sm:gap-4 sm:before:left-[calc(25%-4px)] sm:before:right-[calc(25%-4px)]">
        {column("pai")}
        {column("mae")}
      </ul>
    </div>
  );
};

export default FamilyTree;
