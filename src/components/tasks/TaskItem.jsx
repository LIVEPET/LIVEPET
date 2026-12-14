import { useEffect, useRef } from "react";
import { Bell, CalendarPlus, Check, Download, MessageCircle, Repeat, Trash2 } from "lucide-react";
import { ALL_PETS, REPEATS, downloadIcs, googleCalendarUrl, iconFor, whatsappUrl } from "./taskData";

const OPTION =
  "inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-sm font-bold text-foreground hover:border-primary hover:text-primary";

const TaskItem = ({ task, day, done, canCheck, phone, open, highlight, onToggle, onRemind, onDelete }) => {
  const Icon = iconFor(task);
  const repeat = task.repeat !== "none" && REPEATS.find((r) => r.value === task.repeat)?.label;
  const panel = `lembrete-${task.id}`;
  const ref = useRef(null);

  // A tarefa recém-criada já chega à vista, com o lembrete aberto.
  useEffect(() => {
    if (highlight) ref.current?.scrollIntoView?.({ block: "center" });
  }, [highlight]);

  return (
    <li ref={ref} className={`rounded-2xl border p-2.5 transition-colors ${done ? "border-primary/30 bg-primary-soft/60" : "border-border bg-card"}`}>
      <div className="flex items-center gap-2">
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-label={`${task.label}: ${done ? "feita" : "marcar como feita"}`}
          disabled={!canCheck}
          onClick={() => onToggle(task)}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 transition-transform active:scale-90 disabled:cursor-default ${
            done ? "gradient-primary border-transparent text-primary-foreground" : "border-primary/40 text-primary enabled:hover:bg-primary-soft"
          }`}
        >
          {done ? <Check className="h-5 w-5" aria-hidden="true" /> : <Icon className="h-5 w-5" aria-hidden="true" />}
        </button>

        <div className="min-w-0 flex-1">
          <p className={`break-words font-bold leading-snug ${done ? "text-muted-foreground line-through" : "text-foreground"}`}>{task.label}</p>
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
            <span className="font-bold text-primary">{task.time}</span>
            <span>{task.petName === ALL_PETS ? "Todos os pets" : task.petName}</span>
            {repeat && (
              <span className="inline-flex items-center gap-1">
                <Repeat className="h-3.5 w-3.5" aria-hidden="true" /> {repeat.toLowerCase()}
              </span>
            )}
          </p>
          {task.notes && <p className="break-words text-sm text-muted-foreground">{task.notes}</p>}
        </div>

        <button
          type="button"
          aria-expanded={open}
          aria-controls={panel}
          aria-label={`Lembrete de ${task.label}`}
          onClick={() => onRemind(open ? null : task.id)}
          className={`flex h-11 w-10 shrink-0 items-center justify-center rounded-full ${open ? "bg-primary-soft text-primary" : "text-primary hover:bg-primary-soft"}`}
        >
          <Bell className="h-5 w-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label={`Excluir ${task.label}`}
          onClick={() => onDelete(task)}
          className="flex h-11 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:text-destructive"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {open && (
        <div id={panel} className="mt-2 border-t border-border pt-2">
          <p className="text-sm font-bold text-foreground">Para o celular tocar às {task.time}</p>
          <div className="mt-1.5 flex flex-wrap gap-2">
            <button type="button" className={OPTION} onClick={() => downloadIcs(task, day)}>
              <Download className="h-4 w-4" aria-hidden="true" /> Alarme na agenda
            </button>
            <a className={OPTION} href={googleCalendarUrl(task, day)} target="_blank" rel="noopener noreferrer">
              <CalendarPlus className="h-4 w-4" aria-hidden="true" /> Google Agenda
            </a>
          </div>
          <p className="mt-2.5 text-sm font-bold text-foreground">Para avisar agora por mensagem</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <a className={OPTION} href={whatsappUrl(task, day, phone)} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="h-4 w-4" aria-hidden="true" /> Abrir no WhatsApp
            </a>
            <span className="text-xs text-muted-foreground">O texto já vai pronto; é só enviar.</span>
          </div>
        </div>
      )}
    </li>
  );
};

export default TaskItem;
