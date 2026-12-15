import { useState } from "react";
import { ChevronDown, Loader2, Phone, Plus, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import FormPopup from "@/components/form/FormPopup";
import { InfoTip, PopupField, inputClass, primaryButtonClass } from "@/components/form/fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { petsService } from "@/services/api";
import { formatPhone, onlyDigits } from "@/lib/phone";

const EMPTY = { nome: "", telefone: "" };

// Contatos que só o tutor vê. Não entram no QR Code.
const SupportContacts = ({ pet, onChange }) => {
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(null);
  const contacts = pet.care_contacts || [];

  const set = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    if (!form.nome.trim() || onlyDigits(form.telefone).length < 8) {
      toast.error("Informe o nome e o telefone com DDD.");
      return;
    }
    setBusy(true);
    try {
      const created = await petsService.addCareContact(pet.id, {
        nome: form.nome.trim(),
        funcao: "Contato de apoio",
        categoria: "care",
        telefone: form.telefone.trim(),
      });
      onChange([...contacts, created]);
      setForm(EMPTY);
      setAdding(false);
      toast.success("Contato salvo.");
    } catch (err) {
      toast.error(err.message || "Não foi possível salvar o contato.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id) => {
    setBusy(true);
    try {
      await petsService.deleteCareContact(pet.id, id);
      onChange(contacts.filter((c) => c.id !== id));
      setRemoving(null);
      toast.success("Contato removido.");
    } catch (err) {
      toast.error(err.message || "Não foi possível remover o contato.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-3xl border border-border bg-card shadow-card">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-[56px] w-full items-center gap-3 rounded-3xl px-4 py-3 text-left sm:px-5"
      >
        <Users className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block font-display text-base font-extrabold text-foreground">
            Contatos de apoio{contacts.length ? ` (${contacts.length})` : ""}
          </span>
          <span className="block text-xs text-muted-foreground">Só você vê. Não aparecem no QR Code.</span>
        </span>
        <ChevronDown className={`h-5 w-5 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>

      {open && (
        <div className="space-y-3 border-t border-border p-4 sm:px-5">
          {contacts.length > 0 && (
            <ul className="divide-y divide-border">
              {contacts.map((c) => (
                <li key={c.id} className="flex items-center gap-2 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-foreground">{c.nome}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {[c.funcao, c.telefone].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  {removing === c.id ? (
                    <>
                      <Button type="button" variant="destructive" className="h-11 rounded-full" disabled={busy} onClick={() => remove(c.id)}>
                        Remover
                      </Button>
                      <Button type="button" variant="ghost" className="h-11 rounded-full" onClick={() => setRemoving(null)}>
                        Voltar
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button asChild variant="outline" size="icon" className="h-11 w-11 shrink-0 rounded-full">
                        <a href={`tel:${onlyDigits(c.telefone)}`} aria-label={`Ligar para ${c.nome}`}>
                          <Phone className="h-4 w-4 text-primary" aria-hidden="true" />
                        </a>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-11 w-11 shrink-0 rounded-full"
                        aria-label={`Remover ${c.nome}`}
                        onClick={() => setRemoving(c.id)}
                      >
                        <Trash2 className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                      </Button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}

          <Button type="button" variant="outline" aria-haspopup="dialog" className="h-11 rounded-full" onClick={() => setAdding(true)}>
            <Plus className="mr-1.5 h-4 w-4 text-primary" aria-hidden="true" /> Adicionar contato
          </Button>
        </div>
      )}

      {adding && (
        <FormPopup
          onClose={() => setAdding(false)}
          title="Contato de apoio"
          subtitle={`Quem mais pode buscar ${pet.sexo === "Fêmea" ? "a" : "o"} ${pet.nome}?`}
        >
          <form onSubmit={save} className="space-y-4">
            <PopupField id="apoio-nome" label="Nome">
              <Input
                id="apoio-nome"
                className={inputClass}
                placeholder="Ex.: Vizinha Ana"
                value={form.nome}
                onChange={set("nome")}
                maxLength={150}
              />
            </PopupField>
            <PopupField
              id="apoio-telefone"
              label="Telefone"
              info={<InfoTip label="telefone">Só você vê este contato. Ele não aparece no QR Code.</InfoTip>}
            >
              <Input
                id="apoio-telefone"
                className={inputClass}
                type="tel"
                inputMode="tel"
                placeholder="(62) 90000-0000"
                value={form.telefone}
                onChange={(e) => setForm((prev) => ({ ...prev, telefone: formatPhone(e.target.value) }))}
              />
            </PopupField>
            <Button type="submit" disabled={busy} className={primaryButtonClass}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />} Adicionar
            </Button>
          </form>
        </FormPopup>
      )}
    </section>
  );
};

export default SupportContacts;
