import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Download,
  Stethoscope,
  Syringe,
  Pill,
  HeartPulse,
  Scissors,
  ClipboardList,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  CheckCircle2,
  Plus,
  Loader2,
  PawPrint,
  Clock,
  History,
} from "lucide-react";
import jsPDF from "jspdf";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getStoredUser, petsService } from "@/services/api";
import { realVetName } from "@/lib/petBadges";
import { BLANK_PET_IMAGE, getPetPhoto } from "@/lib/petPlaceholder";

const typeMeta = {
  vacina: {
    label: "Vacina",
    icon: Syringe,
    color: "text-emerald-600",
    bg: "bg-emerald-100 dark:bg-emerald-950/40",
  },
  consulta: {
    label: "Consulta",
    icon: Stethoscope,
    color: "text-sky-600",
    bg: "bg-sky-100 dark:bg-sky-950/40",
  },
  medicacao: {
    label: "Medicação",
    icon: Pill,
    color: "text-violet-600",
    bg: "bg-violet-100 dark:bg-violet-950/40",
  },
  exame: {
    label: "Exame",
    icon: HeartPulse,
    color: "text-rose-600",
    bg: "bg-rose-100 dark:bg-rose-950/40",
  },
  procedimento: {
    label: "Procedimento",
    icon: Scissors,
    color: "text-amber-600",
    bg: "bg-amber-100 dark:bg-amber-950/40",
  },
};

const weekdayLabels = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const getWeekStart = (d) => {
  const date = new Date(d);
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - date.getDay());
  return date;
};

// "2026-06-01" -> Date local (new Date("2026-06-01") seria meia-noite UTC
// e, no Brasil, cairia no dia anterior).
const parseLocalDate = (key) => {
  const [y, m, d] = String(key).split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};

const formatDateBR = (key) => parseLocalDate(key).toLocaleDateString("pt-BR");

// Registro mais recente até hoje; se só houver registros futuros, o próximo.
const findReferenceEvent = (events, petIds, todayKey) => {
  const mine = events.filter((e) => petIds.includes(e.petId) && e.date);
  // Reforço "Previsto" que já passou não é registro feito: fica de fora.
  const past = mine
    .filter((e) => e.date <= todayKey && e.status !== "Previsto")
    .sort((a, b) => b.date.localeCompare(a.date));
  if (past.length) return { event: past[0], kind: "ultimo" };
  const future = mine
    .filter((e) => e.date > todayKey)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (future.length) return { event: future[0], kind: "proximo" };
  const any = [...mine].sort((a, b) => b.date.localeCompare(a.date));
  return any.length ? { event: any[0], kind: "ultimo" } : null;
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

const PET_COLORS = [
  "from-blue-600 to-sky-700",
  "from-emerald-600 to-teal-700",
  "from-violet-600 to-purple-700",
  "from-amber-600 to-orange-700",
  "from-rose-600 to-pink-700",
];

const MedicalHistory = () => {
  const [searchParams] = useSearchParams();
  const urlPetId = searchParams.get("petId") || searchParams.get("id");

  const [loading, setLoading] = useState(true);
  const [pets, setPets] = useState([]);
  const [events, setEvents] = useState([]);
  const [selectedPets, setSelectedPets] = useState([]);
  const [weekStart, setWeekStart] = useState(() => getWeekStart(new Date()));
  const [targetPetId, setTargetPetId] = useState("");

  // Carrega pets reais do tutor e seus históricos
  useEffect(() => {
    let isMounted = true;
    const loadData = async () => {
      try {
        setLoading(true);
        const user = getStoredUser();
        const data = await petsService.list();
        if (!isMounted) return;

        if (Array.isArray(data) && data.length > 0) {
          const adaptedPets = data.map((p, index) => ({
            id: p.id,
            name: p.nome,
            species: p.especie,
            breed: p.raca || "SRD",
            age: formatAge(p.data_nascimento),
            tutor: user?.nome || "Tutor LivePet",
            microchip: p.token_publico
              ? `LP-${p.token_publico.slice(0, 8).toUpperCase()}`
              : `LP-${p.id}`,
            img: getPetPhoto(p.foto_url),
            color: PET_COLORS[index % PET_COLORS.length],
          }));

          // Consolida eventos clínicos a partir de vacinas e prontuários médicos
          const compiledEvents = [];

          data.forEach((p) => {
            // 1. Vacinas aplicadas
            (p.vaccines || []).forEach((v) => {
              if (v.data_aplicacao) {
                compiledEvents.push({
                  id: `v-app-${v.id}`,
                  petId: p.id,
                  date: v.data_aplicacao,
                  type: "vacina",
                  title: `Vacina: ${v.nome}`,
                  vet: realVetName(v.veterinario),
                  notes: v.lote
                    ? `Dose aplicada. Lote ${v.lote}`
                    : "Dose aplicada com sucesso.",
                  status: "Concluído",
                });
              }

              // 2. Reforço agendado da vacina
              if (v.proxima_dose) {
                compiledEvents.push({
                  id: `v-due-${v.id}`,
                  petId: p.id,
                  date: v.proxima_dose,
                  type: "vacina",
                  title: `Reforço: ${v.nome}`,
                  vet: realVetName(v.veterinario),
                  notes: "Data prevista do reforço.",
                  status: "Previsto",
                });
              }
            });

            // 3. Prontuários médicos
            (p.medical_records || []).forEach((m) => {
              const tipoStr = m.tipo?.toLowerCase() || "";
              let tipoCategoria = "consulta";
              if (tipoStr.includes("exame")) tipoCategoria = "exame";
              else if (tipoStr.includes("medic")) tipoCategoria = "medicacao";
              else if (tipoStr.includes("proced") || tipoStr.includes("cirurg"))
                tipoCategoria = "procedimento";
              else if (tipoStr.includes("vacina")) tipoCategoria = "vacina";

              const dataStr = m.data_registro
                ? m.data_registro.split("T")[0]
                : new Date().toISOString().slice(0, 10);

              compiledEvents.push({
                id: `mr-${m.id}`,
                petId: p.id,
                date: dataStr,
                type: tipoCategoria,
                title: m.tipo || "Registro Médico",
                vet: "",
                notes:
                  m.descricao ||
                  (m.peso_registrado
                    ? `Peso registrado: ${m.peso_registrado} kg`
                    : "Sem descrição"),
                status: "Concluído",
              });
            });
          });

          setPets(adaptedPets);
          setEvents(compiledEvents);

          // Seleciona o pet requisitado por query param ou todos por padrão
          let initialIds;
          if (urlPetId) {
            const match = adaptedPets.find(
              (p) => String(p.id) === String(urlPetId),
            );
            initialIds = [match ? match.id : adaptedPets[0].id];
            setTargetPetId(String(initialIds[0]));
          } else {
            initialIds = adaptedPets.map((p) => p.id);
            setTargetPetId(String(adaptedPets[0].id));
          }
          setSelectedPets(initialIds);

          // Se a semana atual estiver vazia, abre na semana do último
          // registro (ou do próximo previsto), para o histórico não
          // parecer sumido.
          const currentStart = getWeekStart(new Date());
          const currentEnd = new Date(currentStart);
          currentEnd.setDate(currentEnd.getDate() + 6);
          const hasThisWeek = compiledEvents.some((e) => {
            if (!initialIds.includes(e.petId) || !e.date) return false;
            const d = parseLocalDate(e.date);
            return d >= currentStart && d <= currentEnd;
          });
          if (!hasThisWeek) {
            const ref = findReferenceEvent(
              compiledEvents,
              initialIds,
              new Date().toISOString().slice(0, 10),
            );
            if (ref) setWeekStart(getWeekStart(parseLocalDate(ref.event.date)));
          }
        } else {
          setPets([]);
          setEvents([]);
        }
      } catch (err) {
        console.error("Erro ao carregar histórico veterinário:", err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadData();
    return () => {
      isMounted = false;
    };
  }, [urlPetId]);

  const togglePet = (id) =>
    setSelectedPets((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id],
    );

  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(weekStart);
      d.setDate(weekStart.getDate() + i);
      return d;
    });
  }, [weekStart]);

  const weekEnd = useMemo(() => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + 6);
    return d;
  }, [weekStart]);

  const visiblePets = pets.filter((p) => selectedPets.includes(p.id));

  const eventsByPetDay = useMemo(() => {
    const map = {};
    visiblePets.forEach((p) => {
      map[p.id] = {};
      weekDays.forEach((d) => {
        const key = d.toISOString().slice(0, 10);
        map[p.id][key] = events
          .filter((e) => e.petId === p.id && e.date === key);
      });
    });
    return map;
  }, [visiblePets, weekDays, events]);

  const todayKey = new Date().toISOString().slice(0, 10);

  const weekHasEvents = Object.values(eventsByPetDay).some((days) =>
    Object.values(days).some((list) => list.length > 0),
  );
  const reference = useMemo(
    () => findReferenceEvent(events, selectedPets, todayKey),
    [events, selectedPets, todayKey],
  );
  const referencePet = reference
    ? pets.find((p) => p.id === reference.event.petId)
    : null;

  const shiftWeek = (delta) => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + delta * 7);
    setWeekStart(d);
  };

  const formatRange = () => {
    const fmt = (d) =>
      d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
    return `${fmt(weekStart)} — ${fmt(weekEnd)}`;
  };

  const downloadCarteirinha = (pet) => {
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    const w = doc.internal.pageSize.getWidth();
    const margin = 15;

    // Header band
    doc.setFillColor(99, 102, 241);
    doc.rect(0, 0, w, 38, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(20);
    doc.text("Carteirinha Médica Digital", margin, 18);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.text("LivePet • Histórico do pet", margin, 26);
    doc.setFontSize(9);
    doc.text(
      `Emitida em ${new Date().toLocaleDateString("pt-BR")}`,
      margin,
      33,
    );

    // Pet info card
    let y = 50;
    doc.setTextColor(30, 30, 30);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text(pet.name, margin, y);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    y += 7;
    doc.text(
      `Espécie: ${pet.species}    Raça: ${pet.breed}    Idade: ${pet.age}`,
      margin,
      y,
    );
    y += 6;
    doc.text(`Tutor: ${pet.tutor}`, margin, y);
    y += 6;
    doc.text(`Identificador/Token: ${pet.microchip}`, margin, y);

    // Divider
    y += 6;
    doc.setDrawColor(220, 220, 220);
    doc.line(margin, y, w - margin, y);

    // Events
    y += 10;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text("Histórico do pet", margin, y);
    y += 8;

    const petEvents = events
      .filter((e) => e.petId === pet.id)
      .sort((a, b) => a.date.localeCompare(b.date));

    doc.setFontSize(10);
    if (petEvents.length === 0) {
      doc.setFont("helvetica", "italic");
      doc.text("Nenhum atendimento ou vacina registrada até o momento.", margin, y);
      y += 8;
    } else {
      petEvents.forEach((e) => {
        if (y > 270) {
          doc.addPage();
          y = 20;
        }
        const meta = typeMeta[e.type] || typeMeta.consulta;
        const dateStr = new Date(e.date + "T00:00:00").toLocaleDateString(
          "pt-BR",
        );
        doc.setFont("helvetica", "bold");
        doc.setTextColor(40, 40, 40);
        doc.text(`${dateStr}  —  ${meta.label}`, margin, y);
        y += 5;
        doc.setFont("helvetica", "normal");
        doc.text(e.title, margin, y);
        y += 5;
        doc.setTextColor(110, 110, 110);
        const notes = doc.splitTextToSize(
          [e.vet, e.notes].filter(Boolean).join(" — "),
          w - margin * 2,
        );
        doc.text(notes, margin, y);
        y += notes.length * 4.5 + 4;
        doc.setTextColor(40, 40, 40);
      });
    }

    // Footer
    doc.setFontSize(8);
    doc.setTextColor(140, 140, 140);
    doc.text("Resumo gerado pelo LivePet com dados informados pelo tutor.", margin, 290);

    doc.save(`carteirinha-${pet.name.toLowerCase()}.pdf`);
    toast.success(`Carteirinha de ${pet.name} baixada com sucesso!`);
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">
          Carregando histórico médico dos pets...
        </p>
      </div>
    );
  }

  if (pets.length === 0) {
    return (
      <div className="container max-w-2xl py-20 text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-primary">
          <PawPrint className="h-8 w-8" />
        </div>
        <h2 className="text-2xl font-bold tracking-tight">
          Nenhum pet cadastrado ainda
        </h2>
        <p className="mt-2 text-muted-foreground">
          Cadastre seu primeiro pet para registrar consultas, vacinas e
          exames.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Button asChild className="rounded-full gradient-primary">
            <Link to="/pets/novo">
              <Plus className="mr-2 h-4 w-4" /> Cadastrar Pet
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Sub-navegação da Categoria Saúde */}
      <div className="border-b border-border/40 bg-muted/30">
        <div className="container flex items-center gap-2 py-2.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mr-2">
            Saúde:
          </span>
          <Link
            to="/saude"
            className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          >
            <Syringe className="h-3.5 w-3.5" />
            Saúde & Vacinas
          </Link>
          <Link
            to="/historico-medico"
            className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-1 text-xs font-medium text-primary-foreground shadow-sm"
          >
            <History className="h-3.5 w-3.5" />
            Histórico Médico
          </Link>
        </div>
      </div>

      <main className="container py-10">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              to="/pets"
              className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-smooth hover:text-primary"
            >
              <ArrowLeft className="h-4 w-4" /> Meus pets
            </Link>
            <h1 className="mt-2 text-3xl font-bold tracking-tight md:text-4xl">
              Histórico Veterinário Semanal
            </h1>
            <p className="mt-1 text-muted-foreground">
              Visualize consultas, vacinas e procedimentos dos seus pets em uma
              linha do tempo semanal.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              asChild
              variant="outline"
              size="sm"
              className="rounded-full"
            >
              <Link to="/saude">
                <Syringe className="mr-1.5 h-3.5 w-3.5" />
                Carteira de Vacinas
              </Link>
            </Button>
            <Button
              asChild
              size="sm"
              className="rounded-full gradient-primary text-primary-foreground shadow-soft"
            >
              <Link to={`/historico-medico/novo${targetPetId ? `?petId=${targetPetId}` : ""}`}>
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                Novo Atendimento
              </Link>
            </Button>
          </div>
        </div>

        {/* Pet selector */}
        <Card className="mb-6 p-5">
          <div className="mb-3 flex items-center justify-between gap-2 text-sm font-medium text-muted-foreground">
            <span className="flex items-center gap-2">
              <ClipboardList className="h-4 w-4" /> Selecione os pets que deseja
              visualizar
            </span>
            <Button
              variant="ghost"
              size="sm"
              className="text-xs h-7"
              onClick={() =>
                setSelectedPets(
                  selectedPets.length === pets.length
                    ? [pets[0]?.id]
                    : pets.map((p) => p.id),
                )
              }
            >
              {selectedPets.length === pets.length
                ? "Deselecionar todos"
                : "Selecionar todos"}
            </Button>
          </div>
          <div className="flex flex-wrap gap-3">
            {pets.map((pet) => {
              const active = selectedPets.includes(pet.id);
              return (
                <button
                  key={pet.id}
                  onClick={() => togglePet(pet.id)}
                  className={`group relative flex items-center gap-3 rounded-2xl border-2 px-3 py-2 pr-4 transition-all ${
                    active
                      ? "border-primary bg-primary/5 shadow-soft"
                      : "border-border bg-card hover:border-primary/40"
                  }`}
                >
                  <div
                    className={`h-10 w-10 overflow-hidden rounded-full ring-2 ${active ? "ring-primary" : "ring-transparent"}`}
                  >
                    <img
                      src={pet.img}
                      alt={pet.name}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="text-left">
                    <div className="text-sm font-semibold leading-tight">
                      {pet.name}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {pet.breed}
                    </div>
                  </div>
                  {active && (
                    <CheckCircle2 className="ml-1 h-4 w-4 text-primary" />
                  )}
                </button>
              );
            })}
          </div>
        </Card>

        {/* Week navigator */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              onClick={() => shiftWeek(-1)}
              aria-label="Semana anterior"
              className="h-11 w-11 shrink-0"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div
              className="flex items-center gap-2 rounded-full bg-muted px-4 py-2 text-sm font-medium"
              aria-live="polite"
            >
              <CalendarDays className="h-4 w-4 text-primary" />
              {formatRange()}
            </div>
            <Button
              variant="outline"
              size="icon"
              onClick={() => shiftWeek(1)}
              aria-label="Próxima semana"
              className="h-11 w-11 shrink-0"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="min-h-[44px]"
              onClick={() => setWeekStart(getWeekStart(new Date()))}
            >
              Hoje
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {Object.keys(typeMeta).map((t) => {
              const Icon = typeMeta[t].icon;
              return (
                <span
                  key={t}
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-1 ${typeMeta[t].bg} ${typeMeta[t].color}`}
                >
                  <Icon className="h-3 w-3" /> {typeMeta[t].label}
                </span>
              );
            })}
          </div>
        </div>

        {visiblePets.length > 0 && !weekHasEvents && reference && (
          <div
            role="status"
            className="mb-4 flex flex-col gap-3 rounded-2xl border border-primary/20 bg-primary-soft/50 p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-3">
              <CalendarDays className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              <p className="text-sm text-foreground">
                <span className="font-semibold">Nada registrado nesta semana.</span>{" "}
                {reference.kind === "ultimo" ? "Último registro" : "Próximo registro"}:{" "}
                <span className="font-semibold">{formatDateBR(reference.event.date)}</span>
                {" · "}
                {reference.event.title}
                {referencePet && visiblePets.length > 1 ? ` (${referencePet.name})` : ""}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              className="min-h-[44px] shrink-0 rounded-full border-primary/40 text-primary hover:bg-primary/10"
              onClick={() =>
                setWeekStart(getWeekStart(parseLocalDate(reference.event.date)))
              }
            >
              Ver essa semana
            </Button>
          </div>
        )}

        {visiblePets.length === 0 ? (
          <Card className="p-10 text-center text-muted-foreground">
            Selecione ao menos um pet acima para visualizar o histórico médico
            da semana.
          </Card>
        ) : (
          <div className="space-y-6">
            {visiblePets.map((pet) => (
              <Card key={pet.id} className="overflow-hidden">
                {/* Pet row header */}
                <div
                  className={`flex flex-wrap items-center justify-between gap-3 sm:gap-4 bg-gradient-to-r ${pet.color} p-4 text-white`}
                >
                  <div className="flex items-center gap-3">
                    <div className="h-12 w-12 overflow-hidden rounded-full ring-2 ring-white/60">
                      <img
                        src={pet.img}
                        alt={pet.name}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div>
                      <div className="text-lg font-bold leading-tight">
                        {pet.name}
                      </div>
                      <div className="text-xs opacity-90">
                        {pet.species} • {pet.breed} • {pet.age}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      asChild
                      variant="secondary"
                      size="sm"
                      className="bg-white/20 text-white hover:bg-white/30"
                    >
                      <Link to={`/cartao?id=${pet.id}`}>Ver Cartão</Link>
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => downloadCarteirinha(pet)}
                      className="gap-2 bg-white/95 text-foreground hover:bg-white"
                    >
                      <Download className="h-4 w-4" /> Carteirinha PDF
                    </Button>
                  </div>
                </div>

                {/* Weekly timeline */}
                <div className="overflow-x-auto">
                <div className="grid min-w-[640px] grid-cols-7 divide-x divide-border md:min-w-0">
                  {weekDays.map((day) => {
                    const key = day.toISOString().slice(0, 10);
                    const dayEvents = eventsByPetDay[pet.id]?.[key] ?? [];
                    const isToday = key === todayKey;
                    return (
                      <div
                        key={key}
                        className={`min-h-[180px] p-3 ${isToday ? "bg-primary/5" : ""}`}
                      >
                        <div className="mb-2 flex items-baseline justify-between">
                          <span
                            className={`text-[11px] font-semibold uppercase tracking-wide ${isToday ? "text-primary" : "text-muted-foreground"}`}
                          >
                            {weekdayLabels[day.getDay()]}
                          </span>
                          <span
                            className={`text-sm font-bold ${isToday ? "text-primary" : "text-foreground"}`}
                          >
                            {day.getDate().toString().padStart(2, "0")}
                          </span>
                        </div>

                        {dayEvents.length === 0 ? (
                          <div className="flex h-[130px] items-center justify-center">
                            <span className="text-[11px] text-muted-foreground/40">
                              —
                            </span>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {dayEvents.map((e) => {
                              const meta = typeMeta[e.type] || typeMeta.consulta;
                              const Icon = meta.icon;
                              return (
                                <div
                                  key={e.id}
                                  className="group rounded-lg border border-border bg-card p-2 text-xs shadow-sm transition-all hover:border-primary/40 hover:shadow-md"
                                >
                                  <div className="flex items-center gap-1.5 font-medium">
                                    <span
                                      className={`inline-flex h-4 w-4 items-center justify-center rounded-full ${meta.bg}`}
                                    >
                                      <Icon
                                        className={`h-2.5 w-2.5 ${meta.color}`}
                                      />
                                    </span>
                                    <span className="truncate">{e.title}</span>
                                  </div>
                                  <div className="mt-1 flex items-center justify-end text-[10px] text-muted-foreground">
                                    <Badge
                                      variant="outline"
                                      className="px-1 py-0 text-[9px]"
                                    >
                                      {e.status}
                                    </Badge>
                                  </div>
                                  {e.notes && (
                                    <p className="mt-1 line-clamp-2 text-[10px] text-muted-foreground">
                                      {e.notes}
                                    </p>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </main>
    </div>
  );
};

export default MedicalHistory;
