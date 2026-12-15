import { Check, GitBranch, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SIDE_LABEL, firstName } from "./lineageData";

const STATUS_TEXT = { aprovado: "Aprovado", pendente: "Aguardando resposta", recusado: "Recusado", rejeitado: "Recusado" };

const describe = (req) =>
  `${req.ascendente_pet?.nome || req.ascendente_nome || "Pet"} como ${SIDE_LABEL[req.tipo_vinculo]?.toLowerCase() || req.tipo_vinculo} de ${req.filhote_pet?.nome || req.filhote_nome || "pet"}`;

// Pedidos de vínculo entre tutores: só entra na árvore depois do "sim".
const LinkRequests = ({ received, sent, busy, onApprove, onReject }) => {
  const toAnswer = received.filter((r) => r.status === "pendente");
  const waiting = sent.filter((r) => r.status === "pendente");
  const done = [...received, ...sent].filter((r) => r.status !== "pendente");
  if (!toAnswer.length && !waiting.length && !done.length) return null;

  return (
    <section aria-labelledby="pedidos-titulo" className="rounded-3xl border border-border bg-card p-4 shadow-card">
      <h2 id="pedidos-titulo" className="flex items-center gap-2 font-display text-lg font-extrabold text-foreground">
        <GitBranch className="h-5 w-5 text-primary" aria-hidden="true" /> Pedidos de vínculo
      </h2>

      <ul className="mt-2 space-y-2">
        {toAnswer.map((req) => (
          <li key={req.id} className="rounded-2xl border border-amber-300 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-500/10 p-3">
            <p className="text-sm font-bold text-foreground">{describe(req)}</p>
            <p className="text-xs text-muted-foreground">
              Pedido de {firstName(req.solicitante?.nome || req.solicitante_nome) || "outro tutor"}
            </p>
            <div className="mt-2 flex gap-2">
              <Button type="button" disabled={busy} className="h-11 flex-1 rounded-full" onClick={() => onApprove(req.id)}>
                <Check className="mr-1.5 h-4 w-4" aria-hidden="true" /> Aprovar
              </Button>
              <Button type="button" variant="outline" disabled={busy} className="h-11 flex-1 rounded-full" onClick={() => onReject(req.id)}>
                <X className="mr-1.5 h-4 w-4" aria-hidden="true" /> Recusar
              </Button>
            </div>
          </li>
        ))}

        {waiting.map((req) => (
          <li key={req.id} className="flex items-center justify-between gap-2 rounded-2xl border border-border p-3">
            <div className="min-w-0">
              <p className="break-words text-sm font-bold text-foreground">{describe(req)}</p>
              <p className="text-xs text-muted-foreground">Aguardando resposta</p>
            </div>
            <Button type="button" variant="ghost" disabled={busy} className="h-11 shrink-0 rounded-full" onClick={() => onReject(req.id)}>
              Cancelar
            </Button>
          </li>
        ))}
      </ul>

      {done.length > 0 && (
        <details className="mt-2">
          <summary className="flex min-h-[44px] cursor-pointer items-center text-sm font-bold text-primary">
            Respondidos ({done.length})
          </summary>
          <ul className="space-y-1">
            {done.map((req) => (
              <li key={req.id} className="text-sm text-muted-foreground">
                {describe(req)}: <span className="font-bold">{STATUS_TEXT[req.status] || req.status}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
};

export default LinkRequests;
