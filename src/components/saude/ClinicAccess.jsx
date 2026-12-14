import { Link } from "react-router-dom";
import { Check, Copy, Stethoscope } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

// Quem preenche a saúde do pet: a clínica, depois que o tutor autoriza.
// `requests` é null quando não deu para consultar; aí não afirmamos nada sobre clínicas.
const ClinicAccess = ({ pet, requests, onRespond }) => {
  const mine = (requests || []).filter((r) => r.pet_id === pet.id);
  const pending = mine.filter((r) => r.status === "pendente");
  const linked = [...new Set(mine.filter((r) => r.status === "aprovado").map((r) => r.clinic_name))];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(String(pet.id));
      toast.success("Número copiado.");
    } catch {
      toast.error(`Não deu para copiar. O número é ${pet.id}.`);
    }
  };

  return (
    <section aria-labelledby="clinica-titulo" className="rounded-3xl border border-border bg-card p-4 shadow-card sm:p-5">
      <h2 id="clinica-titulo" className="flex items-center gap-2 font-display text-lg font-extrabold text-foreground">
        <Stethoscope className="h-5 w-5 text-primary" aria-hidden="true" /> Clínica veterinária
      </h2>

      {requests !== null && (
        <p className="mt-1 text-sm text-muted-foreground">
          {linked.length > 0 ? (
            <>
              <span className="font-bold text-foreground">{linked.join(", ")}</span> tem acesso e registra os atendimentos de {pet.nome}.
            </>
          ) : (
            `Nenhuma clínica ligada a ${pet.nome} ainda.`
          )}
        </p>
      )}

      {pending.map((r) => (
        <div key={r.id} className="mt-3 rounded-2xl border-2 border-[hsl(var(--accent-yellow))] p-3">
          <p className="text-sm text-foreground">
            <span className="font-bold">{r.clinic_name}</span> pediu acesso à saúde de {pet.nome}.
          </p>
          {r.mensagem && <p className="mt-1 text-sm text-muted-foreground">“{r.mensagem}”</p>}
          <div className="mt-2 flex flex-wrap gap-2">
            <Button type="button" className="min-h-[44px] rounded-full" onClick={() => onRespond(r.id, "aprovar")}>
              <Check className="mr-1.5 h-4 w-4" aria-hidden="true" /> Autorizar
            </Button>
            <Button type="button" variant="outline" className="min-h-[44px] rounded-full" onClick={() => onRespond(r.id, "recusar")}>
              Recusar
            </Button>
          </div>
        </div>
      ))}

      <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-primary-soft/60 p-3">
        <p className="text-sm text-foreground">
          Número de {pet.nome} para a clínica
          <span className="block font-display text-2xl font-extrabold text-primary">{pet.id}</span>
        </p>
        <Button type="button" variant="outline" className="min-h-[44px] shrink-0 rounded-full" onClick={copy}>
          <Copy className="mr-1.5 h-4 w-4" aria-hidden="true" /> Copiar
        </Button>
      </div>

      <p className="mt-3 text-sm text-muted-foreground">
        É da clínica?{" "}
        <Link to="/clinica/entrar" className="inline-block py-2 font-bold text-primary underline underline-offset-4">
          Entrar na área da clínica
        </Link>
      </p>
    </section>
  );
};

export default ClinicAccess;
