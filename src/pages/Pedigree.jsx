import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, Award, Copy, GitBranch, Loader2, PawPrint, PencilLine, Plus } from "lucide-react";
import { toast } from "sonner";
import fotoTutora from "@/assets/pedigree-tutora-cao.webp";
import FormPopup from "@/components/form/FormPopup";
import PetSelector from "@/components/pets/PetSelector";
import FamilyTree from "@/components/pedigree/FamilyTree";
import LineageForm from "@/components/pedigree/LineageForm";
import LinkRequests from "@/components/pedigree/LinkRequests";
import Certificate from "@/components/pedigree/Certificate";
import { petCode } from "@/components/pedigree/lineageData";
import { Button } from "@/components/ui/button";
import { getPetPhoto } from "@/lib/petPlaceholder";
import { lineageService, petsService } from "@/services/api";

// Formato que a faixa de pets espera (o mesmo da tela Meus pets).
const toSelector = (p) => ({
  id: p.id,
  name: p.nome,
  img: getPetPhoto(p.foto_url),
  vaccines: (p.vaccines || []).map((v) => ({ name: v.nome, lastDate: v.data_aplicacao, dueDate: v.proxima_dose || v.data_aplicacao })),
});

const TABS = [
  ["certificado", "Certificado", Award],
  ["arvore", "Árvore", GitBranch],
  ["familia", "Família", PencilLine],
];

const list = (value) => (Array.isArray(value) ? value : []);

// Pedigree do tutor logado: pedir ou guardar o documento oficial, ver e cadastrar a família.
const Pedigree = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [pets, setPets] = useState(null);
  const [failed, setFailed] = useState(false);
  const [requests, setRequests] = useState({ received: [], sent: [] });
  const [tab, setTab] = useState("certificado");
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);

  const loadPets = useCallback(async () => {
    setFailed(false);
    try {
      setPets(list(await petsService.list()));
      setVersion((v) => v + 1);
    } catch (err) {
      console.error("Erro ao carregar o pedigree:", err);
      setFailed(true);
    }
  }, []);

  const loadRequests = useCallback(async () => {
    try {
      const [received, sent] = await Promise.all([
        lineageService.getReceivedRequests(),
        lineageService.getSentRequests(),
      ]);
      setRequests({ received: list(received), sent: list(sent) });
    } catch (err) {
      console.warn("Não foi possível carregar os pedidos de vínculo:", err);
    }
  }, []);

  useEffect(() => {
    loadPets();
    loadRequests();
  }, [loadPets, loadRequests]);

  const wanted = searchParams.get("petId") || searchParams.get("id");
  const pet = pets?.find((p) => String(p.id) === wanted) ?? pets?.[0] ?? null;

  const answer = async (requestId, approve) => {
    setBusy(true);
    try {
      await (approve ? lineageService.approveRequest(requestId) : lineageService.rejectRequest(requestId));
      toast.success(approve ? "Vínculo aprovado." : "Pedido encerrado.");
      await Promise.all([loadRequests(), loadPets()]);
    } catch (err) {
      toast.error(err.message || "Não foi possível responder ao pedido.");
    } finally {
      setBusy(false);
    }
  };

  if (failed) {
    return (
      <div className="container max-w-md py-20 text-center">
        <p className="font-display text-xl font-bold">Não deu para abrir o pedigree</p>
        <p className="mt-2 text-sm text-muted-foreground">Confira a internet e tente de novo.</p>
        <Button type="button" className="mt-5 h-11 rounded-full px-6" onClick={loadPets}>
          Tentar de novo
        </Button>
      </div>
    );
  }

  if (!pets) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Carregando o pedigree...</p>
      </div>
    );
  }

  if (!pet) {
    return (
      <div className="container max-w-md py-12 text-center">
        <img src={fotoTutora} alt="Pessoa abraçando o seu cachorro em um banco de praça" className="mb-4 aspect-[4/3] w-full rounded-3xl object-cover" />
        <p className="font-display text-xl font-bold">Cadastre um pet para começar a árvore</p>
        <Button asChild className="mt-5 h-11 rounded-full gradient-primary px-6 text-primary-foreground">
          <Link to="/pets/novo">
            <Plus className="mr-1.5 h-4 w-4" /> Cadastrar meu pet
          </Link>
        </Button>
      </div>
    );
  }

  const lineage = pet.lineage || null;
  const code = petCode(pet);
  const toAnswer = requests.received.filter((r) => r.status === "pendente").length;

  // Com pedido para responder, o quadro aparece em qualquer aba, no topo.
  const linkRequests = (toAnswer > 0 || tab !== "certificado") && (
    <LinkRequests
      received={requests.received}
      sent={requests.sent}
      busy={busy}
      onApprove={(id) => answer(id, true)}
      onReject={(id) => answer(id, false)}
    />
  );

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success("Código copiado.");
    } catch {
      toast.error("Não deu para copiar. Anote o código.");
    }
  };

  return (
    <div className="min-h-screen bg-background pb-12">
      <div className="container max-w-5xl px-3 pt-3 sm:px-8 sm:pt-4">
        <PetSelector
          pets={pets.map(toSelector)}
          selectedId={pet.id}
          onSelect={(id) => setSearchParams({ petId: String(id) }, { replace: true })}
          title="Pedigree"
          subtitle="Certificado e família."
          canAdd={false}
          eyebrow={
            <Link to={`/pets?pet=${pet.id}`} className="-ml-1 inline-flex min-h-[44px] items-center gap-1.5 px-1 text-sm font-bold underline-offset-4 hover:underline">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Meus pets
            </Link>
          }
        />

        <div className="relative -mt-8 grid gap-3 px-1 sm:-mt-10 sm:px-4 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
          <div className="min-w-0 space-y-3">
            {toAnswer > 0 && linkRequests}
            <section className="rounded-3xl border border-border bg-card p-3 shadow-card sm:p-5">
              <div role="tablist" aria-label="Pedigree" className="mb-4 grid grid-cols-3 gap-1 rounded-full bg-muted p-1">
                {TABS.map(([value, label, Icon]) => (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    id={`aba-${value}`}
                    aria-selected={tab === value}
                    aria-controls="painel-pedigree"
                    onClick={() => setTab(value)}
                    className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-full text-sm font-bold ${tab === value ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground"}`}
                  >
                    <Icon className="hidden h-4 w-4 shrink-0 min-[380px]:block" aria-hidden="true" /> {label}
                    {value === "arvore" && toAnswer > 0 && (
                      <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-400 px-1 text-xs text-black">
                        {toAnswer}
                        <span className="sr-only"> pedidos para responder</span>
                      </span>
                    )}
                  </button>
                ))}
              </div>

              <div role="tabpanel" id="painel-pedigree" aria-labelledby={`aba-${tab}`}>
                {tab !== "certificado" && (
                  <FamilyTree
                    pet={pet}
                    photo={getPetPhoto(pet.foto_url)}
                    lineage={lineage}
                    sent={requests.sent}
                    onAdd={() => setTab("familia")}
                  />
                )}
                {tab === "familia" && (
                  <FormPopup
                    onClose={() => setTab("arvore")}
                    title={`Pais ${pet.sexo === "Fêmea" ? "da" : "do"} ${pet.nome}`}
                    subtitle="Preencha só o que souber."
                  >
                    <LineageForm
                      key={`${pet.id}-${version}`}
                      pet={pet}
                      lineage={lineage}
                      onSaved={async () => {
                        await loadPets();
                        setTab("arvore");
                      }}
                      onRequested={loadRequests}
                    />
                  </FormPopup>
                )}
                {/* Fica montado para o pedido não recomeçar ao trocar de aba. */}
                <div hidden={tab !== "certificado"}>
                  <Certificate key={`${pet.id}-${version}`} pet={pet} lineage={lineage} onSaved={loadPets} />
                </div>
              </div>
            </section>
            {toAnswer === 0 && linkRequests}
          </div>

          <aside className="space-y-3 lg:sticky lg:top-24">
            {code && (
              <section aria-labelledby="codigo-titulo" className="rounded-3xl border border-border bg-card p-4 shadow-card">
                <h2 id="codigo-titulo" className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                  Código LivePet de {pet.nome}
                </h2>
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                  <p className="whitespace-nowrap font-display text-xl font-extrabold text-primary">{code}</p>
                  <Button type="button" variant="outline" className="h-11 shrink-0 rounded-full" onClick={copy}>
                    <Copy className="mr-1.5 h-4 w-4" aria-hidden="true" /> Copiar
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">Quem tiver este código pode pedir para ligar o pet à árvore.</p>
              </section>
            )}
            <figure className="overflow-hidden rounded-3xl border border-border bg-card shadow-card">
              <img src={fotoTutora} alt="Pessoa abraçando o seu cachorro em um banco de praça" className="aspect-[16/9] w-full object-cover object-[50%_30%] lg:aspect-[4/3]" />
              <figcaption className="flex items-start gap-2 p-3 text-xs text-muted-foreground">
                <PawPrint className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <span>
                  A árvore do LivePet é informada pelos tutores. <strong>Não é pedigree oficial</strong> e não conferimos
                  documentos.
                </span>
              </figcaption>
            </figure>
          </aside>
        </div>
      </div>
    </div>
  );
};

export default Pedigree;
