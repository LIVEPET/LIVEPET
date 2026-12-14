import { useState } from "react";
import { ClipboardList, Download, HeartPulse, PawPrint, Pill, Scissors, ShieldAlert, Stethoscope, Syringe } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toBR } from "./healthData";

const ICONS = {
  vacina: Syringe,
  consulta: Stethoscope,
  exame: HeartPulse,
  medicacao: Pill,
  procedimento: Scissors,
  alergia: ShieldAlert,
};

const PAGE = 10;

// Linha do tempo única: cada passo da saúde do pet, do mais novo para o mais antigo.
const HistoryTimeline = ({ petName, entries, onDownload }) => {
  const [shown, setShown] = useState(PAGE);

  return (
    <section id="historico" aria-labelledby="historico-titulo" className="scroll-mt-24 rounded-3xl border border-border bg-card p-4 shadow-card sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="historico-titulo" className="flex items-center gap-2 font-display text-lg font-extrabold text-foreground">
          <ClipboardList className="h-5 w-5 text-primary" aria-hidden="true" /> Histórico médico
        </h2>
        {entries.length > 0 && (
          <Button type="button" variant="outline" className="min-h-[44px] rounded-full" onClick={onDownload}>
            <Download className="mr-1.5 h-4 w-4" aria-hidden="true" /> Baixar PDF
          </Button>
        )}
      </div>

      {entries.length === 0 ? (
        <div className="mt-3 rounded-2xl border-2 border-dashed border-border px-4 py-8 text-center">
          <PawPrint className="mx-auto h-8 w-8 text-primary" aria-hidden="true" />
          <p className="mt-2 font-bold text-foreground">Nenhum registro de {petName} ainda</p>
          <p className="mt-1 text-sm text-muted-foreground">Os atendimentos aparecem aqui quando a clínica ligada os conclui.</p>
        </div>
      ) : (
        <ol className="mt-4">
          {entries.slice(0, shown).map((entry) => {
            const Icon = ICONS[entry.kind];
            return (
              <li key={entry.key} className="relative flex gap-3 pb-5 before:absolute before:bottom-0 before:left-[19px] before:top-10 before:w-0.5 before:bg-primary/20 last:pb-0 last:before:hidden">
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${entry.fromClinic ? "bg-primary text-primary-foreground" : "bg-primary-soft text-primary"}`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-muted-foreground">{toBR(entry.day)}</p>
                  <h3 className="break-words font-display text-base font-extrabold text-foreground">{entry.title}</h3>
                  {entry.source && <p className="text-sm font-semibold text-primary">{entry.source}</p>}
                  {entry.lines.map((line, i) => (
                    <p key={i} className="break-words text-sm text-muted-foreground">{line}</p>
                  ))}
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {entries.length > shown && (
        <Button type="button" variant="ghost" className="mt-3 min-h-[44px] w-full" onClick={() => setShown(shown + PAGE)}>
          Ver registros mais antigos
        </Button>
      )}
    </section>
  );
};

export default HistoryTimeline;
