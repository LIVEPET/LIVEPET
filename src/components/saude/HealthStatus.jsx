import { CalendarCheck, ShieldAlert, Syringe, Weight } from "lucide-react";
import { textoPrazo } from "@/lib/vacinas";
import { formatarPeso } from "@/lib/petCard";
import { healthFacts, toBR, vaccineSituation } from "./healthData";

const TONES = {
  red: { box: "border-red-600 bg-red-50 dark:bg-red-950/40", icon: "bg-red-700 text-white" },
  orange: { box: "border-orange-600 bg-orange-50 dark:bg-orange-950/40", icon: "bg-orange-700 text-white" },
  green: { box: "border-primary/40 bg-primary-soft/50", icon: "bg-primary text-primary-foreground" },
  plain: { box: "border-border bg-card", icon: "bg-primary-soft text-primary" },
};

const Item = ({ icon: Icon, label, value, note, tone = "plain" }) => (
  <li className={`flex flex-col gap-1 rounded-2xl border-2 p-3 sm:p-3.5 ${TONES[tone].box}`}>
    <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${TONES[tone].icon}`}>
      <Icon className="h-5 w-5" aria-hidden="true" />
    </span>
    <span className="text-sm font-semibold text-muted-foreground">{label}</span>
    <span className="break-words font-display text-base font-extrabold leading-tight text-foreground sm:text-lg">{value}</span>
    {note && <span className="break-words text-sm leading-snug text-muted-foreground">{note}</span>}
  </li>
);

const vaccineItem = (vaccines) => {
  const { total, overdue, next } = vaccineSituation(vaccines);
  if (!total) return { value: "Nenhuma registrada" };
  if (overdue.length) {
    return {
      tone: "red",
      value: overdue.length === 1 ? "1 reforço atrasado" : `${overdue.length} reforços atrasados`,
      note: overdue.map((v) => `${v.name}: ${textoPrazo(v.dias)}`).join(" · "),
    };
  }
  if (!next) return { value: "Sem reforço marcado" };
  if (next.dias <= 14) return { tone: "orange", value: "Reforço chegando", note: `${next.name}: ${textoPrazo(next.dias)}` };
  return { tone: "green", value: "Reforços em dia", note: `Próximo: ${next.name} em ${toBR(next.date)}` };
};

// Como o pet está hoje, em quatro respostas curtas.
const HealthStatus = ({ pet }) => {
  const { allergies, visit, weight } = healthFacts(pet);
  return (
    <ul className="mt-3 grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
      <Item icon={Syringe} label="Vacinas" {...vaccineItem(pet.vaccines)} />
      <Item
        icon={ShieldAlert}
        label="Alergias"
        tone={allergies.length ? "orange" : "plain"}
        value={allergies.length ? allergies.join("; ") : "Nenhuma registrada"}
      />
      <Item icon={CalendarCheck} label="Última consulta" value={visit ? toBR(visit.day) : "Nenhuma registrada"} note={visit?.source} />
      <Item
        icon={Weight}
        label="Peso"
        value={weight ? formatarPeso(weight.value) : "Não informado"}
        note={weight?.day && `Anotado em ${toBR(weight.day)}`}
      />
    </ul>
  );
};

export default HealthStatus;
