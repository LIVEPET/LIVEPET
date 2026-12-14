import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { ArrowLeft, Loader2, PawPrint, Plus } from "lucide-react";
import { toast } from "sonner";
import PetSelector from "@/components/pets/PetSelector";
import ClinicAccess from "@/components/saude/ClinicAccess";
import HealthStatus from "@/components/saude/HealthStatus";
import HistoryTimeline from "@/components/saude/HistoryTimeline";
import { buildHistory } from "@/components/saude/healthData";
import { Button } from "@/components/ui/button";
import { getPetPhoto } from "@/lib/petPlaceholder";
import { petsService } from "@/services/api";

// O gerador de PDF é pesado: só é baixado quando a pessoa pede o arquivo.
const downloadPdf = async (pet, entries) => {
  try {
    const { downloadHistoryPdf } = await import("@/components/saude/historyPdf");
    downloadHistoryPdf(pet, entries);
  } catch {
    toast.error("Não foi possível gerar o PDF. Tente de novo.");
  }
};

// Formato que a faixa de pets espera (o mesmo da tela Meus pets).
const toSelector = (p) => ({
  id: p.id,
  name: p.nome,
  img: getPetPhoto(p.foto_url),
  vaccines: (p.vaccines || []).map((v) => ({
    name: v.nome,
    lastDate: v.data_aplicacao,
    dueDate: v.proxima_dose || v.data_aplicacao,
  })),
});

// Saúde e histórico numa tela só.
const PetHealth = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { hash } = useLocation();
  const [pets, setPets] = useState(null);
  const [failed, setFailed] = useState(false);
  const [requests, setRequests] = useState(null);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const data = await petsService.list();
      setPets(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Erro ao carregar a saúde dos pets:", err);
      setFailed(true);
    }
  }, []);

  const loadRequests = useCallback(async () => {
    try {
      const data = await petsService.listClinicLinkRequests();
      setRequests(Array.isArray(data) ? data : null);
    } catch {
      setRequests(null);
    }
  }, []);

  useEffect(() => {
    load();
    loadRequests();
  }, [load, loadRequests]);

  const wanted = searchParams.get("petId") || searchParams.get("id");
  const pet = pets?.find((p) => String(p.id) === wanted) ?? pets?.[0] ?? null;

  // Quem chega pelo "Histórico" cai direto na linha do tempo.
  useEffect(() => {
    if (pet && hash === "#historico") document.getElementById("historico")?.scrollIntoView();
  }, [Boolean(pet), hash]); // eslint-disable-line react-hooks/exhaustive-deps

  const respond = async (requestId, action) => {
    try {
      await petsService.respondClinicLinkRequest(requestId, action);
      toast.success(action === "aprovar" ? "Clínica autorizada." : "Pedido recusado.");
      await loadRequests();
    } catch (err) {
      toast.error(err.message || "Não foi possível responder ao pedido.");
    }
  };

  if (failed) {
    return (
      <div className="container max-w-md py-20 text-center">
        <p className="font-display text-xl font-bold">Não deu para abrir a saúde dos seus pets</p>
        <p className="mt-2 text-sm text-muted-foreground">Confira a internet e tente de novo.</p>
        <Button type="button" className="mt-5 h-11 rounded-full px-6" onClick={load}>
          Tentar de novo
        </Button>
      </div>
    );
  }

  if (!pets) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Carregando a saúde dos seus pets...</p>
      </div>
    );
  }

  if (!pet) {
    return (
      <div className="container max-w-md py-20 text-center">
        <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-primary-soft">
          <PawPrint className="h-8 w-8 text-primary" />
        </div>
        <p className="font-display text-xl font-bold">Nenhum pet cadastrado ainda</p>
        <Button asChild className="mt-5 h-11 rounded-full gradient-primary px-6 text-primary-foreground">
          <Link to="/pets/novo">
            <Plus className="mr-1.5 h-4 w-4" /> Cadastrar meu pet
          </Link>
        </Button>
      </div>
    );
  }

  const entries = buildHistory(pet);
  // Só o que foi informado no cadastro.
  const details = [pet.especie, pet.raca, pet.sexo].filter(Boolean).join(" · ");

  return (
    <div className="min-h-screen bg-background pb-12">
      <div className="container max-w-5xl px-3 pt-3 sm:px-8 sm:pt-4">
        <PetSelector
          pets={pets.map(toSelector)}
          selectedId={pet.id}
          onSelect={(id) => setSearchParams({ petId: String(id) }, { replace: true })}
          title="Saúde"
          subtitle="Situação e histórico de cada pet."
          canAdd={false}
          eyebrow={
            <Link to={`/pets?pet=${pet.id}`} className="-ml-1 inline-flex min-h-[44px] items-center gap-1.5 px-1 text-sm font-bold underline-offset-4 hover:underline">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Meus pets
            </Link>
          }
        />

        <div className="relative -mt-8 space-y-3 px-1 sm:-mt-10 sm:px-4">
          <section aria-labelledby="situacao-titulo" className="rounded-3xl border border-border bg-card p-4 shadow-card sm:p-5">
            <h2 id="situacao-titulo" className="break-words font-display text-2xl font-extrabold text-foreground">
              Como {pet.nome} está
            </h2>
            {details && <p className="text-sm text-muted-foreground">{details}</p>}
            <HealthStatus pet={pet} />
          </section>

          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
            <HistoryTimeline
              key={pet.id}
              petName={pet.nome}
              entries={entries}
              onDownload={() => downloadPdf(pet, entries)}
            />
            <ClinicAccess pet={pet} requests={requests} onRespond={respond} />
          </div>
        </div>
      </div>
    </div>
  );
};

export default PetHealth;
