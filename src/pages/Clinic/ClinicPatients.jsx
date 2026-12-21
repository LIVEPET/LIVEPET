import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Edit3,
  FileBadge,
  FileText,
  Link2,
  LoaderCircle,
  MoreHorizontal,
  PawPrint,
  Phone,
  Search,
  ShieldCheck,
  Syringe,
} from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import EmptyState from "@/components/EmptyState";
import { useClinic } from "@/contexts/ClinicContext";
import ClinicDataStatus from "./ClinicDataStatus";
import { clinicService } from "@/services/api";
import { ECC_OPTIONS, buildVitals, normalizeEcc } from "@/lib/clinicVitals";
import { PatientExamsSection } from "./ClinicExams";
import { ClinicalDocumentsDialog } from "./ClinicDocuments";
import { PatientVaccinationSection } from "./PatientVaccination";
import { buildPatientVaccinationHistory, VACCINE_STATUS } from "@/lib/vaccineSchedule";
import {
  AlertsBanner,
  BodyConditionScale,
  VitalsCards,
  WeightChart,
  WeightTable,
} from "./PatientVitals";
import { dateBR, phoneBR } from "@/lib/clinicFormat";
import { ARQUIVAR, erroDoPedidoDeVinculo, lerCodigoDoPet } from "@/lib/clinicProtecoes";
import { ArchivedButton, ArchivedSheet } from "./ClinicArchived";

const vaccineLabel = (upToDate) => {
  if (upToDate === true) return "Vacinas em dia";
  if (upToDate === false) return "Vacina pendente";
  return "Sem registro de vacinas";
};

const PatientPhoto = ({ patient, className, iconClassName }) =>
  patient.photo ? (
    <img src={patient.photo} alt={`Foto de ${patient.name}`} loading="lazy" className={className} />
  ) : (
    <div className={`grid place-items-center bg-primary-soft text-primary ${className}`}>
      <PawPrint className={iconClassName} />
    </div>
  );

const ClinicPatients = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    patients,
    appointments,
    profile,
    updatePatient,
    archivePatient,
    restoreAppointments,
    linkPatientWithLivePet,
    refreshData,
    updateAppointmentExam,
    addPatientVaccine,
  } = useClinic();
  const [documentPatientId, setDocumentPatientId] = useState(null);
  const [query, setQuery] = useState("");
  const [species, setSpecies] = useState("Todos");
  const [breed, setBreed] = useState("Todas");
  const [selectedId, setSelectedId] = useState(
    () => location.state?.selectedPatientId ?? null,
  );

  // Reabre ou abre diretamente o painel do paciente ao navegar do Dashboard ou da edição
  useEffect(() => {
    if (location.state?.selectedPatientId != null) {
      setSelectedId(location.state.selectedPatientId);
    }
  }, [location.state]);

  // Deriva o paciente selecionado diretamente da lista reativa do contexto (sem stale state)
  const selected = useMemo(
    () =>
      selectedId != null
        ? patients.find((p) => String(p.id) === String(selectedId)) || null
        : null,
    [patients, selectedId],
  );

  const documentPatient = useMemo(
    () =>
      documentPatientId != null
        ? patients.find((p) => String(p.id) === String(documentPatientId)) || null
        : null,
    [patients, documentPatientId],
  );

  const vitals = useMemo(
    () => (selected ? buildVitals(selected, appointments) : null),
    [selected, appointments],
  );
  const selectedVaccineHistory = useMemo(
    () => (selected ? buildPatientVaccinationHistory(selected, appointments) : null),
    [selected, appointments],
  );

  // Espécies sincronizadas do banco de dados
  const [dbSpecies, setDbSpecies] = useState(["Cão", "Gato", "Ave", "Roedor", "Réptil", "Outro"]);

  // Arquivar paciente: o pedido de confirmação, o envio ao servidor e a lista de arquivados
  const [patientToArchive, setPatientToArchive] = useState(null);
  const [archiveAsk, setArchiveAsk] = useState(false);
  const [archivingPatient, setArchivingPatient] = useState(false);
  const [archivedOpen, setArchivedOpen] = useState(false);

  // Estados do Vínculo com Pet Oficial do Tutor
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkPetId, setLinkPetId] = useState("");
  const [linkMessage, setLinkMessage] = useState("");
  const [isLinking, setIsLinking] = useState(false);
  const [linkError, setLinkError] = useState("");

  // Busca espécies do banco de dados na inicialização
  useEffect(() => {
    let isMounted = true;
    clinicService
      .getSpecies()
      .then((data) => {
        if (isMounted && Array.isArray(data) && data.length > 0) {
          setDbSpecies(data);
        }
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, []);

  // Espécies e raças dinâmicas extraídas estritamente dos pets cadastrados
  const availableSpecies = useMemo(() => {
    return Array.from(new Set(patients.map((p) => p.species).filter(Boolean))).sort();
  }, [patients]);

  const availableBreeds = useMemo(() => {
    return Array.from(
      new Set(
        patients
          .map((p) => p.breed)
          .filter((b) => b && typeof b === "string" && b.trim() && b.trim() !== "—")
      ),
    ).sort();
  }, [patients]);

  const visible = useMemo(
    () =>
      patients.filter((p) => {
        const matchesSpecies = species === "Todos" || p.species === species;
        const matchesBreed = breed === "Todas" || p.breed === breed;
        const matchesQuery = `${p.name} ${p.tutor} ${p.breed}`
          .toLowerCase()
          .includes(query.toLowerCase());
        return matchesSpecies && matchesBreed && matchesQuery;
      }),
    [patients, query, species, breed],
  );

  const askArchivePatient = (patient) => {
    setPatientToArchive(patient);
    setArchiveAsk(true);
  };

  // O paciente só sai da lista depois que o servidor confirma. O aviso traz "Desfazer".
  const confirmArchivePatient = async () => {
    const p = patientToArchive;
    if (!p || archivingPatient) return;
    setArchivingPatient(true);
    const resposta = await archivePatient(p.id);
    setArchivingPatient(false);
    setArchiveAsk(false);
    if (!resposta?.ok) return;
    if (String(selectedId) === String(p.id)) setSelectedId(null);
    const tinhaVinculo = Boolean(p.linked_pet_id);
    toast(`Paciente ${p.name} arquivado`, {
      description: tinhaVinculo
        ? "Está na lista de arquivados. O vínculo com o tutor foi encerrado."
        : "Está na lista de arquivados.",
      duration: 10000,
      action: {
        label: "Desfazer",
        onClick: async () => {
          const volta = await restoreAppointments(resposta.appointmentIds, { paciente: true });
          if (!volta?.ok) return;
          toast.success(
            `${p.name} voltou para a lista de pacientes.`,
            tinhaVinculo
              ? { description: "O vínculo com o tutor não voltou: faça um novo pedido e espere o tutor aprovar." }
              : undefined,
          );
        },
      },
    });
  };

  const handleOpenLink = () => {
    setLinkPetId("");
    setLinkError("");
    setLinkMessage(
      `Olá! A clínica gostaria de vincular o prontuário do seu pet ${selected?.name} para acompanhamento veterinário integrado.`,
    );
    setLinkOpen(true);
  };

  const handleSubmitLink = async (e) => {
    e.preventDefault();
    if (isLinking) return;
    // Só o código do QR vale: sozinho ou dentro do link do cartão colado.
    const lido = lerCodigoDoPet(linkPetId);
    if (lido.erro) {
      setLinkError(lido.erro);
      document.getElementById("linkPetId")?.focus();
      return;
    }
    setLinkError("");
    setIsLinking(true);
    const res = await linkPatientWithLivePet(selected.id, lido.codigo, linkMessage.trim());
    setIsLinking(false);

    if (res.success) {
      if (res.data?.status === "aprovado") {
        // O servidor devolve o vínculo que já existe, sem criar outro pedido.
        toast.success(
          res.data?.pet_name ? `${res.data.pet_name} já está vinculado à clínica.` : "Este pet já está vinculado à clínica.",
          { description: "O tutor já tinha aprovado. Nenhum pedido novo foi enviado." },
        );
        refreshData?.();
      } else {
        // Antes de o tutor aprovar, o servidor só devolve nome e espécie (e pode não devolver nada).
        const pet = [res.data?.pet_name, res.data?.pet_species].filter(Boolean).join(", ");
        toast.success(pet ? `Pedido enviado ao tutor de ${pet}.` : "Pedido enviado ao tutor.", {
          description: "Os dados e a foto do pet só aparecem aqui depois que o tutor aprovar.",
        });
      }
      setLinkOpen(false);
    } else {
      setLinkError(erroDoPedidoDeVinculo({ status: res.status, message: res.error }));
      document.getElementById("linkPetId")?.focus();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Badge className="mb-2 bg-primary-soft text-primary hover:bg-primary-soft">Pacientes</Badge>
          <h1 className="font-display text-3xl font-bold">Pacientes e histórico</h1>
          <p className="text-muted-foreground">Consulte prontuários, vacinas e alertas clínicos.</p>
        </div>
        <ArchivedButton onClick={() => setArchivedOpen(true)} />
      </div>

      <ClinicDataStatus hasData={patients.length > 0} />

      {/* Barra de filtros: só aparece se houver pets cadastrados, exibindo apenas as opções reais */}
      {patients.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            {availableSpecies.length > 0 && (
              <Tabs value={species} onValueChange={setSpecies}>
                <TabsList className="flex-wrap">
                  <TabsTrigger value="Todos">Todos</TabsTrigger>
                  {availableSpecies.map((s) => (
                    <TabsTrigger key={s} value={s}>
                      {s}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            )}

            {availableBreeds.length > 0 && (
              <Select value={breed} onValueChange={setBreed}>
                <SelectTrigger className="h-9 w-[170px] rounded-2xl text-xs font-medium">
                  <SelectValue placeholder="Todas as raças" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Todas">Todas as raças</SelectItem>
                  {availableBreeds.map((b) => (
                    <SelectItem key={b} value={b}>
                      {b}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          <div className="relative sm:w-72">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Buscar pet, raça ou tutor"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>
      )}

      {visible.length === 0 &&
        (patients.length === 0 ? (
          <EmptyState
            icon={<PawPrint className="h-8 w-8" />}
            title="Nenhum paciente cadastrado ainda"
            description="Os pets aparecem aqui depois do primeiro atendimento na clínica."
            actionLabel="Ir para a agenda"
            onAction={() => navigate("/clinica/agenda")}
          />
        ) : (
          <EmptyState
            icon={<Search className="h-8 w-8" />}
            title="Nenhum paciente encontrado"
            description="Nenhum resultado para esses filtros. Tente outra espécie, raça ou busca."
            actionLabel="Limpar filtros"
            onAction={() => {
              setSpecies("Todos");
              setBreed("Todas");
              setQuery("");
            }}
          />
        ))}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {visible.map((p) => (
          <Card
            key={p.id}
            data-testid={`patient-card-${p.id}`}
            className="cursor-pointer overflow-hidden border-border/70 shadow-card transition-all hover:-translate-y-1 hover:shadow-soft"
            onClick={() => setSelectedId(p.id)}
          >
            <div className="relative h-40 overflow-hidden">
              <PatientPhoto patient={p} className="h-full w-full object-cover" iconClassName="h-12 w-12" />
              {p.linked_pet_id && (
                <Badge className="absolute left-3 top-3 gap-1 bg-primary text-primary-foreground shadow-sm">
                  <ShieldCheck className="h-3 w-3" /> LivePet Conectado
                </Badge>
              )}
              {p.alerts.length > 0 && (
                <Badge className="absolute right-3 top-3 gap-1 bg-warm text-warm-foreground">
                  <AlertTriangle className="h-3 w-3" /> Atenção
                </Badge>
              )}
            </div>
            <CardContent className="space-y-2 p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="font-display text-lg font-bold">{p.name}</p>
                <span className="text-xs text-muted-foreground">{p.age}</span>
              </div>
              <p className="text-sm text-muted-foreground">{p.species} · {p.breed} · {p.weight}</p>
              <p className="text-sm">Tutor: <span className="text-muted-foreground">{p.tutor}</span></p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Badge variant="secondary" className="gap-1">
                  <Syringe className="h-3 w-3" /> {vaccineLabel(p.vaccinesUpToDate)}
                </Badge>
                <Badge variant="outline">Última visita {dateBR(p.lastVisit)}</Badge>
              </div>
              <div className="flex items-center gap-2 pt-2">
                <Button
                  type="button"
                  className="h-11 flex-1 gap-2 rounded-full"
                  aria-label={`Ver ficha de ${p.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedId(p.id);
                  }}
                >
                  <FileText className="h-4 w-4" /> Ver ficha
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      className="h-11 w-11 shrink-0 rounded-full"
                      aria-label={`Mais ações de ${p.name}`}
                      title="Mais ações"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <MoreHorizontal className="h-5 w-5" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="end"
                    className="w-56 rounded-2xl p-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <DropdownMenuItem
                      className="min-h-11 cursor-pointer gap-2.5 rounded-xl px-3 text-sm"
                      onSelect={() => navigate(`/clinica/pacientes/${p.id}/editar`)}
                    >
                      <Edit3 className="h-4 w-4" /> Editar cadastro
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="min-h-11 cursor-pointer gap-2.5 rounded-xl px-3 text-sm"
                      onSelect={() => askArchivePatient(p)}
                    >
                      <Archive className="h-4 w-4" /> Arquivar paciente
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Painel lateral de detalhes do Paciente selecionado */}
      <Sheet open={!!selected} onOpenChange={(o) => !o && setSelectedId(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          {selected && (
            <>
              <SheetHeader className="text-left">
                {/* Folga à direita: o X de fechar a ficha fica neste canto. */}
                <div className="flex items-center justify-between gap-2 pr-9">
                  <SheetTitle className="min-w-0 break-words font-display text-2xl">{selected.name}</SheetTitle>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 gap-1.5 rounded-full text-xs"
                      onClick={() => navigate(`/clinica/pacientes/${selected.id}/editar`)}
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Editar
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="cp-toque h-8 gap-1.5 rounded-full text-xs"
                      aria-label={`Arquivar paciente ${selected.name}`}
                      onClick={() => askArchivePatient(selected)}
                    >
                      <Archive className="h-3.5 w-3.5" /> Arquivar
                    </Button>
                  </div>
                </div>
                <SheetDescription>
                  {selected.species} · {selected.breed} · {selected.age} · {selected.weight}
                </SheetDescription>
              </SheetHeader>

              <AlertsBanner alerts={selected.alerts} />

              <PatientPhoto
                patient={selected}
                className="mt-5 h-48 w-full rounded-2xl object-cover"
                iconClassName="h-14 w-14"
              />

              <div className="mt-5 space-y-4">
                <Tabs defaultValue="resumo" className="w-full">
                  <TabsList className="grid h-auto w-full grid-cols-4">
                    <TabsTrigger value="resumo" className="h-auto whitespace-normal px-1 py-1.5 text-[11px]">Resumo</TabsTrigger>
                    <TabsTrigger value="vacinas" data-testid="tab-trigger-vacinas" className="h-auto whitespace-normal px-1 py-1.5 text-[11px]">Vacinas</TabsTrigger>
                    <TabsTrigger value="peso" className="h-auto whitespace-normal px-1 py-1.5 text-[11px]">Peso</TabsTrigger>
                    <TabsTrigger value="historico" className="h-auto whitespace-normal px-1 py-1.5 text-[11px]">Histórico</TabsTrigger>
                  </TabsList>

                  <TabsContent value="resumo" className="mt-4 space-y-4">
                    <VitalsCards vitals={vitals} />
                    <BodyConditionScale score={selected.ecc} />
                    <PatientExamsSection
                      patient={selected}
                      appointments={appointments}
                      onUpdateExam={updateAppointmentExam}
                    />

                    <div className="rounded-2xl border border-border p-4">
                      <p className="text-sm font-semibold">Tutor responsável</p>
                      <p className="text-sm text-muted-foreground">{selected.tutor}</p>
                      <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
                        <Phone className="h-3.5 w-3.5" /> {phoneBR(selected.phone)}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-border p-4">
                      <div className="mb-2 flex items-center justify-between">
                        <p className="text-sm font-semibold">Vínculo LivePet</p>
                        {selected.linked_pet_id ? (
                          <Badge className="bg-primary-soft text-primary hover:bg-primary-soft gap-1">
                            <ShieldCheck className="h-3.5 w-3.5" /> Oficial Conectado
                          </Badge>
                        ) : (
                          <Button
                            variant="secondary"
                            size="sm"
                            className="h-7 gap-1 rounded-full text-xs font-medium"
                            onClick={handleOpenLink}
                          >
                            <Link2 className="h-3 w-3" /> Vincular ao tutor
                          </Button>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {selected.linked_pet_id
                          ? "Este paciente está vinculado à conta LivePet do tutor. O prontuário e vacinas são sincronizados."
                          : "Paciente cadastrado localmente na clínica. Vincule à conta LivePet do tutor para sincronizar o prontuário."}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-border p-4">
                      <div className="flex items-center justify-between mb-2">
                        <p className="text-sm font-semibold">Situação vacinal</p>
                        {selectedVaccineHistory?.summary.status === VACCINE_STATUS.OVERDUE && (
                          <Badge variant="outline" className="bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/30 text-xs">
                            Atrasada
                          </Badge>
                        )}
                        {selectedVaccineHistory?.summary.status === VACCINE_STATUS.DUE_SOON && (
                          <Badge variant="outline" className="bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30 text-xs">
                            Vence em breve
                          </Badge>
                        )}
                        {selectedVaccineHistory?.summary.status === VACCINE_STATUS.UP_TO_DATE && (
                          <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 text-xs">
                            Em dia
                          </Badge>
                        )}
                      </div>
                      <p className="flex items-center gap-2 text-sm">
                        {selectedVaccineHistory?.summary.status === VACCINE_STATUS.UP_TO_DATE && (
                          <CheckCircle2 className="h-4 w-4 text-primary" />
                        )}
                        {(selectedVaccineHistory?.summary.status === VACCINE_STATUS.OVERDUE ||
                          selectedVaccineHistory?.summary.status === VACCINE_STATUS.DUE_SOON) && (
                          <AlertTriangle className="h-4 w-4 text-warm" />
                        )}
                        {(!selectedVaccineHistory ||
                          selectedVaccineHistory?.summary.status === VACCINE_STATUS.NO_RECORD) && (
                          <Syringe className="h-4 w-4 text-muted-foreground" />
                        )}
                        {selectedVaccineHistory?.summary.label || "Sem registro de vacinas"}
                      </p>
                      {selectedVaccineHistory?.summary.alertMessage && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {selectedVaccineHistory.summary.alertMessage}
                        </p>
                      )}
                    </div>
                  </TabsContent>

                  <TabsContent value="vacinas" className="mt-4 space-y-4">
                    <PatientVaccinationSection
                      patient={selected}
                      appointments={appointments}
                      onAddVaccine={addPatientVaccine}
                    />
                  </TabsContent>

                  <TabsContent value="peso" className="mt-4 space-y-4">
                    <WeightChart series={vitals.weightSeries} />
                    <WeightTable series={vitals.weightSeries} />
                  </TabsContent>

                  <TabsContent value="historico" className="mt-4 space-y-4">
                    <PatientExamsSection
                      patient={selected}
                      appointments={appointments}
                      onUpdateExam={updateAppointmentExam}
                    />
                    <div>
                      <p className="mb-3 flex items-center gap-2 text-sm font-semibold">
                        <FileText className="h-4 w-4" /> Histórico veterinário
                      </p>
                      {selected.history.length === 0 ? (
                        <p className="text-sm text-muted-foreground">Nenhum atendimento registrado ainda.</p>
                      ) : (
                        <ol className="space-y-3 border-l border-border pl-5">
                          {selected.history.map((h, i) => (
                            <li key={i} className="relative">
                              <span className="absolute -left-[26px] top-1.5 h-2.5 w-2.5 rounded-full bg-primary" />
                              <p className="text-sm font-semibold">{h.type} · {dateBR(h.date)}</p>
                              <p className="text-xs text-muted-foreground">{h.vet}</p>
                              <p className="text-sm text-muted-foreground">{h.summary}</p>
                            </li>
                          ))}
                        </ol>
                      )}
                    </div>
                  </TabsContent>
                </Tabs>

                <Button
                  type="button"
                  variant="outline"
                  data-testid="open-patient-documents-btn"
                  onClick={() => setDocumentPatientId(selected.id)}
                  className="w-full rounded-full gap-2 border-primary/40 text-primary hover:bg-primary-soft"
                >
                  <FileBadge className="h-4 w-4" /> Emitir Atestado / Termo / Declaração
                </Button>

                <Button
                  onClick={() => {
                    navigate("/clinica/agenda/novo", {
                      state: {
                        prefill: {
                          patientId: selected.id,
                          petName: selected.name,
                          species: selected.species || "Cão",
                          breed: selected.breed && selected.breed !== "—" ? selected.breed : "",
                          tutor: selected.tutor,
                          phone: selected.phone && selected.phone !== "—" ? selected.phone : "",
                        },
                      },
                    });
                  }}
                  className="w-full rounded-full gradient-primary text-primary-foreground shadow-soft"
                >
                  Registrar novo atendimento
                </Button>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Modal de Documentos Clínicos */}
      <ClinicalDocumentsDialog
        open={Boolean(documentPatient)}
        onOpenChange={(o) => !o && setDocumentPatientId(null)}
        patient={documentPatient}
        appointments={appointments}
        profile={profile}
      />

      {/* Modal de Solicitação de Vínculo com LivePet */}
      <Dialog open={linkOpen} onOpenChange={setLinkOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display">Vincular à conta LivePet</DialogTitle>
            <DialogDescription>
              Peça ao tutor o link do Cartão Animal do pet: é só tocar em "Copiar link" e enviar para você. O tutor
              recebe o pedido e precisa aprovar.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmitLink} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="linkPetId">Código do QR do pet</Label>
              <Input
                id="linkPetId"
                className="h-11"
                placeholder="Cole o link do cartão ou o código"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                value={linkPetId}
                aria-invalid={linkError ? true : undefined}
                aria-describedby={linkError ? "linkPetId-erro linkPetId-ajuda" : "linkPetId-ajuda"}
                onChange={(e) => {
                  setLinkPetId(e.target.value);
                  if (linkError) setLinkError("");
                }}
              />
              {linkError && (
                <p id="linkPetId-erro" role="alert" className="cp-erro flex items-start gap-1.5 text-sm font-medium text-destructive">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {linkError}
                </p>
              )}
              <p id="linkPetId-ajuda" className="text-xs text-muted-foreground">
                Aceita o link inteiro do cartão ou só o código. O número do pet não serve.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="linkMessage">Mensagem para o tutor (opcional)</Label>
              <Textarea
                id="linkMessage"
                rows={3}
                value={linkMessage}
                onChange={(e) => setLinkMessage(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setLinkOpen(false)}>
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={isLinking}
                aria-busy={isLinking || undefined}
                className="cp-toque gap-2 gradient-primary text-primary-foreground"
              >
                {isLinking && <LoaderCircle className="h-4 w-4 animate-spin" />}
                {isLinking ? "Enviando..." : "Enviar solicitação"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirmação de arquivar paciente: abre por cima também da ficha lateral */}
      <AlertDialog
        open={archiveAsk}
        onOpenChange={(aberto) => {
          if (!aberto && !archivingPatient) setArchiveAsk(false);
        }}
      >
        <AlertDialogContent className="w-[calc(100%-2rem)] max-w-md rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 font-display">
              <Archive className="h-5 w-5 shrink-0 text-primary" />
              Arquivar paciente {patientToArchive?.name}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {patientToArchive?.tutor ? `Tutor: ${patientToArchive.tutor}. ` : ""}
              {patientToArchive?.linked_pet_id ? ARQUIVAR.pacienteComVinculo : ARQUIVAR.pacienteSemVinculo}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:space-x-0">
            <AlertDialogCancel className="cp-toque mt-0 h-11 rounded-full" disabled={archivingPatient}>
              Manter
            </AlertDialogCancel>
            <Button
              type="button"
              className="cp-toque h-11 gap-2 rounded-full"
              disabled={archivingPatient}
              aria-busy={archivingPatient || undefined}
              onClick={confirmArchivePatient}
            >
              {archivingPatient ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Archive className="h-4 w-4" />}
              {archivingPatient ? "Arquivando..." : "Arquivar paciente"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ArchivedSheet open={archivedOpen} onOpenChange={setArchivedOpen} modo="pacientes" />
    </div>
  );
};

export default ClinicPatients;
