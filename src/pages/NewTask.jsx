import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, CalendarCheck, Pencil } from "lucide-react";
import { toast } from "sonner";

import PetSelector from "@/components/pets/PetSelector";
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
import { Label } from "@/components/ui/label";
import { getPetPhoto } from "@/lib/petPlaceholder";
import { readUserJSON, writeUserJSON } from "@/lib/userStorage";
import { petsService } from "@/services/api";

const OTHER = "outra";
const TIMES = [
  ["Manhã", "08:00"],
  ["Almoço", "12:00"],
  ["Tarde", "17:00"],
  ["Noite", "20:00"],
];
const CHIP =
  "min-h-[44px] rounded-full border px-4 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";
const chip = (on) =>
  `${CHIP} ${on ? "gradient-primary border-transparent text-primary-foreground" : "border-border text-foreground hover:border-primary"}`;

// Três escolhas e pronto: o que, quando e para qual pet.
const NewTask = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const today = todayISO();

  const [pets, setPets] = useState([]);
  const [petName, setPetName] = useState(params.get("pet") || ALL_PETS);
  const [slug, setSlug] = useState(() => ACTIVITIES.find((a) => a.slug === params.get("atividade"))?.slug || "");
  const [custom, setCustom] = useState("");
  const [date, setDate] = useState(() => (isDate(params.get("dia")) ? params.get("dia") : today));
  const [time, setTime] = useState("08:00");
  const [repeat, setRepeat] = useState("none");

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

    toast.success("Tarefa salva neste aparelho.", { description: "Agora escolha como quer ser lembrado." });

    const q = new URLSearchParams({ novo: task.id });
    if (date !== today) q.set("dia", date);
    if (params.get("pet") && pet) q.set("pet", pet.nome);
    navigate(`/tasks?${q}`);
  };

  return (
    <main className="min-h-screen bg-background pb-12">
      <div className="container max-w-3xl px-3 pt-3 sm:px-8 sm:pt-4">
        <PetSelector
          pets={pets.map((p) => ({ id: p.id, name: p.nome, img: getPetPhoto(p.foto_url), vaccines: [] }))}
          selectedId={pet?.id ?? null}
          onSelect={(id) => setPetName(pets.find((p) => p.id === id)?.nome || ALL_PETS)}
          title="Nova tarefa"
          subtitle="Para quem é?"
          canAdd={false}
          allLabel="Todos"
          eyebrow={
            <Link to="/tasks" className="-ml-1 inline-flex min-h-[44px] items-center gap-1.5 px-1 text-sm font-bold underline-offset-4 hover:underline">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Voltar para tarefas
            </Link>
          }
        />

        <form
          onSubmit={handleSubmit}
          noValidate
          className="relative -mt-8 mx-1 space-y-5 rounded-3xl border border-border bg-card p-4 shadow-card sm:-mt-10 sm:mx-4 sm:p-6"
        >
          <fieldset>
            <legend className="font-display text-lg font-extrabold text-foreground">O que vocês vão fazer?</legend>
            <div className="mt-2 grid grid-cols-3 gap-2 min-[360px]:grid-cols-4 sm:grid-cols-5">
              {[...activities, { slug: OTHER, label: "Outra", icon: Pencil }].map(({ slug: value, label, icon: Icon }) => (
                <label
                  key={value}
                  className={`flex min-h-[72px] cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border p-1.5 text-center text-xs font-bold leading-tight transition-all focus-within:ring-2 focus-within:ring-primary ${
                    slug === value
                      ? "gradient-primary border-transparent text-primary-foreground"
                      : "border-border text-foreground hover:border-primary"
                  }`}
                >
                  <input type="radio" name="atividade" value={value} checked={slug === value} onChange={() => setSlug(value)} className="sr-only" />
                  <Icon className="h-6 w-6" aria-hidden="true" />
                  {label}
                </label>
              ))}
            </div>
            {chosen && <p className="mt-2 text-sm text-muted-foreground">{chosen.hint}</p>}
            {slug === OTHER && (
              <div className="mt-3 space-y-1.5">
                <Label htmlFor="taskTitle">Nome da atividade</Label>
                <Input id="taskTitle" autoFocus maxLength={60} placeholder="Ex: Brincar no quintal" value={custom} onChange={(e) => setCustom(e.target.value)} />
                <p className="text-xs text-muted-foreground">Vacinas, remédios e consultas quem registra é o veterinário.</p>
              </div>
            )}
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="font-display text-lg font-extrabold text-foreground">Quando?</legend>
            <div className="grid grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-2 sm:flex">
              <button type="button" aria-pressed={date === today} className={chip(date === today)} onClick={() => setDate(today)}>Hoje</button>
              <button type="button" aria-pressed={date === addDays(today, 1)} className={chip(date === addDays(today, 1))} onClick={() => setDate(addDays(today, 1))}>Amanhã</button>
              <Input type="date" aria-label="Dia" min={today} value={date} onChange={(e) => setDate(e.target.value)} className="col-span-3 h-11 min-w-0 rounded-full px-3 min-[400px]:col-span-1 sm:w-auto" />
            </div>
            <div className="grid grid-cols-4 gap-2 sm:flex">
              {TIMES.map(([name, value]) => (
                <button key={value} type="button" aria-pressed={time === value} className={`${chip(time === value)} flex flex-col items-center justify-center !px-1 py-1 leading-tight sm:!px-4`} onClick={() => setTime(value)}>
                  <span>{name}</span> <span className="text-xs font-semibold">{value}</span>
                </button>
              ))}
              <Label className="col-span-4 flex items-center gap-2 text-sm text-muted-foreground">
                Outro horário
                <Input type="time" aria-label="Horário" value={time} onChange={(e) => setTime(e.target.value)} className="h-11 w-auto rounded-full" />
              </Label>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:flex" role="group" aria-label="Repetir">
              {REPEATS.map((r) => (
                <button key={r.value} type="button" aria-pressed={repeat === r.value} className={`${chip(repeat === r.value)} !px-1 sm:!px-4`} onClick={() => setRepeat(r.value)}>
                  {r.label}
                </button>
              ))}
            </div>
          </fieldset>

          <Button type="submit" className="h-12 w-full rounded-full gradient-primary text-base text-primary-foreground">
            <CalendarCheck className="mr-2 h-5 w-5" aria-hidden="true" /> Agendar
          </Button>
        </form>
      </div>
    </main>
  );
};

export default NewTask;
