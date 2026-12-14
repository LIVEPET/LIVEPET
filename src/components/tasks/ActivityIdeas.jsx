import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Shuffle } from "lucide-react";
import { activitiesFor } from "./taskData";

const SHOWN = 4;

// Ideias para fazer junto, trocadas num toque.
const ActivityIdeas = ({ pet, linkFor }) => {
  const [start, setStart] = useState(0);
  const list = activitiesFor(pet);
  const ideas = Array.from({ length: Math.min(SHOWN, list.length) }, (_, i) => list[(start + i) % list.length]);

  return (
    <section aria-labelledby="ideias-titulo" className="rounded-3xl border border-border bg-card p-4 shadow-card sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="ideias-titulo" className="font-display text-lg font-extrabold text-foreground">
          {pet ? `Ideias para fazer com ${pet.nome}` : "Ideias para fazer juntos"}
        </h2>
        <button
          type="button"
          onClick={() => setStart((s) => (s + SHOWN) % list.length)}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3 text-sm font-bold text-primary hover:bg-primary-soft"
        >
          <Shuffle className="h-4 w-4" aria-hidden="true" /> Outras ideias
        </button>
      </div>

      <ul className="mt-2 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {ideas.map(({ slug, label, hint, icon: Icon }) => (
          <li key={slug}>
            <Link
              to={linkFor(slug)}
              className="group flex h-full flex-col gap-1.5 rounded-2xl border border-border p-3 transition-all hover:-translate-y-0.5 hover:border-primary hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span className="flex items-center justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-soft text-primary transition-transform group-hover:-rotate-12">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <Plus className="h-4 w-4 text-primary" aria-hidden="true" />
              </span>
              <span className="font-bold leading-tight text-foreground">{label}</span>
              <span className="text-xs leading-snug text-muted-foreground">{hint}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
};

export default ActivityIdeas;
