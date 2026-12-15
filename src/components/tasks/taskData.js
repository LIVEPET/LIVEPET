// Tarefas da rotina: atividades sugeridas, datas e os atalhos de lembrete.
import {
  Bath,
  BedDouble,
  Brush,
  Camera,
  CircleDot,
  Droplets,
  Footprints,
  Gift,
  Grip,
  Heart,
  Package,
  PawPrint,
  Search,
  Sparkles,
  Trash2,
  Utensils,
  Wand2,
} from "lucide-react";

export const STORAGE_KEY = "livepet_routine_tasks_v2";
export const ALL_PETS = "Todos os Pets";

// Só atividades que o dono faz com o pet. Vacina, remédio e consulta ficam com o veterinário.
// `species` vazio vale para qualquer pet.
export const ACTIVITIES = [
  { slug: "passeio", label: "Passeio", hint: "Sair juntos e deixar cheirar o caminho.", icon: Footprints, category: "passeio", species: ["cachorro"] },
  { slug: "bolinha", label: "Buscar a bolinha", hint: "Jogue, espere voltar e comemore.", icon: CircleDot, category: "brincadeira", species: ["cachorro"] },
  { slug: "cabo", label: "Cabo de guerra", hint: "Uma corda, você de um lado, o pet do outro.", icon: Grip, category: "brincadeira", species: ["cachorro"] },
  { slug: "varinha", label: "Brincar de varinha", hint: "Mexa devagar e deixe o pet caçar.", icon: Wand2, category: "brincadeira", species: ["gato"] },
  { slug: "caixa", label: "Caixa para explorar", hint: "Uma caixa de papelão vira esconderijo.", icon: Package, category: "brincadeira", species: ["gato"] },
  { slug: "caca", label: "Caça ao petisco", hint: "Esconda petiscos e deixe o pet procurar.", icon: Search, category: "brincadeira" },
  { slug: "truque", label: "Ensinar um truque", hint: "Sentar, dar a pata ou vir ao chamar.", icon: Sparkles, category: "brincadeira" },
  { slug: "carinho", label: "Hora do carinho", hint: "Celular de lado, só vocês.", icon: Heart, category: "carinho" },
  { slug: "foto", label: "Foto juntos", hint: "Registre um momento de hoje.", icon: Camera, category: "carinho" },
  { slug: "escovar", label: "Escovar o pelo", hint: "Com calma, no ritmo do pet.", icon: Brush, category: "higiene" },
  { slug: "banho", label: "Banho", hint: "Separe a toalha antes de começar.", icon: Bath, category: "higiene", species: ["cachorro"] },
  { slug: "areia", label: "Limpar a caixa de areia", hint: "Caixa limpa, gato contente.", icon: Trash2, category: "higiene", species: ["gato"] },
  { slug: "comida", label: "Servir a comida", hint: "Pote limpo e comida no horário.", icon: Utensils, category: "alimentacao" },
  { slug: "agua", label: "Água fresca", hint: "Trocar a água e lavar o pote.", icon: Droplets, category: "alimentacao" },
  { slug: "caminha", label: "Arrumar a caminha", hint: "Sacudir, limpar e ajeitar o cantinho.", icon: BedDouble, category: "higiene" },
];

// Ícone de tarefas criadas antes ou escritas pela própria pessoa.
const BY_CATEGORY = {
  alimentacao: Utensils,
  passeio: Footprints,
  brincadeira: Gift,
  carinho: Heart,
  higiene: Brush,
};

export const iconFor = (task) =>
  ACTIVITIES.find((a) => a.label === task.label)?.icon || BY_CATEGORY[task.category] || PawPrint;

/** Atividades que combinam com o pet escolhido (sem pet, todas). */
export const activitiesFor = (pet) => {
  if (!pet) return ACTIVITIES;
  const informada = String(pet.especie || "").trim().toLowerCase();
  const especie = informada === "cão" ? "cachorro" : informada;
  return ACTIVITIES.filter((a) => !a.species || a.species.includes(especie));
};

// Datas sempre no fuso do aparelho, no formato "2026-12-14".
export const toISO = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const fromISO = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};
export const todayISO = () => toISO(new Date());
export const addDays = (iso, n) => {
  const d = fromISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
};
export const isDate = (iso) => /^\d{4}-\d{2}-\d{2}$/.test(iso || "") && toISO(fromISO(iso)) === iso;

export const REPEATS = [
  { value: "none", label: "Só nesse dia" },
  { value: "daily", label: "Todo dia" },
  { value: "weekly", label: "Toda semana" },
];

// Tarefas antigas não tinham dia: eram rotina diária.
export const normalizeTask = (t) =>
  t.repeat
    ? { doneDates: [], ...t }
    : { ...t, date: null, repeat: "daily", doneDates: t.done ? [todayISO()] : [], done: false };

export const loadTasks = (saved) => (Array.isArray(saved) ? saved.map(normalizeTask) : []);

export const occursOn = (task, iso) => {
  if (!task.date) return true;
  if (iso < task.date) return false;
  if (task.repeat === "daily") return true;
  if (task.repeat === "weekly") return fromISO(iso).getDay() === fromISO(task.date).getDay();
  return iso === task.date;
};

export const isDone = (task, iso) => task.doneDates.includes(iso);

export const tasksOn = (tasks, iso) =>
  tasks.filter((t) => occursOn(t, iso)).sort((a, b) => String(a.time).localeCompare(String(b.time)));

export const dayLabel = (iso, today = todayISO()) => {
  if (iso === today) return "Hoje";
  if (iso === addDays(today, 1)) return "Amanhã";
  if (iso === addDays(today, -1)) return "Ontem";
  const s = fromISO(iso).toLocaleDateString("pt-BR", { weekday: "long" });
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export const longDate = (iso) =>
  fromISO(iso).toLocaleDateString("pt-BR", { day: "numeric", month: "long" });

const who = (task) => (task.petName && task.petName !== ALL_PETS ? ` com ${task.petName}` : "");

export const reminderText = (task, iso) => {
  const day = dayLabel(iso);
  const when = ["Hoje", "Amanhã", "Ontem"].includes(day) ? day.toLowerCase() : longDate(iso);
  return `Lembrete LivePet 🐾 ${task.label}${who(task)}, ${when} às ${task.time}.`;
};

// Link oficial "clique para conversar": abre o WhatsApp com o texto pronto; a pessoa toca em enviar.
export const whatsappUrl = (task, iso, phone) => {
  let digits = String(phone || "").replace(/\D/g, "");
  if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
  const to = digits.startsWith("55") && (digits.length === 12 || digits.length === 13) ? digits : "";
  return `https://wa.me/${to}?text=${encodeURIComponent(reminderText(task, iso))}`;
};

const stamp = (iso, time) => `${iso.replaceAll("-", "")}T${String(time).replace(":", "")}00`;
const rrule = (task) =>
  task.repeat === "daily" ? "FREQ=DAILY" : task.repeat === "weekly" ? "FREQ=WEEKLY" : "";

const endStamp = (iso, time) => {
  const [h, m] = String(time).split(":").map(Number);
  const d = fromISO(iso);
  d.setHours(h, m + 15);
  return stamp(toISO(d), `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`);
};

export const googleCalendarUrl = (task, iso) => {
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `${task.label}${who(task)}`,
    dates: `${stamp(iso, task.time)}/${endStamp(iso, task.time)}`,
    details: "Tarefa criada na LivePet.",
  });
  if (rrule(task)) params.set("recur", `RRULE:${rrule(task)}`);
  return `https://calendar.google.com/calendar/render?${params}`;
};

const escapeIcs = (s) => String(s).replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");

// Arquivo de agenda com alarme na hora marcada: o próprio celular avisa, sem e-mail.
export const icsFor = (task, iso) => {
  const title = escapeIcs(`${task.label}${who(task)}`);
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//LivePet//Tarefas//PT-BR",
    "BEGIN:VEVENT",
    `UID:${task.id}@livepet`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
    `DTSTART:${stamp(iso, task.time)}`,
    "DURATION:PT15M",
    ...(rrule(task) ? [`RRULE:${rrule(task)}`] : []),
    `SUMMARY:${title}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "TRIGGER:PT0M",
    `DESCRIPTION:${title}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
};

export const downloadIcs = (task, iso) => {
  const url = URL.createObjectURL(new Blob([icsFor(task, iso)], { type: "text/calendar;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "lembrete-livepet.ics";
  a.click();
  URL.revokeObjectURL(url);
};
