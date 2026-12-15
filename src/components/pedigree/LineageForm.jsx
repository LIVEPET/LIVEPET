import { useState } from "react";
import { Loader2, Send, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { InfoTip, PopupField, inputClass, linkButtonClass, primaryButtonClass } from "@/components/form/fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { lineageService } from "@/services/api";
import { SIDE_LABEL, searchCode, showRegistry } from "./lineageData";

// Só o que a janela mostra. O que não vai no envio (registro do pet, títulos) continua gravado.
const FIELDS = [
  "pai_nome", "pai_registro", "mae_nome", "mae_registro",
  "avo_pat_m_nome", "avo_pat_m_registro", "avo_pat_f_nome", "avo_pat_f_registro",
  "avo_mat_m_nome", "avo_mat_m_registro", "avo_mat_f_nome", "avo_mat_f_registro",
];

const GRANDPARENTS = [
  ["avo_pat_m", "Avô paterno"],
  ["avo_pat_f", "Avó paterna"],
  ["avo_mat_m", "Avô materno"],
  ["avo_mat_f", "Avó materna"],
];

const Field = ({ id, label, hint, info, ...props }) => (
  <PopupField id={id} label={label} hint={hint} info={info} className="min-w-0">
    <Input id={id} className={inputClass} {...props} />
  </PopupField>
);

const REGISTRY_SOURCE = "Resolução CFMV 1.321/2020, art. 3º, VI";

// Pai ou mãe: digitar o nome ou pedir vínculo com um pet que já está no LivePet.
const ParentCard = ({ side, petId, petName, form, shown, set, linked, onUnlink, onRestore, unlinking, onRequested }) => {
  const [mode, setMode] = useState("type");
  const [code, setCode] = useState("");
  const [found, setFound] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const role = SIDE_LABEL[side];
  const de = side === "pai" ? "do pai" : "da mãe";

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
    <fieldset className="min-w-0 space-y-3">
      <legend className="sr-only">{role}</legend>

      {linked && !unlinking ? (
        <div className="rounded-2xl border-2 border-border p-3">
          <p className="flex items-start gap-2 text-sm">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span className="min-w-0 break-words">
              <span className="block text-xs font-bold text-muted-foreground">{role}</span>
              <strong>{form[`${side}_nome`] || "Pet do LivePet"}</strong>
              <span className="block text-xs text-muted-foreground">
                Vínculo aprovado {showRegistry(form[`${side}_registro`], true)}
              </span>
            </span>
          </p>
          <button type="button" className={linkButtonClass} onClick={onUnlink}>
            Trocar (desfaz o vínculo ao salvar)
          </button>
        </div>
      ) : mode === "type" ? (
        <>
          <Field id={`${side}_nome`} label={`Nome ${de}`} placeholder={side === "pai" ? "Ex.: Zeus" : "Ex.: Nina"} value={form[`${side}_nome`]} onChange={set(`${side}_nome`)} maxLength={150} />
          <Field
            id={`${side}_registro`}
            label={`Registro ${de}`}
            hint="opcional"
            info={
              <InfoTip label={`registro ${de}`} source={REGISTRY_SOURCE}>
                O registro genealógico é um dos dados que identificam um animal nos documentos do veterinário.
              </InfoTip>
            }
            placeholder="Número no documento"
            value={shown(`${side}_registro`)}
            onChange={set(`${side}_registro`)}
            maxLength={100}
          />
          <div className="flex flex-wrap gap-x-4">
            <button type="button" className={linkButtonClass} onClick={() => setMode("code")}>
              Tenho o código
            </button>
            {unlinking && (
              <button type="button" className={linkButtonClass} onClick={onRestore}>
                Manter o vínculo
              </button>
            )}
          </div>
        </>
      ) : (
        <div className="space-y-2">
          <Label htmlFor={`${side}_codigo`} className="text-sm font-extrabold text-foreground">
            Código LivePet {de}
          </Label>
          <div className="flex gap-2">
            <Input
              id={`${side}_codigo`}
              className={`${inputClass} min-w-0`}
              placeholder="LP-"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                search();
              }}
            />
            <Button type="button" variant="outline" disabled={busy || !code.trim()} className="h-12 rounded-2xl" onClick={search}>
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
          <button type="button" className={linkButtonClass} onClick={() => setMode("type")}>
            Digitar o nome
          </button>
        </div>
      )}
    </fieldset>
  );
};

// Conteúdo da janela "Pais do pet". A página remonta o formulário quando o pet ou a árvore mudam.
const LineageForm = ({ pet, lineage, onSaved, onRequested }) => {
  const initial = Object.fromEntries(FIELDS.map((f) => [f, lineage?.[f] || ""]));
  const [form, setForm] = useState(initial);
  const [unlinking, setUnlinking] = useState({ pai: false, mae: false });
  const [grandparents, setGrandparents] = useState(() => FIELDS.some((f) => f.startsWith("avo_") && initial[f]));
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
    <form onSubmit={submit} className="space-y-4">
      {parent("pai")}
      {parent("mae")}

      {grandparents ? (
        <div className="space-y-3 border-t border-border pt-3">
          {GRANDPARENTS.map(([key, label]) => (
            <div key={key} className="grid gap-2 sm:grid-cols-2">
              <Field id={`${key}_nome`} label={label} value={form[`${key}_nome`]} onChange={set(`${key}_nome`)} maxLength={150} />
              <Field id={`${key}_registro`} label={`Registro (${label.toLowerCase()})`} value={shown(`${key}_registro`)} onChange={set(`${key}_registro`)} maxLength={100} />
            </div>
          ))}
        </div>
      ) : (
        <button type="button" className={linkButtonClass} onClick={() => setGrandparents(true)}>
          + Adicionar avós
        </button>
      )}

      <Button type="submit" disabled={saving} className={primaryButtonClass}>
        {saving ? "Salvando..." : "Salvar família"}
      </Button>
    </form>
  );
};

export default LineageForm;
