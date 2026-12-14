import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Stethoscope,
  Sparkles,
  PawPrint,
  X,
  Calendar as CalendarIcon,
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Clock,
  FileText,
  Bell,
  Check,
  Plus,
  Loader2,
  Trash2,
  Search,
  Award,
  ClipboardList,
  QrCode,
} from "lucide-react";
import { toast } from "sonner";
import PetSelector from "@/components/pets/PetSelector";
import PetPanel from "@/components/pets/PetPanel";
import { getVaxStatus, latestPerVaccine, parseDay, sortByUrgency } from "@/components/pets/vaccineStatus";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { petsService } from "@/services/api";
import { compressImage } from "@/lib/image";
import { readUserJSON, writeUserJSON } from "@/lib/userStorage";
import { getPetPhoto } from "@/lib/petPlaceholder";
import { hasApprovedPedigree, lineageStatusLabel } from "@/lib/petBadges";
import { buildPetWeight } from "@/lib/petCard";

// Com poucos pets todos aparecem de uma vez; a busca só entra depois disso.
const SEARCH_FROM = 9;

// ============================================================
// Vaccine helpers
// ============================================================

const formatDateBR = (iso) =>
  parseDay(iso).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

const STATUS_STYLES = {
  undated: {
    label: "Sem reforço marcado",
    chip: "bg-muted text-muted-foreground border-border",
    icon: CalendarIcon,
    ring: "ring-border",
  },
  overdue: {
    label: "Atrasada",
    chip: "bg-destructive/15 text-destructive border-destructive/30",
    icon: AlertTriangle,
    ring: "ring-destructive/40",
  },
  "due-soon": {
    label: "Próxima",
    chip: "bg-accent-warm/15 text-accent-warm border-accent-warm/30",
    icon: BellRing,
    ring: "ring-accent-warm/40",
  },
  upcoming: {
    label: "A planejar",
    chip: "bg-accent-yellow/20 text-foreground border-accent-yellow/40",
    icon: Clock,
    ring: "ring-accent-yellow/40",
  },
  ok: {
    label: "Em dia",
    chip: "bg-primary/10 text-primary border-primary/20",
    icon: CheckCircle2,
    ring: "ring-primary/30",
  },
};

const PRIORITY_STYLES = {
  Crítica: "bg-destructive text-destructive-foreground",
  Alta: "bg-accent-warm text-accent-warm-foreground",
  Média: "bg-accent-yellow text-foreground",
  Baixa: "bg-primary/10 text-primary",
};

// Default interval (in days) until the next dose, based on vaccine name
const getNextIntervalDays = (vaccineName) => {
  const n = vaccineName.toLowerCase();
  // Booster series for puppies/kittens (V8/V10/V4 doses) → ~21 days
  if (/(\d+ª|1ª|2ª|3ª|4ª)\s*dose/.test(n) || /reforço/.test(n)) return 21;
  // Annual vaccines
  if (n.includes("antirrábica") || n.includes("antirrabica")) return 365;
  if (
    n.includes("v10") ||
    n.includes("v8") ||
    n.includes("v4") ||
    n.includes("v5")
  )
    return 365;
  if (
    n.includes("giárdia") ||
    n.includes("giardia") ||
    n.includes("gripe") ||
    n.includes("tosse")
  )
    return 365;
  if (n.includes("leishmaniose")) return 365;
  // Default: 1 year
  return 365;
};

const formatAge = (birthDateStr) => {
  if (!birthDateStr) return "Idade não informada";
  try {
    const birth = new Date(birthDateStr);
    const now = new Date();
    const diffMonths =
      (now.getFullYear() - birth.getFullYear()) * 12 +
      (now.getMonth() - birth.getMonth());
    if (diffMonths < 1) return "Menos de 1 mês";
    if (diffMonths < 12)
      return `${diffMonths} ${diffMonths === 1 ? "mês" : "meses"}`;
    const years = Math.floor(diffMonths / 12);
    const remainingMonths = diffMonths % 12;
    if (remainingMonths === 0)
      return `${years} ${years === 1 ? "ano" : "anos"}`;
    return `${years}a ${remainingMonths}m`;
  } catch {
    return "Idade não informada";
  }
};

const FAVORITES_KEY = "livepet:favoritos";

const toPet = (p) => {
  const consultas = p.medical_records?.length ?? 0;
  return {
    id: p.id,
    name: p.nome,
    species: p.especie || "Cachorro",
    breed: p.raca || "SRD",
    size: p.porte || "Médio",
    gender: p.sexo || "Não informado",
    age: formatAge(p.data_nascimento),
    weight: buildPetWeight(p).replace("Peso: ", ""),
    consultas: consultas === 0 ? "Nenhuma consulta ainda" : `${consultas} ${consultas === 1 ? "consulta" : "consultas"}`,
    lineageLabel: lineageStatusLabel(p),
    image: getPetPhoto(p.foto_url),
    img: getPetPhoto(p.foto_url),
    pedigree: hasApprovedPedigree(p),
    vaccines: (p.vaccines || []).map((v) => ({
      name: v.nome,
      lastDate: v.data_aplicacao,
      dueDate: v.proxima_dose || v.data_aplicacao,
    })),
  };
};

const Pets = () => {
  const [pets, setPets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [searchParams, setSearchParams] = useSearchParams();
  const [favorites, setFavorites] = useState(
    () => new Set(readUserJSON(FAVORITES_KEY, [])),
  );
  const [vaxDialog, setVaxDialog] = useState(null);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [clinicRequests, setClinicRequests] = useState([]);

  // Estados de Exclusão de Pet
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    let isMounted = true;

    petsService
      .list()
      .then((data) => {
        if (isMounted && Array.isArray(data)) setPets(data.map(toPet));
      })
      .catch((err) => console.error("Erro ao carregar pets:", err))
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    petsService
      .listClinicLinkRequests()
      .then((data) => {
        if (isMounted && Array.isArray(data)) {
          setClinicRequests(data.filter((r) => r.status === "pendente"));
        }
      })
      .catch(() => {});

    return () => {
      isMounted = false;
    };
  }, []);

  const handleRespondClinicRequest = async (requestId, action) => {
    try {
      await petsService.respondClinicLinkRequest(requestId, action);
      setClinicRequests((prev) => prev.filter((r) => r.id !== requestId));
      if (action === "aprovar") {
        toast.success(
          "Vínculo aprovado. A clínica agora pode registrar atendimentos no prontuário do pet.",
        );
      } else {
        toast("Solicitação de vínculo com a clínica recusada.");
      }
    } catch (err) {
      toast.error(err.message || "Erro ao responder solicitação.");
    }
  };

  // Always derive the dialog pet from current state so updates reflect live
  const dialogPet = useMemo(
    () =>
      vaxDialog ? (pets.find((p) => p.id === vaxDialog.petId) ?? null) : null,
    [vaxDialog, pets],
  );

  const handleApplyVaccine = async (petId, vaccineName) => {
    const today = new Date().toISOString().slice(0, 10);
    const interval = getNextIntervalDays(vaccineName);
    const next = new Date();
    next.setDate(next.getDate() + interval);
    const dueDate = next.toISOString().slice(0, 10);

    // Atualiza estado local imediatamente
    setPets((prev) =>
      prev.map((p) => {
        if (p.id !== petId) return p;
        return {
          ...p,
          vaccines: p.vaccines.map((v) => {
            if (v.name !== vaccineName) return v;
            return {
              ...v,
              lastDate: today,
              dueDate,
            };
          }),
        };
      }),
    );

    // Persiste no banco de dados via endpoint FastAPI
    try {
      await petsService.addVaccine(petId, {
        nome: vaccineName,
        data_aplicacao: today,
        proxima_dose: dueDate,
      });
      toast.success(`${vaccineName} registrada com sucesso na carteira do pet!`, {
        description: `Próximo reforço previsto para ${formatDateBR(dueDate)}. Confirme a data com o veterinário.`,
      });
    } catch (err) {
      toast.error(`Erro ao salvar vacina no servidor`, {
        description: err instanceof Error ? err.message : "Tente novamente",
      });
    }
  };

  const handleUpdatePhoto = async (petId, file) => {
    if (!file) return;
    const toastId = toast.loading("Comprimindo e salvando nova foto...");
    try {
      let compressed = await compressImage(file, 600, 600, 0.75);
      if (!compressed) {
        compressed = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = (e) => resolve(e.target?.result);
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(file);
        });
      }
      if (!compressed) {
        toast.dismiss(toastId);
        toast.error("Não foi possível processar a imagem.");
        return;
      }
      await petsService.update(petId, { foto_url: compressed });
      setPets((prev) =>
        prev.map((p) =>
          p.id === petId ? { ...p, image: compressed, img: compressed } : p,
        ),
      );
      toast.dismiss(toastId);
      toast.success("Foto do pet atualizada com sucesso!");
    } catch (err) {
      console.error("Erro ao atualizar foto:", err);
      toast.dismiss(toastId);
      toast.error("Não foi possível atualizar a foto.");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setIsDeleting(true);
      await petsService.delete(deleteTarget.id);
      setPets((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      toast.success(`${deleteTarget.name} foi excluído com sucesso.`);
      setDeleteTarget(null);
    } catch (err) {
      toast.error(err.message || "Erro ao excluir o pet.");
    } finally {
      setIsDeleting(false);
    }
  };

  // Compute global alerts across all pets
  const allAlerts = useMemo(() => {
    const items = [];
    pets.forEach((p) => {
      latestPerVaccine(p.vaccines).forEach((v) => {
        const s = getVaxStatus(v);
        if (s.status === "overdue" || s.status === "due-soon") {
          items.push({ pet: p, vaccine: v, ...s });
        }
      });
    });
    const order = ["Crítica", "Alta", "Média", "Baixa"];
    items.sort(
      (a, b) =>
        order.indexOf(a.priority) - order.indexOf(b.priority) ||
        a.days - b.days,
    );
    return items;
  }, [pets]);

  const overdueCount = allAlerts.filter((a) => a.status === "overdue").length;
  const dueSoonCount = allAlerts.filter((a) => a.status === "due-soon").length;

  // Favoritos primeiro. A busca só existe quando há muitos pets.
  const ordered = useMemo(
    () => [...pets].sort((a, b) => Number(favorites.has(b.id)) - Number(favorites.has(a.id))),
    [pets, favorites],
  );

  const showSearch = pets.length >= SEARCH_FROM;
  const visible = useMemo(() => {
    const q = showSearch ? query.trim().toLowerCase() : "";
    if (!q) return ordered;
    return ordered.filter((p) =>
      [p.name, p.breed, p.species, p.size, p.pedigree ? "pedigree" : ""].some((v) =>
        v?.toLowerCase().includes(q),
      ),
    );
  }, [ordered, query, showSearch]);

  // O pet escolhido fica no endereço: voltar de outra tela mantém a escolha.
  const selected =
    visible.find((p) => String(p.id) === searchParams.get("pet")) ?? visible[0] ?? null;

  const selectPet = (id) => setSearchParams({ pet: String(id) }, { replace: true });

  const toggleFavorite = (id) => {
    // Mantém na tela o pet que acabou de mudar de lugar na fila.
    selectPet(id);
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      writeUserJSON(FAVORITES_KEY, [...next]);
      return next;
    });
  };

  return (
    <div className="min-h-screen bg-background pb-12">
      <div className="container max-w-5xl px-3 pt-3 sm:px-8 sm:pt-4">
        {/* Notificações de Vínculo Clínico Pendente para o Tutor */}
        {clinicRequests.length > 0 && (
          <div className="mx-auto my-6 max-w-4xl space-y-3">
            {clinicRequests.map((req) => (
              <div
                key={req.id}
                className="flex flex-col gap-4 rounded-3xl border border-primary/30 bg-primary-soft/50 p-5 shadow-soft backdrop-blur-sm sm:flex-row sm:items-center sm:justify-between animate-pop-in"
              >
                <div className="flex items-start gap-3.5">
                  <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-sm">
                    <Stethoscope className="h-6 w-6" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-foreground">
                        Solicitação de Vínculo Clínico
                      </p>
                      <Badge className="bg-primary/20 text-primary hover:bg-primary/20 text-[11px]">
                        Pendente
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      A clínica <strong className="text-foreground">{req.clinic_name}</strong> solicitou permissão para vincular e sincronizar o prontuário de <strong className="text-foreground">{req.pet_name}</strong>.
                    </p>
                    {req.mensagem && (
                      <p className="rounded-xl bg-background/80 px-3 py-1.5 text-xs italic text-muted-foreground">
                        "{req.mensagem}"
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="rounded-full text-xs text-muted-foreground hover:text-destructive"
                    onClick={() => handleRespondClinicRequest(req.id, "recusar")}
                  >
                    <X className="mr-1 h-3.5 w-3.5" /> Recusar
                  </Button>
                  <Button
                    size="sm"
                    className="rounded-full gradient-primary text-primary-foreground shadow-soft text-xs"
                    onClick={() => handleRespondClinicRequest(req.id, "aprovar")}
                  >
                    <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> Aprovar Vínculo
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}


        {loading ? (
          <div className="my-20 flex flex-col items-center justify-center gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">Carregando seus pets cadastrados...</p>
          </div>
        ) : (
          <>
            <PetSelector pets={visible} selectedId={selected?.id} onSelect={selectPet}>
              {showSearch && (
                <div className="relative mt-3 max-w-sm">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Buscar por nome ou raça"
                    aria-label="Buscar pet por nome ou raça"
                    className="h-11 rounded-full bg-card pl-9 text-foreground"
                  />
                </div>
              )}
            </PetSelector>

            <div className="relative -mt-8 space-y-3 px-1 sm:-mt-10 sm:px-4">
              {selected && (
                <PetPanel
                  key={selected.id}
                  pet={selected}
                  isFavorite={favorites.has(selected.id)}
                  onToggleFavorite={() => toggleFavorite(selected.id)}
                  onVaccines={() => setVaxDialog({ petId: selected.id, mode: "next" })}
                  onVaccineCard={() => setVaxDialog({ petId: selected.id, mode: "card" })}
                  onUpdatePhoto={handleUpdatePhoto}
                  onDelete={() => setDeleteTarget(selected)}
                />
              )}

              {pets.length > 1 && allAlerts.length > 0 && (
                <button
                  type="button"
                  onClick={() => setAlertsOpen(true)}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-border bg-card px-4 text-sm font-bold text-foreground shadow-soft hover:border-primary"
                >
                  <Bell className="h-4 w-4 text-primary" aria-hidden="true" />
                  Ver avisos de vacina de todos os pets ({allAlerts.length})
                </button>
              )}

              {pets.length === 0 && (
                <div className="rounded-3xl border border-border bg-card p-6 text-center shadow-card sm:p-10">
                  <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-primary-soft">
                    <PawPrint className="h-8 w-8 text-primary" />
                  </div>
                  <p className="font-display text-xl font-bold text-foreground">Nenhum pet cadastrado ainda</p>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Cadastre seu animal para gerar o cartão de identificação, carteira de vacinas e alertas médicos.
                  </p>
                  <Button asChild className="mt-5 h-11 rounded-full gradient-primary px-6 text-primary-foreground shadow-soft">
                    <Link to="/pets/novo">
                      <Plus className="mr-1.5 h-4 w-4" /> Cadastrar Meu Primeiro Pet
                    </Link>
                  </Button>
                  <nav aria-label="Outras áreas" className="mt-4 flex flex-wrap justify-center gap-2">
                    {[
                      ["/pedigree", "Pedigree", Award],
                      ["/tasks", "Tarefas", ClipboardList],
                      ["/cartao", "Cartão digital", QrCode],
                    ].map(([to, label, Icon]) => (
                      <Button key={to} asChild variant="outline" className="h-11 rounded-full">
                        <Link to={to}>
                          <Icon className="mr-1.5 h-4 w-4 text-primary" aria-hidden="true" /> {label}
                        </Link>
                      </Button>
                    ))}
                  </nav>
                </div>
              )}

              {pets.length > 0 && visible.length === 0 && (
                <div className="rounded-3xl border border-border bg-card p-6 text-center shadow-card">
                  <p className="font-display text-lg font-bold text-foreground">Nenhum pet encontrado</p>
                  <Button onClick={() => setQuery("")} variant="outline" className="mt-3 h-11 rounded-full">
                    Limpar busca
                  </Button>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Per-pet vaccine dialog (shared for "next" + "card" modes) */}
      <VaccineDialog
        pet={dialogPet}
        mode={vaxDialog?.mode ?? "next"}
        onClose={() => setVaxDialog(null)}
        onApplyVaccine={handleApplyVaccine}
      />

      {/* Global alerts dialog */}
      <AlertsDialog
        open={alertsOpen}
        onClose={() => setAlertsOpen(false)}
        alerts={allAlerts}
        onOpenPet={(p) => {
          setAlertsOpen(false);
          setVaxDialog({ petId: p.id, mode: "next" });
        }}
      />

      {/* Modal de Confirmação de Exclusão de Pet */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive font-display">
              <Trash2 className="h-5 w-5" /> Excluir {deleteTarget?.name}?
            </DialogTitle>
            <DialogDescription>
              Tem certeza de que deseja remover permanentemente o pet <strong>{deleteTarget?.name}</strong>?
              O histórico de vacinas e prontuários vinculados serão excluídos. Essa operação não pode ser desfeita.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              disabled={isDeleting}
              onClick={() => setDeleteTarget(null)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isDeleting}
              onClick={handleConfirmDelete}
            >
              {isDeleting ? "Excluindo..." : "Excluir pet"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

const VaccineDialog = ({ pet, mode, onClose, onApplyVaccine }) => {
  const open = !!pet;

  const sorted = useMemo(() => {
    if (!pet) return [];
    return sortByUrgency(pet.vaccines);
  }, [pet]);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg overflow-hidden rounded-3xl border-border/60 bg-card p-0">
        {pet && (
          <>
            {/* Header banner */}
            <div className="relative overflow-hidden bg-gradient-to-br from-primary via-primary-glow to-accent-warm p-6 text-primary-foreground">
              <PawPrint className="pointer-events-none absolute -right-4 -top-4 h-32 w-32 text-white/10" />
              <PawPrint className="pointer-events-none absolute -bottom-6 -left-6 h-24 w-24 text-white/10" />
              <div className="relative flex items-center gap-4">
                <img
                  src={pet.img}
                  alt={pet.name}
                  className="h-16 w-16 rounded-2xl border-2 border-white/40 object-cover shadow-lg"
                />

                <div className="min-w-0">
                  <DialogHeader className="space-y-0 text-left">
                    <DialogTitle className="font-display text-2xl font-bold text-primary-foreground">
                      {mode === "card"
                        ? "Cartão de Vacina Virtual"
                        : "Próximas Vacinas"}
                    </DialogTitle>
                    <DialogDescription className="text-sm text-primary-foreground/80">
                      {pet.name} · {pet.species} · {pet.age}
                    </DialogDescription>
                  </DialogHeader>
                </div>
              </div>
            </div>

            {/* Body */}
            <div className="max-h-[60vh] space-y-3 overflow-y-auto p-6">
              {sorted.length === 0 && (
                <p className="text-center text-sm text-muted-foreground">
                  Nenhuma vacina registrada.
                </p>
              )}

              {sorted.map(({ v, status, priority, days }) => {
                const styles = STATUS_STYLES[status];
                const Icon = styles.icon;
                return (
                  <div
                    key={v.name}
                    className={`relative rounded-2xl border-2 bg-background p-4 ring-1 transition-all hover:-translate-y-0.5 hover:shadow-soft ${styles.ring}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <span
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${styles.chip}`}
                        >
                          <Icon className="h-5 w-5" />
                        </span>
                        <div className="min-w-0">
                          <p className="font-display text-base font-bold text-foreground">
                            {v.name}
                          </p>
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                            <CalendarIcon className="h-3 w-3" />
                            {status === "undated"
                              ? "Sem data de reforço marcada"
                              : status === "overdue"
                              ? `Venceu em ${formatDateBR(v.dueDate)} (${Math.abs(days)}d atrás)`
                              : `Vence em ${formatDateBR(v.dueDate)} (em ${days}d)`}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide shadow-soft ${PRIORITY_STYLES[priority]}`}
                      >
                        {priority}
                      </span>
                    </div>

                    {mode === "card" && (
                      <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-border/50 bg-secondary/40 p-3 text-[11px]">
                        {v.lastDate && (
                          <div>
                            <p className="font-semibold text-muted-foreground">
                              Última dose
                            </p>
                            <p className="font-bold text-foreground">
                              {formatDateBR(v.lastDate)}
                            </p>
                          </div>
                        )}
                        {v.lot && (
                          <div>
                            <p className="font-semibold text-muted-foreground">
                              Lote
                            </p>
                            <p className="font-bold text-foreground">{v.lot}</p>
                          </div>
                        )}
                        {v.vet && (
                          <div className="col-span-2">
                            <p className="font-semibold text-muted-foreground">
                              Veterinário
                            </p>
                            <p className="font-bold text-foreground">{v.vet}</p>
                          </div>
                        )}
                      </div>
                    )}

                    {mode === "next" && status !== "ok" && status !== "undated" && (
                      <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-dashed border-border/70 bg-secondary/30 px-3 py-2">
                        <p className="text-[11px] text-muted-foreground">
                          {v.lastDate
                            ? `Última: ${formatDateBR(v.lastDate)}`
                            : "Sem registro anterior"}
                        </p>
                        <Button
                          size="sm"
                          className="h-8 rounded-full bg-primary px-3 text-xs font-semibold text-primary-foreground shadow-soft transition-all hover:scale-105 hover:bg-primary/90"
                          onClick={() => onApplyVaccine(pet.id, v.name)}
                        >
                          <Check className="mr-1 h-3.5 w-3.5" strokeWidth={3} />
                          Marcar como aplicada
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between gap-3 border-t border-border/60 bg-secondary/40 px-6 py-4">
              <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <FileText className="h-3.5 w-3.5" />
                {mode === "card"
                  ? "Informações registradas neste pet"
                  : "Calculado pelas datas registradas"}
              </p>
              <Button size="sm" className="rounded-full" onClick={onClose}>
                Fechar
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};

const AlertsDialog = ({ open, onClose, alerts, onOpenPet }) => {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl overflow-hidden rounded-3xl border-border/60 bg-card p-0">
        <div className="relative overflow-hidden bg-gradient-to-br from-destructive via-accent-warm to-accent-yellow p-6 text-primary-foreground">
          <Bell className="pointer-events-none absolute -right-4 -top-4 h-32 w-32 text-white/15 animate-wiggle-slow" />
          <DialogHeader className="space-y-0 text-left">
            <DialogTitle className="font-display text-2xl font-bold text-primary-foreground">
              Central de Alertas de Vacinação
            </DialogTitle>
            <DialogDescription className="text-sm text-primary-foreground/85">
              {alerts.length} alerta{alerts.length === 1 ? "" : "s"} ordenado
              {alerts.length === 1 ? "" : "s"} por prioridade
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="max-h-[65vh] space-y-3 overflow-y-auto p-6">
          {alerts.length === 0 && (
            <div className="rounded-2xl border border-dashed border-border bg-secondary/40 p-8 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-primary" />
              <p className="mt-2 font-display text-lg font-bold text-foreground">
                Tudo em dia!
              </p>
              <p className="text-sm text-muted-foreground">
                Nenhum alerta de vacinação no momento.
              </p>
            </div>
          )}

          {alerts.map(({ pet, vaccine, status, priority, days }, i) => {
            const styles = STATUS_STYLES[status];
            const Icon = styles.icon;
            return (
              <button
                key={`${pet.id}-${vaccine.name}`}
                type="button"
                onClick={() => onOpenPet(pet)}
                style={{ animationDelay: `${i * 50}ms` }}
                className={`group flex w-full items-start gap-3 rounded-2xl border-2 bg-background p-3 text-left ring-1 transition-all hover:-translate-y-0.5 hover:shadow-soft animate-pop-in ${styles.ring}`}
              >
                <img
                  src={pet.img}
                  alt={pet.name}
                  className="h-14 w-14 shrink-0 rounded-xl object-cover shadow-soft"
                />

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-base font-bold text-foreground">
                      {pet.name}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide shadow-soft ${PRIORITY_STYLES[priority]}`}
                    >
                      {priority}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${styles.chip}`}
                    >
                      <Icon className="h-3 w-3" />
                      {styles.label}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-foreground">
                    {vaccine.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {status === "overdue"
                      ? `Atrasada há ${Math.abs(days)} dia${Math.abs(days) === 1 ? "" : "s"}`
                      : `Vence em ${days} dia${days === 1 ? "" : "s"}`}
                    {" · "}
                    {formatDateBR(vaccine.dueDate)}
                  </p>
                </div>
                <span className="self-center text-xs font-bold text-muted-foreground transition-transform group-hover:translate-x-1">
                  →
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-border/60 bg-secondary/40 px-6 py-4">
          <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            Prioridades: Crítica &gt; Alta &gt; Média &gt; Baixa
          </p>
          <Button size="sm" className="rounded-full" onClick={onClose}>
            Fechar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default Pets;
