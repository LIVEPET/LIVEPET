import { useEffect, useState } from "react";
import { Link, Outlet, useSearchParams } from "react-router-dom";
import { ArrowLeft, PawPrint, Plus } from "lucide-react";
import { toast } from "sonner";
import PetSelector from "@/components/pets/PetSelector";
import ActivityIdeas from "@/components/tasks/ActivityIdeas";
import TaskCalendar from "@/components/tasks/TaskCalendar";
import TaskItem from "@/components/tasks/TaskItem";
import {
  ALL_PETS,
  STORAGE_KEY,
  dayLabel,
  isDate,
  isDone,
  loadTasks,
  longDate,
  tasksOn,
  todayISO,
} from "@/components/tasks/taskData";
import { Button } from "@/components/ui/button";
import { getPetPhoto } from "@/lib/petPlaceholder";
import { readUserJSON, writeUserJSON } from "@/lib/userStorage";
import { getStoredUser, petsService } from "@/services/api";

// Rotina dos pets: calendário, tarefas do dia e ideias para fazer junto.
const Tasks = () => {
  const [params, setParams] = useSearchParams();
  const [tasks, setTasks] = useState(() => loadTasks(readUserJSON(STORAGE_KEY, [])));
  const [pets, setPets] = useState([]);
  const [reminding, setReminding] = useState(() => params.get("novo"));

  useEffect(() => {
    writeUserJSON(STORAGE_KEY, tasks);
  }, [tasks]);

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

  // A janela "Nova tarefa" grava no aparelho: relê a lista e abre o lembrete da nova.
  const onSaved = (id) => {
    setTasks(loadTasks(readUserJSON(STORAGE_KEY, [])));
    setReminding(id);
  };

  const today = todayISO();
  const day = isDate(params.get("dia")) ? params.get("dia") : today;
  const pet = pets.find((p) => p.nome === params.get("pet")) || null;

  const update = (changes) => {
    const next = new URLSearchParams(params);
    next.delete("novo");
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next, { replace: true });
  };

  // Ao escolher um pet, as tarefas "de todos" continuam valendo para ele.
  const mine = pet ? tasks.filter((t) => t.petName === pet.nome || t.petName === ALL_PETS) : tasks;
  const list = tasksOn(mine, day);
  const done = list.filter((t) => isDone(t, day)).length;

  const toggle = (task) => {
    const wasDone = isDone(task, day);
    setTasks((prev) =>
      prev.map((t) =>
        t.id === task.id
          ? { ...t, doneDates: wasDone ? t.doneDates.filter((d) => d !== day) : [...t.doneDates, day] }
          : t,
      ),
    );
    if (!wasDone && done + 1 === list.length) toast.success("Dia completo!", { description: "Seu pet agradece." });
  };

  const remove = (task) => {
    setTasks((prev) => prev.filter((t) => t.id !== task.id));
    toast(task.repeat === "none" ? "Tarefa excluída" : "Tarefa excluída de todos os dias", {
      action: { label: "Desfazer", onClick: () => setTasks((prev) => [...prev, task]) },
    });
  };

  const newLink = (activity) => {
    const q = new URLSearchParams();
    if (activity) q.set("atividade", activity);
    if (pet) q.set("pet", pet.nome);
    if (day > today) q.set("dia", day);
    return `/tasks/nova${q.size ? `?${q}` : ""}`;
  };

  return (
    <main className="min-h-screen bg-background pb-12">
      <div className="container max-w-5xl px-3 pt-3 sm:px-8 sm:pt-4">
        <PetSelector
          pets={pets.map((p) => ({ id: p.id, name: p.nome, img: getPetPhoto(p.foto_url), vaccines: [] }))}
          selectedId={pet?.id ?? null}
          onSelect={(id) => update({ pet: pets.find((p) => p.id === id)?.nome })}
          title="Tarefas"
          subtitle="O que vocês vão fazer juntos?"
          canAdd={false}
          allLabel="Todos"
          eyebrow={
            <Link to="/pets" className="-ml-1 inline-flex min-h-[44px] items-center gap-1.5 px-1 text-sm font-bold underline-offset-4 hover:underline">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Meus pets
            </Link>
          }
        />

        <div className="relative -mt-8 space-y-3 px-1 sm:-mt-10 sm:px-4">
          <div className="grid gap-3 lg:grid-cols-[360px_minmax(0,1fr)] lg:items-start">
            <TaskCalendar tasks={mine} selected={day} today={today} onSelect={(d) => update({ dia: d === today ? "" : d })} />

            <section aria-labelledby="dia-titulo" className="rounded-3xl border border-border bg-card p-4 shadow-card sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 id="dia-titulo" className="font-display text-2xl font-extrabold text-foreground">{dayLabel(day)}</h2>
                  <p className="text-sm text-muted-foreground">{longDate(day)}</p>
                </div>
                <Button asChild className="h-11 rounded-full gradient-primary px-5 text-primary-foreground">
                  <Link to={newLink()}>
                    <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" /> Nova tarefa
                  </Link>
                </Button>
              </div>

              {list.length === 0 ? (
                <p className="mt-3 rounded-2xl border border-dashed border-border p-5 text-center text-sm text-muted-foreground">
                  Dia livre. Escolha uma ideia aqui embaixo ou crie uma tarefa.
                </p>
              ) : (
                <>
                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="flex flex-wrap gap-1" aria-hidden="true">
                      {list.map((t, i) => (
                        <PawPrint
                          key={t.id}
                          className={`h-6 w-6 rotate-12 transition-colors ${i < done ? "fill-[hsl(var(--accent-yellow))] text-[hsl(var(--accent-yellow))]" : "text-border"}`}
                        />
                      ))}
                    </span>
                    <p className="text-sm font-bold text-foreground">
                      {done === list.length ? "Dia completo!" : `${done} de ${list.length} ${done === 1 ? "feita" : "feitas"}`}
                    </p>
                  </div>
                  <ul className="mt-3 space-y-2">
                    {list.map((t) => (
                      <TaskItem
                        key={t.id}
                        task={t}
                        day={day}
                        done={isDone(t, day)}
                        canCheck={day <= today}
                        phone={getStoredUser()?.telefone}
                        open={reminding === t.id}
                        highlight={params.get("novo") === t.id}
                        onToggle={toggle}
                        onRemind={setReminding}
                        onDelete={remove}
                      />
                    ))}
                  </ul>
                </>
              )}
            </section>
          </div>

          <ActivityIdeas key={pet?.id ?? "todos"} pet={pet} linkFor={newLink} />
        </div>
      </div>
      <Outlet context={{ onSaved }} />
    </main>
  );
};

export default Tasks;
