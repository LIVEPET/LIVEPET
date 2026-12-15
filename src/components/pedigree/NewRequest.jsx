import { useState } from "react";
import { ArrowLeft, ChevronRight, ClipboardCheck, Download, ExternalLink, FileText, PawPrint, Printer, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { showRegistry } from "./lineageData";
import { ENTITIES, SITUATIONS, isMixedBreed, priceFor } from "./officialData";
import { PriceBox, SourceLinks, Track } from "./officialUi";
import RequestSheet from "./RequestSheet";

const STEPS = ["Situação", "Órgão", "Dados", "Pronto"];
const ICONS = { ninhada: Users, inicial: ClipboardCheck, outro: FileText };

const PET_FIELDS = [
  ["nome", "Nome"],
  ["raca", "Raça"],
  ["sexo", "Sexo"],
  ["cor", "Cor"],
  ["nascimento", "Nascimento", "date"],
  ["microchip", "Microchip"],
];
const parentFields = (side) => [
  [`${side}_nome`, "Nome"],
  [`${side}_registro`, "Registro"],
  [`${side}_microchip`, "Microchip"],
];

const groupsFor = (situation) => [
  ["Animal", PET_FIELDS],
  ...(situation === "ninhada"
    ? [["Pai", parentFields("pai")], ["Mãe", parentFields("mae")]]
    : situation === "outro"
      ? [["Documento que você tem", [["doc_entidade", "Quem emitiu"], ["doc_numero", "Número"]]]]
      : []),
];

const printed = (value, type) => (type === "date" && value ? value.split("-").reverse().join("/") : value);

const Choice = ({ icon: Icon, title, detail, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="flex min-h-[64px] w-full items-center gap-3 rounded-2xl border border-border p-3 text-left hover:border-primary hover:bg-primary-soft"
  >
    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
      <Icon className="h-5 w-5" aria-hidden="true" />
    </span>
    <span className="min-w-0 flex-1">
      <span className="block text-sm font-extrabold text-foreground">{title}</span>
      <span className="block text-xs text-muted-foreground">{detail}</span>
    </span>
    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
  </button>
);

// Pedido de pedigree em quatro passos. Os dados digitados aqui servem só para a ficha impressa.
const NewRequest = ({ pet, lineage, species }) => {
  const [step, setStep] = useState(0);
  const [situation, setSituation] = useState(null);
  const [entity, setEntity] = useState(null);
  const [savingPdf, setSavingPdf] = useState(false);
  const [form, setForm] = useState(() => ({
    nome: pet.nome || "",
    raca: pet.raca || "",
    sexo: pet.sexo || "",
    cor: pet.cor || "",
    nascimento: (pet.data_nascimento || "").split("T")[0],
    microchip: pet.microchip || "",
    pai_nome: lineage?.pai_nome || "",
    pai_registro: showRegistry(lineage?.pai_registro),
    mae_nome: lineage?.mae_nome || "",
    mae_registro: showRegistry(lineage?.mae_registro),
  }));

  const chosen = SITUATIONS[species].find((s) => s.id === situation);
  const price = entity ? priceFor(entity.id, situation, form.nascimento) : null;
  const groups = situation ? groupsFor(situation) : [];
  const missing = groups.flatMap(([, fields]) => fields).filter(([key]) => !form[key]?.trim()).length;
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  // O que vai para o papel e para o PDF: só o que está na tela.
  const sheetGroups = groups.map(([title, fields]) => [
    title,
    fields.map(([key, label, type]) => [label, printed(form[key], type) || ""]),
  ]);

  const downloadPdf = async () => {
    setSavingPdf(true);
    try {
      // A biblioteca de PDF só é baixada quando o tutor pede o arquivo.
      const { downloadRequestSheetPdf } = await import("./requestSheetPdf");
      downloadRequestSheetPdf(
        { entity, situation: chosen.title, price, groups: sheetGroups },
        form.nome || pet.nome,
      );
      toast.success("PDF da ficha baixado.");
    } catch {
      toast.error("Não deu para gerar o PDF. Tente de novo ou use Imprimir ficha.");
    } finally {
      setSavingPdf(false);
    }
  };

  return (
    <div className="space-y-3">
      <ol aria-label="Passos" className="grid grid-cols-4 gap-1.5">
        {STEPS.map((label, i) => (
          <li key={label} aria-current={i === step ? "step" : undefined} className="min-w-0">
            <span className={`block h-1.5 rounded-full ${i <= step ? "bg-primary" : "bg-muted"}`} />
            <span className={`mt-1 block text-center text-[11px] font-bold ${i === step ? "text-primary" : "text-muted-foreground"}`}>
              {label}
            </span>
          </li>
        ))}
      </ol>

      {step > 0 && (
        <button type="button" onClick={() => setStep(step - 1)} className="-ml-1 inline-flex min-h-[44px] items-center gap-1 px-1 text-sm font-bold text-primary">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Voltar
        </button>
      )}

      {step === 0 && (
        <>
          <h3 className="font-display text-lg font-extrabold text-foreground">Qual é o caso de {pet.nome}?</h3>
          {species === "dog" && isMixedBreed(pet.raca) && (
            <p className="flex items-start gap-2 rounded-2xl bg-muted p-3 text-sm text-foreground">
              <PawPrint className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <span>
                <strong>Sem raça definida:</strong> o pedigree da CBKC é o registro de cães de raça pura. Guarde a família
                dele na aba Família.
              </span>
            </p>
          )}
          <div className="space-y-2">
            {SITUATIONS[species].map((s) => (
              <Choice
                key={s.id}
                icon={ICONS[s.id]}
                title={s.title}
                detail={s.detail}
                onClick={() => {
                  setSituation(s.id);
                  setStep(1);
                }}
              />
            ))}
          </div>
        </>
      )}

      {step === 1 && (
        <>
          <h3 className="font-display text-lg font-extrabold text-foreground">Quem vai emitir?</h3>
          <div className="space-y-2">
            {ENTITIES[species].map((e) => {
              const { rows } = priceFor(e.id, situation, form.nascimento);
              return (
                <Choice
                  key={e.id}
                  icon={FileText}
                  title={e.name}
                  detail={rows.length ? `${e.hint} · a partir de ${rows[0][1]}` : e.hint}
                  onClick={() => {
                    setEntity(e);
                    setStep(2);
                  }}
                />
              );
            })}
          </div>
        </>
      )}

      {step === 2 && (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            setStep(3);
          }}
        >
          <div>
            <h3 className="font-display text-lg font-extrabold text-foreground">Confira os dados</h3>
            <p className="text-xs text-muted-foreground">
              Já trouxemos o que o LivePet sabe. O que faltar dá para escrever à mão. Nada daqui é salvo.
            </p>
          </div>
          {groups.map(([title, fields]) => (
            <fieldset key={title} className="min-w-0 rounded-2xl border border-border p-3">
              <legend className="px-1 font-display text-base font-extrabold text-foreground">{title}</legend>
              <div className="grid grid-cols-2 gap-2">
                {fields.map(([key, label, type]) => (
                  <div key={key} className="min-w-0 space-y-1">
                    <Label htmlFor={`ficha_${key}`} className="text-xs font-bold text-muted-foreground">{label}</Label>
                    <Input id={`ficha_${key}`} type={type || "text"} className="h-11 rounded-xl" value={form[key] || ""} onChange={set(key)} maxLength={150} />
                  </div>
                ))}
              </div>
            </fieldset>
          ))}
          <Button type="submit" className="h-12 w-full rounded-full text-base font-extrabold">
            Continuar
          </Button>
        </form>
      )}

      {step === 3 && (
        <>
          <div>
            <h3 className="font-display text-lg font-extrabold text-foreground">Ficha de {form.nome || pet.nome} pronta</h3>
            <p className="text-xs text-muted-foreground">
              {chosen.title} · {entity.name}
              {missing > 0 && ` · ${missing === 1 ? "1 campo em branco" : `${missing} campos em branco`}`}
            </p>
          </div>

          <PriceBox title="Quanto custa" price={price} table={entity.table} deadline={entity.deadline} />

          <div className="grid grid-cols-2 gap-2 [&>button]:px-2">
            <Button type="button" onClick={() => window.print()} className="h-12 rounded-full gradient-primary text-base font-bold text-primary-foreground">
              <Printer className="mr-2 h-5 w-5" aria-hidden="true" /> Imprimir ficha
            </Button>
            <Button type="button" variant="outline" onClick={downloadPdf} disabled={savingPdf} className="h-12 rounded-full text-base font-bold">
              <Download className="mr-2 h-5 w-5 text-primary" aria-hidden="true" /> Baixar PDF
            </Button>
            <Button asChild variant="outline" className="col-span-2 h-12 rounded-full text-base font-bold">
              <a href={entity.site[1]} target="_blank" rel="noreferrer">
                {entity.site[0]}
                <ExternalLink className="ml-2 h-4 w-4" aria-hidden="true" />
              </a>
            </Button>
          </div>
          {entity.id === "cbkc" && situation === "ninhada" && (
            <p className="text-xs text-muted-foreground">
              A CBKC usa uma ficha própria, com assinatura dos donos dos pais. A do LivePet ajuda a preencher.
            </p>
          )}

          <Track
            steps={[
              ["Preencher", "Feito aqui no LivePet", "done"],
              ["Entregar ao órgão", "Hoje é você quem leva. O envio automático ainda não existe.", "now"],
              ["Validação", "Feita pelo órgão, fora do LivePet", "off"],
              ["Imprimir o pedigree", "O documento oficial é emitido pelo órgão", "off"],
            ]}
          />
          <RequestSheet
            entity={entity}
            situation={chosen.title}
            price={price}
            groups={sheetGroups}
          />
        </>
      )}

      <SourceLinks
        ids={[
          ...(entity && step > 1 ? entity.sources : [...new Set(ENTITIES[species].flatMap((e) => e.sources))]),
          ...(species === "dog" && entity?.id !== "sobraci"
            ? situation === "ninhada" ? ["cbkcNinhada"] : situation === "inicial" ? ["cbkcSemDoc"] : []
            : []),
        ]}
      />
    </div>
  );
};

export default NewRequest;
