import { useState } from "react";
import { CalendarDays, ChevronDown, Hash, KeyRound, Loader2, PawPrint, Send, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { lineageService, petsService } from "@/services/api";
import { SIDE_LABEL, searchCode, showRegistry } from "./lineageData";

const FIELDS = [
  "registro",
  "pai_nome", "pai_registro", "pai_titulos",
  "mae_nome", "mae_registro", "mae_titulos",
  "avo_pat_m_nome", "avo_pat_m_registro", "avo_pat_f_nome", "avo_pat_f_registro",
  "avo_mat_m_nome", "avo_mat_m_registro", "avo_mat_f_nome", "avo_mat_f_registro",
];

const GRANDPARENTS = [
  ["avo_pat_m", "Avô paterno"],
  ["avo_pat_f", "Avó paterna"],
  ["avo_mat_m", "Avô materno"],
  ["avo_mat_f", "Avó materna"],
];

const NEEDS = [
  [PawPrint, "Nome do pai e da mãe"],
  [Hash, "Número de registro, se tiverem"],
  [CalendarDays, "Data de nascimento"],
  [KeyRound, "Ou o código LivePet deles"],
];

const Field = ({ id, label, ...props }) => (
  <div className="min-w-0 space-y-1">
    <Label htmlFor={id} className="text-xs font-bold text-muted-foreground">{label}</Label>
    <Input id={id} className="h-11 rounded-xl" {...props} />
  </div>
);

const MODE = "min-h-[44px] flex-1 rounded-full px-2 text-sm font-bold";

// Pai ou mãe: digitar o nome ou pedir vínculo com um pet que já está no LivePet.
const ParentCard = ({ side, petId, petName, form, shown, set, linked, onUnlink, onRestore, unlinking, onRequested }) => {
  const [mode, setMode] = useState("type");
  const [code, setCode] = useState("");
  const [found, setFound] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const role = SIDE_LABEL[side];

  const search = async () => {
    if (!code.trim()) return;
    setBusy(true);
    setError("");
    setFound(null);
    try {
      setFound(await lineageService.searchByToken(searchCode(code)));
    } catch (err) {
      setError(err.message || "Não encontramos um pet com esse código.");
    } finally {
      setBusy(false);
    }
  };

  const request = async () => {
    setBusy(true);
    try {
      await lineageService.createRequest({
        filhote_pet_id: petId,
        ascendente_pet_id: found.id,
        tipo_vinculo: side,
        mensagem: `Pedido para informar ${role.toLowerCase()} de ${petName}.`,
      });
      toast.success("Pedido enviado. O vínculo aparece quando o outro tutor aprovar.");
      setFound(null);
      setCode("");
      onRequested();
    } catch (err) {
      toast.error(err.message || "Não foi possível enviar o pedido.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <fieldset className="min-w-0 rounded-2xl border border-border p-3">
      <legend className="px-1 font-display text-base font-extrabold text-foreground">{role}</legend>

      {linked && !unlinking ? (
        <div className="space-y-2">
          <p className="flex items-start gap-2 text-sm">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span className="min-w-0 break-words">
              <strong>{form[`${side}_nome`] || "Pet do LivePet"}</strong>
              <span className="block text-xs text-muted-foreground">
                Vínculo aprovado {showRegistry(form[`${side}_registro`], true)}
              </span>
            </span>
          </p>
          <Button type="button" variant="ghost" className="h-11 rounded-full px-3 text-sm" onClick={onUnlink}>
            Trocar (desfaz o vínculo ao salvar)
          </Button>
        </div>
      ) : (
        <>
          <div role="group" aria-label={`Como informar ${role.toLowerCase()}`} className="mb-2 flex gap-1 rounded-full bg-muted p-1">
            {[["type", "Digitar"], ["code", "Tenho o código"]].map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={mode === value}
                onClick={() => setMode(value)}
                className={`${MODE} ${mode === value ? "bg-card text-primary shadow-sm" : "text-muted-foreground"}`}
              >
                {label}
              </button>
            ))}
          </div>

          {mode === "type" ? (
            <div className="space-y-2">
              <Field id={`${side}_nome`} label={`Nome ${side === "pai" ? "do pai" : "da mãe"}`} value={form[`${side}_nome`]} onChange={set(`${side}_nome`)} maxLength={150} />
              <Field id={`${side}_registro`} label="Registro (opcional)" value={shown(`${side}_registro`)} onChange={set(`${side}_registro`)} maxLength={100} />
              {unlinking && (
                <Button type="button" variant="ghost" className="h-11 rounded-full px-3 text-sm" onClick={onRestore}>
                  Manter o vínculo
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <Label htmlFor={`${side}_codigo`} className="text-xs font-bold text-muted-foreground">
                Código LivePet {side === "pai" ? "do pai" : "da mãe"}
              </Label>
              <div className="flex gap-2">
                <Input
                  id={`${side}_codigo`}
                  className="h-11 min-w-0 rounded-xl"
                  placeholder="LP-"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    search();
                  }}
                />
                <Button type="button" variant="outline" disabled={busy || !code.trim()} className="h-11 rounded-xl" onClick={search}>
                  {busy && !found ? <Loader2 className="h-4 w-4 animate-spin" aria-label="Buscando" /> : "Buscar"}
                </Button>
              </div>
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              {found && (
                <div className="rounded-2xl bg-primary-soft p-3">
                  <p className="break-words text-sm">
                    <strong>{found.nome}</strong>
                    {found.raca ? ` · ${found.raca}` : ""}
                  </p>
                  <Button type="button" disabled={busy} className="mt-2 h-11 w-full rounded-full" onClick={request}>
                    <Send className="mr-1.5 h-4 w-4" aria-hidden="true" /> Pedir autorização
                  </Button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </fieldset>
  );
};

// O pai da página remonta este formulário quando o pet ou a árvore mudam.
const LineageForm = ({ pet, lineage, onSaved, onRequested }) => {
  const initial = Object.fromEntries(FIELDS.map((f) => [f, lineage?.[f] || ""]));
  const [form, setForm] = useState(initial);
  const [birth, setBirth] = useState((pet.data_nascimento || "").split("T")[0]);
  const [unlinking, setUnlinking] = useState({ pai: false, mae: false });
  const [saving, setSaving] = useState(false);

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  // Só o que veio salvo é reescrito como "LP-"; o que a pessoa digita fica como está.
  const shown = (field) => (form[field] === initial[field] ? showRegistry(form[field]) : form[field]);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await lineageService.updateLineage(
        pet.id,
        Object.fromEntries(FIELDS.map((f) => [f, form[f].trim() || null])),
      );
      if (birth !== (pet.data_nascimento || "").split("T")[0]) {
        await petsService.update(pet.id, { data_nascimento: birth || null });
      }
      toast.success("Família salva.");
      await onSaved();
    } catch (err) {
      toast.error(err.message || "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  };

  const parent = (side) => (
    <ParentCard
      side={side}
      petId={pet.id}
      petName={pet.nome}
      form={form}
      shown={shown}
      set={set}
      linked={Boolean(lineage?.[`${side}_pet_id`])}
      unlinking={unlinking[side]}
      onUnlink={() => {
        setUnlinking((u) => ({ ...u, [side]: true }));
        setForm((f) => ({ ...f, [`${side}_nome`]: "", [`${side}_registro`]: "" }));
      }}
      onRestore={() => {
        setUnlinking((u) => ({ ...u, [side]: false }));
        setForm((f) => ({ ...f, [`${side}_nome`]: initial[`${side}_nome`], [`${side}_registro`]: initial[`${side}_registro`] }));
      }}
      onRequested={onRequested}
    />
  );

  return (
    <form onSubmit={submit} className="space-y-3">
      <div>
        <h2 className="font-display text-lg font-extrabold text-foreground">Tenha em mãos</h2>
        <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {NEEDS.map(([Icon, label]) => (
            <li key={label} className="flex flex-col items-center gap-1 rounded-2xl bg-primary-soft px-2 py-3 text-center">
              <Icon className="h-6 w-6 text-primary" aria-hidden="true" />
              <span className="text-xs font-bold text-foreground">{label}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {parent("pai")}
        {parent("mae")}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="nascimento" type="date" label={`Nascimento de ${pet.nome}`} value={birth} onChange={(e) => setBirth(e.target.value)} />
        <Field id="registro" label={`Registro de ${pet.nome} (opcional)`} value={shown("registro")} onChange={set("registro")} maxLength={100} />
      </div>

      <details className="group rounded-2xl border border-border p-3">
        <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-2 text-sm font-extrabold text-foreground">
          Avós e títulos (opcional)
          <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className="space-y-3 pt-2">
          {GRANDPARENTS.map(([key, label]) => (
            <div key={key} className="grid gap-2 sm:grid-cols-2">
              <Field id={`${key}_nome`} label={label} value={form[`${key}_nome`]} onChange={set(`${key}_nome`)} maxLength={150} />
              <Field id={`${key}_registro`} label={`Registro (${label.toLowerCase()})`} value={shown(`${key}_registro`)} onChange={set(`${key}_registro`)} maxLength={100} />
            </div>
          ))}
          <div className="grid gap-2 sm:grid-cols-2">
            <Field id="pai_titulos" label="Títulos do pai" value={form.pai_titulos} onChange={set("pai_titulos")} maxLength={200} />
            <Field id="mae_titulos" label="Títulos da mãe" value={form.mae_titulos} onChange={set("mae_titulos")} maxLength={200} />
          </div>
        </div>
      </details>

      <Button type="submit" disabled={saving} className="h-12 w-full rounded-full text-base font-extrabold">
        {saving ? "Salvando..." : "Salvar família"}
      </Button>
    </form>
  );
};

export default LineageForm;
