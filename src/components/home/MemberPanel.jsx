import { Link } from "react-router-dom";
import { AlertCircle, CheckCircle2, ChevronRight, Phone, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getPetPhoto } from "@/lib/petPlaceholder";
import { textoPrazo } from "@/lib/vacinas";
import { memberTotals, vaccineAlerts } from "./memberSummary";

const STEPS = [
  { to: "/pets/novo", title: "Cadastre seu pet", text: "Nome, raça, nascimento e foto." },
  { to: "/saude", title: "Veja as vacinas", text: "Acompanhe os lembretes de reforço." },
  { to: "/cartao", title: "Faça o Cartão Animal", text: "QR Code para o caso de ele se perder." },
];

const rowClass =
  "group flex min-h-[64px] items-center gap-3 rounded-2xl border border-border bg-card px-3 py-2.5 transition-smooth hover:border-primary/50 hover:bg-primary-soft/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2";

const Arrow = () => (
  <ChevronRight
    aria-hidden="true"
    className="h-4 w-4 shrink-0 text-muted-foreground transition-smooth group-hover:translate-x-0.5 group-hover:text-primary"
  />
);

const FirstSteps = () => (
  <>
    <h3 className="mt-6 font-display text-lg font-bold text-foreground">Por onde começar</h3>
    <ol className="mt-2 grid gap-2 sm:gap-3 lg:grid-cols-3">
      {STEPS.map((step, index) => (
        <li key={step.to}>
          <Link to={step.to} className={`${rowClass} h-full`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary font-display text-lg font-bold text-primary-foreground">
              {index + 1}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-bold leading-tight text-foreground">{step.title}</span>
              <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">{step.text}</span>
            </span>
            <Arrow />
          </Link>
        </li>
      ))}
    </ol>
  </>
);

const PetList = ({ pets }) => (
  <ul className="mt-4 flex flex-wrap gap-2">
    {pets.map((pet) => (
      <li key={pet.id}>
        <Link
          to="/pets"
          className="inline-flex min-h-[48px] items-center gap-2 rounded-full border border-border bg-card py-1 pl-1 pr-4 text-sm font-bold text-foreground transition-smooth hover:border-primary/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <img src={getPetPhoto(pet.foto_url)} alt="" className="h-10 w-10 rounded-full object-cover" />
          {pet.nome}
        </Link>
      </li>
    ))}
    <li>
      <Link
        to="/pets/novo"
        className="inline-flex min-h-[48px] items-center gap-1.5 rounded-full border border-dashed border-primary/50 px-4 text-sm font-bold text-primary transition-smooth hover:bg-primary-soft/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <Plus aria-hidden="true" className="h-4 w-4" />
        Adicionar pet
      </Link>
    </li>
  </ul>
);

const Vaccines = ({ pets }) => {
  const alerts = vaccineAlerts(pets);
  const semVacina = pets.every((pet) => !pet.vaccines?.length);

  return (
    <>
      <h3 className="mt-6 font-display text-lg font-bold text-foreground">Vacinas para ficar de olho</h3>
      {alerts.length > 0 ? (
        <ul className="mt-2 grid gap-2 sm:grid-cols-2 sm:gap-3">
          {alerts.map((alert) => (
            <li key={`${alert.petId}-${alert.vacina}`}>
              <Link to={`/saude?petId=${alert.petId}`} className={rowClass}>
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    alert.dias < 0 ? "bg-red-500/10 text-red-700 dark:text-red-300" : "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                  }`}
                >
                  <AlertCircle aria-hidden="true" className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-bold leading-tight text-foreground">
                    {alert.petNome}: {alert.vacina}
                  </span>
                  <span
                    className={`mt-0.5 block text-[13px] font-semibold ${
                      alert.dias < 0 ? "text-red-700 dark:text-red-300" : "text-amber-800 dark:text-amber-300"
                    }`}
                  >
                    {alert.dias > 1
                      ? `Faltam ${alert.dias} dias para o reforço`
                      : `Reforço ${textoPrazo(alert.dias)}`}
                  </span>
                </span>
                <Arrow />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Link to="/saude" className={`${rowClass} mt-2`}>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
            <CheckCircle2 aria-hidden="true" className="h-5 w-5" />
          </span>
          <span className="flex-1 text-[15px] font-semibold text-foreground">
            {semVacina
              ? "Nenhuma vacina registrada ainda."
              : "Nenhum reforço atrasado ou perto de vencer."}
          </span>
          <Arrow />
        </Link>
      )}
    </>
  );
};

/** Resumo do tutor. `pets` nulo significa carregando; número só aparece com dado real. */
const MemberPanel = ({ user, pets, error, onRetry }) => {
  const totals = pets && memberTotals(pets);
  const cards = [
    { label: "Pets", value: totals?.pets },
    { label: "Vacinas registradas", value: totals?.vacinas },
    { label: "Com linhagem", value: totals?.linhagens },
  ];

  return (
    <section aria-labelledby="resumo-titulo" className="container px-4 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto max-w-5xl">
        <h2 id="resumo-titulo" className="font-display text-2xl font-bold text-foreground sm:text-3xl">
          Seus pets
        </h2>

        {error ? (
          <div role="alert" className="mt-4 flex flex-col items-start gap-3 rounded-2xl border border-border bg-card p-4">
            <p className="text-sm text-foreground">Não conseguimos carregar seus pets agora.</p>
            <Button type="button" variant="outline" className="rounded-full" onClick={onRetry}>
              Tentar de novo
            </Button>
          </div>
        ) : (
          <>
            <dl className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
              {cards.map((card) => (
                <div key={card.label} className="flex flex-col rounded-2xl border border-border bg-card px-3 py-3 text-center">
                  <dt className="order-last text-xs font-semibold text-muted-foreground sm:text-sm">{card.label}</dt>
                  <dd className="font-display text-3xl font-bold leading-tight text-primary">
                    {pets ? card.value : <Skeleton role="status" aria-label="Carregando" className="mx-auto h-9 w-10" />}
                  </dd>
                </div>
              ))}
            </dl>

            {pets && (pets.length === 0 ? (
              <FirstSteps />
            ) : (
              <>
                <PetList pets={pets} />
                <Vaccines pets={pets} />
              </>
            ))}
          </>
        )}

        {!String(user.telefone ?? "").trim() && (
          <Link to="/perfil/editar" className={`${rowClass} mt-3`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <Phone aria-hidden="true" className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-bold leading-tight text-foreground">Coloque seu telefone</span>
              <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">
                É o contato que aparece para quem ler o QR Code do seu pet.
              </span>
            </span>
            <Arrow />
          </Link>
        )}
      </div>
    </section>
  );
};

export default MemberPanel;
