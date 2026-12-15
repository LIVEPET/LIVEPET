import { Link } from "react-router-dom";
import { PawPrint, Plus } from "lucide-react";
import { needsAttention, vaccineSummary } from "./vaccineStatus";

const ITEM =
  "flex min-w-0 flex-col items-center gap-1.5 rounded-2xl p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white";
const CIRCLE = "h-14 w-14 rounded-full sm:h-16 sm:w-16";

// Faixa verde da marca: todos os pets lado a lado, um toque escolhe.
const PetSelector = ({
  pets,
  selectedId,
  onSelect,
  children,
  eyebrow,
  title = "Meus pets",
  subtitle = "Toque no pet e escolha para onde ir.",
  canAdd = true,
  // Quando informado, mostra um círculo que escolhe todos os pets (selectedId null).
  allLabel,
}) => (
  <div className="relative isolate overflow-hidden rounded-3xl bg-[linear-gradient(135deg,hsl(155_70%_14%),hsl(152_76%_23%),hsl(150_72%_30%))] px-3 pb-12 pt-4 text-white shadow-card sm:px-8 sm:pb-14 sm:pt-5">
    <PawPrint className="pointer-events-none absolute -right-4 -top-5 -z-10 h-28 w-28 rotate-[28deg] text-white/10 sm:h-36 sm:w-36" aria-hidden="true" />
    <PawPrint className="pointer-events-none absolute -bottom-2 right-28 -z-10 hidden h-20 w-20 -rotate-[18deg] text-white/10 sm:block" aria-hidden="true" />

    <div className="px-1">
      {eyebrow}
      <h1 className="font-display text-2xl font-extrabold sm:text-4xl">{title}</h1>
      {pets.length > 0 && <p className="text-sm text-white/90 sm:text-base">{subtitle}</p>}
    </div>

    {children}

    {pets.length > 0 && (
      <div role="group" aria-label="Escolha o pet" className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(60px,1fr))] gap-1 sm:mt-3 sm:flex sm:flex-wrap sm:gap-4">
        {allLabel && (
          <button type="button" aria-pressed={selectedId == null} onClick={() => onSelect(null)} className={`${ITEM} sm:w-24`}>
            <span className={`${CIRCLE} flex items-center justify-center rounded-full bg-white/15 ${selectedId == null ? "ring-4 ring-[hsl(var(--accent-yellow))]" : "ring-2 ring-white/50"}`}>
              <PawPrint className="h-7 w-7" aria-hidden="true" />
            </span>
            <span className={`max-w-full truncate rounded-full px-1.5 text-sm ${selectedId == null ? "superficie-clara bg-white font-extrabold text-primary" : "font-semibold"}`}>
              {allLabel}
            </span>
          </button>
        )}
        {pets.map((pet) => {
          const selected = pet.id === selectedId;
          const { status, text } = vaccineSummary(pet.vaccines);
          const alert = needsAttention(status);
          return (
            <button
              key={pet.id}
              type="button"
              aria-pressed={selected}
              onClick={() => onSelect(pet.id)}
              className={`${ITEM} sm:w-24`}
            >
              <span className={`relative rounded-full ${selected ? "ring-4 ring-[hsl(var(--accent-yellow))]" : "ring-2 ring-white/50"}`}>
                <img src={pet.img} alt="" className={`${CIRCLE} bg-white object-cover`} />
                {alert && (
                  <span
                    className={`absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white text-xs font-extrabold text-white ${status === "overdue" ? "bg-red-600" : "bg-orange-600"}`}
                    aria-hidden="true"
                  >
                    !
                  </span>
                )}
              </span>
              <span className={`max-w-full truncate rounded-full px-1.5 text-sm ${selected ? "superficie-clara bg-white font-extrabold text-primary" : "font-semibold"}`}>
                {pet.name}
              </span>
              {alert && <span className="sr-only">, {text}</span>}
            </button>
          );
        })}
        {canAdd && (
          <Link to="/pets/novo" className={`${ITEM} sm:w-24`} aria-label="Cadastrar pet">
            <span className={`${CIRCLE} flex items-center justify-center border-2 border-dashed border-white/70`}>
              <Plus className="h-6 w-6" aria-hidden="true" />
            </span>
            <span className="text-sm font-semibold" aria-hidden="true">Novo</span>
          </Link>
        )}
      </div>
    )}
  </div>
);

export default PetSelector;
