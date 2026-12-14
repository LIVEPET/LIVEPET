import { Check, Clock, ExternalLink, Wallet } from "lucide-react";
import { READ_ON, SOURCES } from "./officialData";

export const PriceBox = ({ title, price, table, deadline }) => (
  <section className="rounded-2xl bg-primary-soft p-3">
    <h4 className="flex items-center gap-2 text-sm font-extrabold text-foreground">
      <Wallet className="h-4 w-4 text-primary" aria-hidden="true" /> {title}
    </h4>
    {price.rows.length > 0 ? (
      <dl className="mt-2 grid grid-cols-2 gap-2">
        {price.rows.map(([label, value]) => (
          <div key={label} className="rounded-xl bg-card p-2">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="font-display text-lg font-extrabold text-primary">{value}</dd>
          </div>
        ))}
      </dl>
    ) : (
      <p className="mt-2 text-sm font-bold text-foreground">Valor não publicado: consulte o clube.</p>
    )}
    {price.note && <p className="mt-2 text-xs text-foreground">{price.note}</p>}
    {deadline && (
      <p className="mt-2 flex items-start gap-1.5 text-xs text-foreground">
        <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" /> {deadline}
      </p>
    )}
    <p className="mt-1 text-xs text-muted-foreground">{table}</p>
  </section>
);

// steps: [rótulo, detalhe, "done" | "now" | "off"]
export const Track = ({ steps }) => (
  <ol aria-label="Andamento" className="space-y-0">
    {steps.map(([label, detail, state], i) => (
      <li key={label} className="relative flex gap-3 pb-3 last:pb-0">
        {i < steps.length - 1 && <span className="absolute left-4 top-8 h-full w-0.5 -translate-x-1/2 bg-border" aria-hidden="true" />}
        <span
          className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-extrabold ${
            state === "done"
              ? "bg-primary text-primary-foreground"
              : state === "now"
                ? "border-2 border-primary bg-card text-primary"
                : "border border-border bg-muted text-muted-foreground"
          }`}
          aria-hidden="true"
        >
          {state === "done" ? <Check className="h-4 w-4" /> : i + 1}
        </span>
        <span className="min-w-0 pt-0.5">
          <span className={`block text-sm font-extrabold ${state === "off" ? "text-muted-foreground" : "text-foreground"}`}>{label}</span>
          <span className="block text-xs text-muted-foreground">{detail}</span>
        </span>
      </li>
    ))}
  </ol>
);

export const SourceLinks = ({ ids }) => (
  <details className="rounded-2xl border border-border px-3">
    <summary className="flex min-h-[44px] cursor-pointer items-center text-sm font-extrabold text-foreground">
      Sites oficiais e fontes
    </summary>
    <ul className="space-y-1.5 pb-2">
      {ids.map((id) => (
        <li key={id}>
          <a
            href={SOURCES[id][1]}
            target="_blank"
            rel="noreferrer"
            className="flex min-h-[44px] items-center justify-between gap-2 rounded-2xl border border-border px-3 py-2 text-sm font-bold text-primary hover:bg-primary-soft"
          >
            {SOURCES[id][0]}
            <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
          </a>
        </li>
      ))}
    </ul>
    <p className="pb-3 text-xs text-muted-foreground">Lidas em {READ_ON}. Regras e taxas podem mudar.</p>
  </details>
);
