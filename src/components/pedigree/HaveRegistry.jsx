import { useState } from "react";
import { FileText, QrCode } from "lucide-react";
import { toast } from "sonner";
import FormPopup from "@/components/form/FormPopup";
import { Chips, PopupField, inputClass, primaryButtonClass } from "@/components/form/fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { lineageService } from "@/services/api";
import { showRegistry } from "./lineageData";
import { ENTITIES, priceFor } from "./officialData";
import { PriceBox, SourceLinks, Track } from "./officialUi";

// "CBKC 12345" volta para órgão + número. Um registro salvo sem o órgão fica em "Outro".
const split = (saved, names) => {
  const name = names.find((n) => saved.startsWith(`${n} `));
  return name ? [name, saved.slice(name.length + 1)] : [saved ? "Outro" : names[0], saved];
};

// Quem já tem o documento guarda o número e vê como pedir 2ª via ou trocar o dono.
const HaveRegistry = ({ pet, lineage, species, onSaved }) => {
  const entities = ENTITIES[species];
  const names = [...entities.map((e) => e.name), "Outro"];
  const saved = showRegistry(lineage?.registro);
  const [initialName, initialNumber] = split(saved, names);
  const [name, setName] = useState(initialName);
  const [number, setNumber] = useState(initialNumber);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  const entity = entities.find((e) => e.name === name);

  const submit = async (e) => {
    e.preventDefault();
    if (!number.trim()) return;
    setSaving(true);
    try {
      const registro = name === "Outro" ? number.trim() : `${name} ${number.trim()}`;
      await lineageService.updateLineage(pet.id, { registro: registro.slice(0, 100) });
      toast.success("Número guardado.");
      setOpen(false);
      await onSaved();
    } catch (err) {
      toast.error(err.message || "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <h3 className="font-display text-lg font-extrabold text-foreground">Guardar o pedigree de {pet.nome}</h3>
        <Button type="button" aria-haspopup="dialog" className={primaryButtonClass} onClick={() => setOpen(true)}>
          {saved ? "Trocar o número" : "Informar o número"}
        </Button>
      </div>

      {open && (
        <FormPopup onClose={() => setOpen(false)} title="Já tem registro?" subtitle="Copie como está no documento.">
          <form onSubmit={submit} className="space-y-4">
            <Chips label="Quem emitiu" options={names} value={name} onChange={setName} />
            <PopupField id="meu_registro" label="Número do registro">
              <Input
                id="meu_registro"
                className={inputClass}
                placeholder="Como no documento"
                value={number}
                onChange={(e) => setNumber(e.target.value)}
                maxLength={80}
              />
            </PopupField>
            <p className="rounded-2xl bg-primary-soft p-3 text-xs text-secondary-foreground">
              O LivePet guarda o número informado por você. Não é um pedigree oficial.
            </p>
            <Button type="submit" disabled={saving || !number.trim()} className={primaryButtonClass}>
              {saving ? "Salvando..." : "Salvar"}
            </Button>
          </form>
        </FormPopup>
      )}

      <Track
        steps={[
          ["Número guardado", saved ? `${saved} · informado por você` : "Ainda não informado", saved ? "done" : "now"],
          ["Validação pelo órgão no LivePet", "Ainda não disponível. Não conferimos documentos.", "off"],
          ["Certificado para imprimir", "Peça ao órgão que emitiu", "off"],
        ]}
      />

      <section className="grid grid-cols-2 gap-2" aria-label="Onde ver o pedigree">
        <div className="rounded-2xl border border-border p-3">
          <FileText className="h-6 w-6 text-primary" aria-hidden="true" />
          <p className="mt-1 text-sm font-extrabold text-foreground">No documento</p>
          <p className="text-xs text-muted-foreground">
            {species === "cat" ? "Registro, raça, criador e quatro gerações" : "Pais, criador, canil e árvore até a 3ª geração"}
          </p>
        </div>
        {species === "dog" && (
          <div className="rounded-2xl border border-border p-3">
            <QrCode className="h-6 w-6 text-primary" aria-hidden="true" />
            <p className="mt-1 text-sm font-extrabold text-foreground">Pedigree digital CBKC</p>
            <p className="text-xs text-muted-foreground">Aponte a câmera para o QR Code do documento</p>
          </div>
        )}
      </section>

      {entity && (
        <>
          <PriceBox title="2ª via do pedigree" price={priceFor(entity.id, "via")} table={entity.table} />
          <PriceBox title="Trocar o dono no documento" price={priceFor(entity.id, "transferencia")} table={entity.table} />
          <SourceLinks ids={species === "dog" && entity.id === "cbkc" ? [...entity.sources, "cbkcDigital"] : entity.sources} />
        </>
      )}
    </div>
  );
};

export default HaveRegistry;
