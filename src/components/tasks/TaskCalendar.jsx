import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, fromISO, isDone, longDate, tasksOn, toISO } from "./taskData";

const WEEKDAYS = ["D", "S", "T", "Q", "Q", "S", "S"];
const ARROW =
  "flex h-11 w-11 items-center justify-center rounded-full text-primary hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

// Semanas inteiras que cobrem o mês do dia escolhido.
const monthWeeks = (iso) => {
  const d = fromISO(iso);
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const last = toISO(new Date(d.getFullYear(), d.getMonth() + 1, 0));
  let cursor = addDays(toISO(first), -first.getDay());
  const weeks = [];
  while (cursor <= last) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(cursor, i)));
    cursor = addDays(cursor, 7);
  }
  return weeks;
};

const shiftMonth = (iso, n) => {
  const d = fromISO(iso);
  const lastDay = new Date(d.getFullYear(), d.getMonth() + n + 1, 0).getDate();
  return toISO(new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), lastDay)));
};

// No celular mostra só a semana escolhida (o mês abre num toque); no computador, o mês todo.
const TaskCalendar = ({ tasks, selected, today, onSelect }) => {
  const [open, setOpen] = useState(false);
  const month = selected.slice(0, 7);
  const title = fromISO(selected).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

  return (
    <section aria-label="Calendário" className="rounded-3xl border border-border bg-card p-3 shadow-card sm:p-4">
      <div className="flex items-center justify-between">
        <button type="button" className={ARROW} aria-label="Mês anterior" onClick={() => onSelect(shiftMonth(selected, -1))}>
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>
        <h2 className="font-display text-lg font-extrabold capitalize text-foreground">{title.replace(" de ", " ")}</h2>
        <button type="button" className={ARROW} aria-label="Próximo mês" onClick={() => onSelect(shiftMonth(selected, 1))}>
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="grid grid-cols-7 text-center text-xs font-bold text-muted-foreground" aria-hidden="true">
        {WEEKDAYS.map((w, i) => <span key={i}>{w}</span>)}
      </div>

      {monthWeeks(selected).map((week) => (
        <div key={week[0]} className={`mt-1 grid-cols-7 ${open || week.includes(selected) ? "grid" : "hidden lg:grid"}`}>
          {week.map((day) => {
            const list = tasksOn(tasks, day);
            const left = list.filter((t) => !isDone(t, day)).length;
            const active = day === selected;
            return (
              <button
                key={day}
                type="button"
                aria-pressed={active}
                aria-current={day === today ? "date" : undefined}
                aria-label={`${longDate(day)}${list.length ? `, ${list.length} ${list.length === 1 ? "tarefa" : "tarefas"}` : ""}`}
                onClick={() => onSelect(day)}
                className={`mx-auto flex h-11 w-11 max-w-full flex-col items-center justify-center rounded-2xl text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  active
                    ? "gradient-primary text-primary-foreground"
                    : day === today
                      ? "bg-primary-soft text-primary"
                      : day.startsWith(month)
                        ? "text-foreground hover:bg-primary-soft"
                        : "text-muted-foreground/60 hover:bg-primary-soft dark:text-muted-foreground/80"
                }`}
              >
                {fromISO(day).getDate()}
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${
                    !list.length ? "bg-transparent" : !left ? (active ? "bg-white" : "bg-primary") : "bg-[hsl(var(--accent-yellow))]"
                  }`}
                />
              </button>
            );
          })}
        </div>
      ))}

      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="mt-1 min-h-[44px] w-full rounded-full text-sm font-bold text-primary hover:bg-primary-soft lg:hidden"
      >
        {open ? "Mostrar só a semana" : "Ver o mês inteiro"}
      </button>
    </section>
  );
};

export default TaskCalendar;
