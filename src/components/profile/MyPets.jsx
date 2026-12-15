import { Link } from "react-router-dom";
import { AlertCircle, CheckCircle2, Info, PawPrint, Pencil, Plus, QrCode, Syringe } from "lucide-react";
import { Button } from "@/components/ui/button";
import { vaccineAlerts } from "@/components/home/memberSummary";
import { hasLineage, lineageStatusLabel } from "@/lib/petBadges";
import { getPetPhoto } from "@/lib/petPlaceholder";
import { textoPrazo } from "@/lib/vacinas";
import LoadErrorAlert from "./LoadErrorAlert";

// Situação das vacinas em uma frase, sempre com ícone e texto (não depende só da cor).
const situacaoDasVacinas = (pet) => {
  const [aviso, ...outros] = vaccineAlerts([pet]);
  if (aviso) {
    const resto = outros.length ? ` (e mais ${outros.length})` : "";
    return aviso.dias < 0
      ? { Icone: AlertCircle, cor: "bg-red-50 text-red-800 dark:bg-red-500/15 dark:text-red-300", texto: `Reforço da ${aviso.vacina}: ${textoPrazo(aviso.dias)}${resto}` }
      : { Icone: AlertCircle, cor: "bg-amber-50 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200", texto: `Reforço da ${aviso.vacina}: ${textoPrazo(aviso.dias)}${resto}` };
  }
  return pet.vaccines?.length
    ? { Icone: CheckCircle2, cor: "bg-primary-soft text-primary", texto: "Nenhum reforço atrasado ou perto de vencer" }
    : { Icone: Info, cor: "bg-muted text-muted-foreground", texto: "Nenhuma vacina registrada" };
};

const AcaoDoPet = ({ to, nome, rotulo, Icone }) => (
  <Link
    to={to}
    aria-label={`${rotulo} de ${nome}`}
    className="flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-xl border border-border bg-background px-2 py-2 text-sm font-bold text-foreground transition-colors hover:border-primary hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex-row sm:gap-2"
  >
    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-soft text-primary">
      <Icone className="h-5 w-5" aria-hidden="true" />
    </span>
    {rotulo}
  </Link>
);

const PetCard = ({ pet }) => {
  const vacinas = situacaoDasVacinas(pet);
  const registro = pet.lineage?.registro?.trim();

  return (
    <li className="rounded-3xl border border-border bg-card p-4 shadow-soft">
      <div className="flex items-start gap-4">
        <img
          src={getPetPhoto(pet.foto_url)}
          alt=""
          loading="lazy"
          className="h-20 w-20 shrink-0 rounded-2xl object-cover sm:h-24 sm:w-24"
        />
        <div className="min-w-0 flex-1">
          <h3 className="break-words font-display text-xl font-bold text-foreground">{pet.nome}</h3>
          <p className="text-base text-muted-foreground">
            {[pet.especie, pet.raca || "Sem raça definida"].filter(Boolean).join(" · ")}
          </p>
          <p className={`mt-2 inline-flex items-start gap-2 rounded-lg px-3 py-1.5 text-sm font-semibold ${vacinas.cor}`}>
            <vacinas.Icone className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {vacinas.texto}
          </p>
        </div>
      </div>

      {hasLineage(pet) && (
        <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <span>
            Pedigree: <strong className="text-foreground">{lineageStatusLabel(pet)}</strong>
          </span>
          {registro && <span className="break-all">Registro: {registro}</span>}
          <Link
            to={`/pedigree?petId=${pet.id}`}
            aria-label={`Ver árvore de ${pet.nome}`}
            className="rounded py-1 font-bold text-primary underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Ver árvore
          </Link>
        </p>
      )}

      <div className="mt-4 grid grid-cols-3 gap-2">
        <AcaoDoPet to={`/saude?petId=${pet.id}`} nome={pet.nome} rotulo="Vacinas" Icone={Syringe} />
        <AcaoDoPet to={`/cartao?id=${pet.id}`} nome={pet.nome} rotulo="Cartão QR" Icone={QrCode} />
        <AcaoDoPet to={`/pets/${pet.id}/editar`} nome={pet.nome} rotulo="Editar" Icone={Pencil} />
      </div>
    </li>
  );
};

// "Meus pets": uma lista só, com tudo de cada pet no mesmo cartão.
const MyPets = ({ pets, error, onRetry }) => (
  <section aria-labelledby="meus-pets">
    <div className="flex min-h-[48px] items-center justify-between gap-3">
      <h2 id="meus-pets" className="font-display text-2xl font-extrabold text-foreground sm:text-3xl">
        Meus <span className="text-primary">pets</span>
      </h2>
      {!error && pets.length > 0 && (
        <Button asChild className="h-12 rounded-full px-5 text-base font-bold">
          <Link to="/pets/novo">
            <Plus className="mr-1.5 h-5 w-5" aria-hidden="true" /> Adicionar pet
          </Link>
        </Button>
      )}
    </div>

    <div className="mt-3">
      {error ? (
        <LoadErrorAlert title="Não foi possível carregar seus pets" onRetry={onRetry} />
      ) : pets.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-primary/40 bg-card px-5 py-10 text-center">
          <PawPrint className="mx-auto h-10 w-10 text-primary" aria-hidden="true" />
          <p className="mt-3 font-display text-lg font-bold text-foreground">Você ainda não cadastrou um pet</p>
          <p className="mx-auto mt-1 max-w-sm text-base text-muted-foreground">
            Cadastre para acompanhar as vacinas e gerar o cartão com QR Code.
          </p>
          <Button asChild className="mt-5 h-12 rounded-full px-6 text-base font-bold">
            <Link to="/pets/novo">
              <Plus className="mr-1.5 h-5 w-5" aria-hidden="true" /> Cadastrar primeiro pet
            </Link>
          </Button>
        </div>
      ) : (
        <ul className="space-y-3">
          {pets.map((pet) => (
            <PetCard key={pet.id} pet={pet} />
          ))}
        </ul>
      )}
    </div>
  </section>
);

export default MyPets;
