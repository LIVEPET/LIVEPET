import { useEffect, useMemo, useState } from "react";
import { MapPin, PawPrint, Search, Sparkles } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { petsService } from "@/services/api";
import { getPetPhoto } from "@/lib/petPlaceholder";

const ALL = "Todas";

const MatchPet = () => {
  const [pets, setPets] = useState([]);
  const [status, setStatus] = useState("loading");
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [species, setSpecies] = useState(ALL);

  useEffect(() => {
    let isMounted = true;
    setStatus("loading");
    petsService
      .listExplore()
      .then((data) => {
        if (!isMounted) return;
        setPets(Array.isArray(data) ? data : []);
        setStatus("ready");
      })
      .catch(() => isMounted && setStatus("error"));
    return () => {
      isMounted = false;
    };
  }, [attempt]);

  const speciesOptions = useMemo(
    () => [ALL, ...new Set(pets.map((p) => p.especie).filter(Boolean))],
    [pets]
  );

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return pets.filter(
      (p) =>
        (species === ALL || p.especie === species) &&
        (!term ||
          [p.nome, p.raca, p.tutor_cidade].some((v) => v?.toLowerCase().includes(term)))
    );
  }, [pets, query, species]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-secondary via-background to-primary-soft">
      <main className="container space-y-6 py-8 md:py-12">
        <header className="space-y-2">
          <span className="inline-flex items-center gap-2 rounded-full bg-primary-soft px-3 py-1.5 text-sm font-semibold text-primary">
            <Sparkles className="h-4 w-4" /> MatchPet
          </span>
          <h1 className="font-display text-3xl font-bold text-foreground sm:text-4xl">
            Pets da comunidade
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Conheça os pets de outros tutores. Curtidas e mensagens entre tutores ainda não estão
            disponíveis.
          </p>
        </header>

        <Card className="flex flex-col gap-3 rounded-3xl p-4 shadow-soft">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por nome, raça ou cidade…"
              aria-label="Buscar pets"
              className="h-11 rounded-full pl-9"
            />
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por espécie">
            {speciesOptions.map((option) => (
              <Button
                key={option}
                size="sm"
                variant={species === option ? "default" : "outline"}
                aria-pressed={species === option}
                onClick={() => setSpecies(option)}
                className="rounded-full text-xs"
              >
                {option}
              </Button>
            ))}
          </div>
        </Card>

        {status === "loading" && (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="aspect-[3/4] rounded-3xl" />
            ))}
          </div>
        )}

        {status === "error" && (
          <Card className="rounded-3xl p-10 text-center">
            <p className="text-sm text-muted-foreground">Não foi possível carregar os pets agora.</p>
            <Button onClick={() => setAttempt((n) => n + 1)} className="mt-4 rounded-full">
              Tentar de novo
            </Button>
          </Card>
        )}

        {status === "ready" && visible.length === 0 && (
          <Card className="rounded-3xl border-dashed p-10 text-center">
            <PawPrint className="mx-auto mb-3 h-8 w-8 text-primary" />
            <p className="text-sm text-muted-foreground">
              {pets.length === 0
                ? "Ainda não há pets de outros tutores para mostrar."
                : "Nenhum pet encontrado com esses filtros."}
            </p>
          </Card>
        )}

        {status === "ready" && visible.length > 0 && (
          <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {visible.map((pet) => (
              <li key={pet.id}>
                <Card className="h-full overflow-hidden rounded-3xl">
                  <img
                    src={getPetPhoto(pet.foto_url)}
                    alt={pet.nome}
                    loading="lazy"
                    className="aspect-square w-full bg-muted object-cover"
                  />
                  <div className="space-y-1 p-4">
                    <h2 className="truncate text-base font-bold text-foreground">{pet.nome}</h2>
                    <p className="truncate text-xs text-muted-foreground">
                      {[pet.especie, pet.raca].filter(Boolean).join(" • ")}
                    </p>
                    {pet.tutor_cidade && (
                      <p className="flex items-center gap-1 text-xs text-muted-foreground">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" />
                        <span className="truncate">{pet.tutor_cidade}</span>
                      </p>
                    )}
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
};

export default MatchPet;
