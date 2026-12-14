import { useState } from "react";
import {
  Award,
  Building2,
  CalendarDays,
  Cat,
  ClipboardCheck,
  Cpu,
  Dog,
  ExternalLink,
  FileText,
  PawPrint,
  QrCode,
  Users,
} from "lucide-react";

// Tudo aqui vem das páginas listadas em SOURCES. Ao mudar o texto, releia a fonte e atualize a data.
const READ_ON = "14/12/2026";

const SOURCES = {
  dog: [
    ["Perguntas sobre pedigree (CBKC)", "https://cbkc.org/faqs"],
    ["Cão de raça sem pedigree: o que fazer (CBKC)", "https://cbkc.org/noticias/ler/tenho_um_cao_de_raca_e_ele_nao_tem_pedigree_o_que_fazer"],
    ["Ficha de registro da ninhada (CBKC)", "https://cbkc.org/application/views/docs/forms/forms-mapa_ninhadas.pdf"],
    ["Regulamento de criação (CBKC)", "https://cbkc.org/application/views/docs/regulamentos/regulamentos_10.pdf"],
    ["Pedigree digital com QR Code (CBKC)", "https://cbkc.org/cbkc/pedigreedigital"],
    ["Achar um Kennel Club (CBKC)", "https://cbkc.org/clubes"],
  ],
  cat: [
    ["Clubes filiados (Federação Felina Brasileira)", "https://www.fifebrasil.com.br/clubes-afiliados"],
    ["Regras de criação e registro (FIFe, em português)", "https://www.fifebrasil.com.br/regras-fife"],
  ],
};

const Flow = ({ title, steps, note }) => (
  <section className="rounded-2xl border border-border p-3">
    <h3 className="font-display text-base font-extrabold text-foreground">{title}</h3>
    <ol className="mt-2 flex items-start">
      {steps.map(([Icon, label], i) => (
        <li key={label} className="relative flex min-w-0 flex-1 flex-col items-center gap-1 px-0.5 text-center">
          {i > 0 && <span className="absolute right-1/2 top-5 h-0.5 w-full bg-primary/25" aria-hidden="true" />}
          <span className="relative flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="text-[11px] font-bold leading-tight text-foreground sm:text-xs">{label}</span>
        </li>
      ))}
    </ol>
    {note && <p className="mt-2 text-xs text-muted-foreground">{note}</p>}
  </section>
);

const Tiles = ({ title, items }) => (
  <section>
    <h3 className="font-display text-base font-extrabold text-foreground">{title}</h3>
    <ul className="mt-2 grid grid-cols-2 gap-2">
      {items.map(([Icon, label, detail]) => (
        <li key={label} className="rounded-2xl bg-primary-soft p-3">
          <Icon className="h-6 w-6 text-primary" aria-hidden="true" />
          <p className="mt-1 text-sm font-extrabold text-foreground">{label}</p>
          <p className="text-xs text-muted-foreground">{detail}</p>
        </li>
      ))}
    </ul>
  </section>
);

const DogGuide = () => (
  <>
    <Flow
      title="Pais com pedigree CBKC"
      steps={[
        [Users, "Pai e mãe com pedigree"],
        [FileText, "Ficha da ninhada"],
        [Building2, "Kennel Club"],
        [Award, "CBKC emite"],
      ]}
      note="Prazos informados pela CBKC: o clube tem até 40 dias para enviar e a CBKC até 30 dias para devolver o documento. Há taxa."
    />
    <Flow
      title="Cão de raça sem documento"
      steps={[
        [Cpu, "Microchip"],
        [Building2, "Kennel Club"],
        [ClipboardCheck, "Avaliação de árbitros"],
        [Award, "Registro Inicial"],
      ]}
      note="Se ele tiver um documento que não é da CBKC, o clube pode analisar para um Registro Secundário."
    />
    <p className="flex items-start gap-2 rounded-2xl bg-muted p-3 text-sm text-foreground">
      <PawPrint className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
      <span>
        <strong>Sem raça definida (SRD):</strong> o pedigree da CBKC é o registro de cães de raça pura. Aqui no
        LivePet você guarda a família dele mesmo assim.
      </span>
    </p>
    <Tiles
      title="O que vai na ficha da ninhada"
      items={[
        [Dog, "Pai e mãe", "Nome, número de registro e microchip"],
        [Users, "Donos", "Dados e assinatura dos donos dos pais"],
        [CalendarDays, "Ninhada", "Data de nascimento e raça"],
        [PawPrint, "Cada filhote", "Nome, sexo, cor e microchip"],
      ]}
    />
    <Tiles
      title="Onde ver o pedigree"
      items={[
        [FileText, "No documento", "Pais, criador, canil e árvore até a 3ª geração"],
        [QrCode, "Pedigree digital", "Aponte a câmera para o QR Code do documento"],
      ]}
    />
  </>
);

const CatGuide = () => (
  <>
    <Flow
      title="Gato com pedigree (FIFe)"
      steps={[
        [Users, "Ser sócio de um clube"],
        [Building2, "Pedir ao clube"],
        [Award, "Clube emite"],
      ]}
      note="O clube só emite pedigree de gatos criados por seus associados ou que pertencem a eles."
    />
    <Flow
      title="Gato sem pedigree"
      steps={[
        [Building2, "Falar com o clube"],
        [ClipboardCheck, "Clube autoriza"],
        [FileText, "Registro inicial (RIEX)"],
      ]}
      note="As regras permitem o registro inicial de gatos com passado desconhecido quando o clube concede a permissão."
    />
    <Tiles
      title="Onde ver o pedigree"
      items={[
        [FileText, "No documento", "Nome, nascimento, sexo, registro, raça, cor e criador"],
        [Users, "Ancestrais", "Quatro gerações da família"],
      ]}
    />
  </>
);

const OfficialGuide = ({ cat = false }) => {
  const [species, setSpecies] = useState(cat ? "cat" : "dog");
  return (
    <div className="space-y-3">
      <div role="group" aria-label="Espécie" className="flex gap-1 rounded-full bg-muted p-1">
        {[["dog", "Cachorro", Dog], ["cat", "Gato", Cat]].map(([value, label, Icon]) => (
          <button
            key={value}
            type="button"
            aria-pressed={species === value}
            onClick={() => setSpecies(value)}
            className={`flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full text-sm font-bold ${species === value ? "bg-card text-primary shadow-sm" : "text-muted-foreground"}`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" /> {label}
          </button>
        ))}
      </div>

      {species === "dog" ? <DogGuide /> : <CatGuide />}

      <section aria-labelledby="fontes-titulo">
        <h3 id="fontes-titulo" className="font-display text-base font-extrabold text-foreground">
          Sites oficiais
        </h3>
        <ul className="mt-2 space-y-1.5">
          {SOURCES[species].map(([label, url]) => (
            <li key={url}>
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                className="flex min-h-[44px] items-center justify-between gap-2 rounded-2xl border border-border px-3 py-2 text-sm font-bold text-primary hover:bg-primary-soft"
              >
                {label}
                <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted-foreground">
          Fontes lidas em {READ_ON}. Regras e taxas podem mudar: confirme com o clube.
        </p>
      </section>
    </div>
  );
};

export default OfficialGuide;
