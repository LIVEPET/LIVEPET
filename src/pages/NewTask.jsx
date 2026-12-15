import { useEffect, useState } from "react";
import { useNavigate, useOutletContext, useSearchParams } from "react-router-dom";
import { CalendarCheck, Pencil } from "lucide-react";
import { toast } from "sonner";

import FormPopup from "@/components/form/FormPopup";
import { Chips, PopupField, inputClass, linkButtonClass, primaryButtonClass } from "@/components/form/fields";
import {
  ACTIVITIES,
  ALL_PETS,
  REPEATS,
  STORAGE_KEY,
  activitiesFor,
  addDays,
  isDate,
  todayISO,
} from "@/components/tasks/taskData";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { readUserJSON, writeUserJSON } from "@/lib/userStorage";
import { petsService } from "@/services/api";

const OTHER = "outra";
// As do dia a dia aparecem primeiro; o resto fica em "Ver todas".
const QUICK = ["passeio", "varinha", "caca", "comida", "agua", "carinho", "escovar"];
const TIMES = [
  ["Manhã", "08:00"],
  ["Almoço", "12:00"],
  ["Tarde", "17:00"],
  ["Noite", "20:00"],
];

const withIcon = (Icon, label) => (
  <span className="flex items-center gap-1.5">
    <Icon className="h-4 w-4" aria-hidden="true" />
    {label}
  </span>
);

// Janela "Nova tarefa", por cima de Tarefas: para qual pet, o que e quando.
const NewTask = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const context = useOutletContext();
  const today = todayISO();
  const tomorrow = addDays(today, 1);

  const [pets, setPets] = useState([]);
  const [petName, setPetName] = useState(params.get("pet") || ALL_PETS);
  const [slug, setSlug] = useState(() => ACTIVITIES.find((a) => a.slug === params.get("atividade"))?.slug || "");
  const [custom, setCustom] = useState("");
  const [date, setDate] = useState(() => (isDate(params.get("dia")) ? params.get("dia") : today));
  const [otherDay, setOtherDay] = useState(() => date !== today && date !== tomorrow);
  const [time, setTime] = useState("08:00");
  const [otherTime, setOtherTime] = useState(false);
  const [repeat, setRepeat] = useState("none");
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    let mounted = true;
    petsService
      .list()
      .then((data) => mounted && Array.isArray(data) && setPets(data))
      .catch((err) => console.warn("Não foi possível carregar os pets:", err));
    return () => {
      mounted = false;
    };
  }, []);

  const pet = pets.find((p) => p.nome === petName) || null;
  const activities = activitiesFor(pet);
  // Se o pet escolhido mudar, uma atividade que não combina deixa de valer.
  const chosen = slug === OTHER ? null : activities.find((a) => a.slug === slug);

  const visible = showAll ? activities : activities.filter((a) => QUICK.includes(a.slug) || a.slug === slug);

  // Fechar volta para Tarefas no mesmo dia e pet que a pessoa estava vendo.
  const close = () => {
    const q = new URLSearchParams();
    for (const key of ["dia", "pet"]) if (params.get(key)) q.set(key, params.get(key));
    navigate(`/tasks${q.size ? `?${q}` : ""}`);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const label = slug === OTHER ? custom.trim() : chosen?.label;
    if (!label) return toast.error("Escolha o que vocês vão fazer");
    if (!isDate(date) || !time) return toast.error("Informe o dia e o horário");

    const task = {
      id: `task-${Date.now()}`,
      label,
      petName,
      category: chosen?.category || "outro",
      date,
      time,
      repeat,
      doneDates: [],
      notes: "",
    };
    const current = readUserJSON(STORAGE_KEY, []);
    writeUserJSON(STORAGE_KEY, [...(Array.isArray(current) ? current : []), task]);
    context?.onSaved?.(task.id);

    toast.success("Tarefa salva neste aparelho.", { description: "Agora escolha como quer ser lembrado." });

    const q = new URLSearchParams({ novo: task.id });
    if (date !== today) q.set("dia", date);
    if (params.get("pet") && pet) q.set("pet", pet.nome);
    navigate(`/tasks?${q}`);
  };

  const pickDay = (value) => {
    setOtherDay(value === "outro");
    if (value !== "outro") setDate(value);
  };

  const pickTime = (value) => {
    setOtherTime(value === "outro");
    if (value !== "outro") setTime(value);
  };

  return (
    <FormPopup title="Nova tarefa" subtitle="Três escolhas e pronto." onClose={close}>
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Chips
          label="Para quem é?"
          options={[{ value: ALL_PETS, label: "Todos" }, ...pets.map((p) => ({ value: p.nome, label: p.nome }))]}
          value={petName}
          onChange={setPetName}
        />

        <div>
          <Chips
            label="O que vocês vão fazer?"
            options={[...visible, { slug: OTHER, label: "Outra", icon: Pencil }].map((a) => ({
              value: a.slug,
              label: withIcon(a.icon, a.label),
            }))}
            value={slug}
            onChange={setSlug}
          />
          {!showAll && (
            <button type="button" className={`${linkButtonClass} mt-1`} onClick={() => setShowAll(true)}>
              Ver todas as atividades
            </button>
          )}
          {chosen && <p className="mt-2 text-sm text-muted-foreground">{chosen.hint}</p>}
        </div>

        {slug === OTHER && (
          <PopupField id="taskTitle" label="Nome da atividade">
            <Input id="taskTitle" autoFocus maxLength={60} placeholder="Ex: Brincar no quintal" className={inputClass} value={custom} onChange={(e) => setCustom(e.target.value)} />
            <p className="mt-1 text-xs text-muted-foreground">Vacinas, remédios e consultas quem registra é o veterinário.</p>
          </PopupField>
        )}

        <div>
          <Chips
            label="Dia"
            options={[
              { value: today, label: "Hoje" },
              { value: tomorrow, label: "Amanhã" },
              { value: "outro", label: "Outro" },
            ]}
            value={otherDay ? "outro" : date}
            onChange={pickDay}
          />
          {otherDay && (
            <Input type="date" aria-label="Escolha o dia" min={today} value={date} onChange={(e) => setDate(e.target.value)} className={`${inputClass} mt-2`} />
          )}
        </div>

        <div>
          <Chips
            label="Horário"
            options={[...TIMES.map(([name, value]) => ({ value, label: `${name} ${value}` })), { value: "outro", label: "Outro" }]}
            value={otherTime ? "outro" : time}
            onChange={pickTime}
          />
          {otherTime && (
            <Input type="time" aria-label="Escolha o horário" value={time} onChange={(e) => setTime(e.target.value)} className={`${inputClass} mt-2`} />
          )}
        </div>

        <Chips label="Repetir" options={REPEATS} value={repeat} onChange={setRepeat} />

        <Button type="submit" className={primaryButtonClass}>
          <CalendarCheck className="mr-2 h-5 w-5" aria-hidden="true" /> Agendar
        </Button>
      </form>
    </FormPopup>
  );
};

export default NewTask;
