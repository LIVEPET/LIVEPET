import { Link } from "react-router-dom";
import {
  ArrowRight,
  Clock,
  Dna,
  FileText,
  GitBranch,
  Handshake,
  Info,
  PawPrint,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { SIGNUP_PATH } from "@/lib/navigation";
import ArvoreViva, { Folha, NaArvore, Nome, Parentesco, PlacaDoPet } from "@/components/pedigree/ArvoreViva";

// Página de apresentação do pedigree para quem ainda não entrou na conta.
// Os selos repetem os três estados que a tela de quem está logado já mostra.

const backToPedigree = { from: { pathname: "/pedigree" } };

const uses = [
  { icon: Dna, title: "Guardar a origem", text: "Pai, mãe e avós anotados num lugar só." },
  { icon: GitBranch, title: "Ver a árvore", text: "Três gerações, com o lado do pai e o da mãe." },
  {
    icon: Handshake,
    title: "Confirmar o parentesco",
    text: "Se o pai ou a mãe é de outro tutor, essa pessoa aprova o vínculo.",
  },
];

const steps = [
  { title: "Cadastre seu pet", text: "Crie a conta grátis e adicione o bichinho." },
  {
    title: "Informe pai e mãe",
    text: "Digite os nomes ou use o código do pet no LivePet. Os avós são opcionais.",
  },
  { title: "Veja a árvore", text: "A linhagem aparece organizada, com o selo de cada situação." },
];

const seals = [
  {
    icon: ShieldCheck,
    name: "Vínculo aprovado",
    text: "O tutor do pai ou da mãe confirmou o vínculo no LivePet.",
    seal: "bg-primary text-primary-foreground ring-primary/20",
  },
  {
    icon: Clock,
    name: "Vínculo sob autorização",
    text: "O pedido foi enviado e espera a resposta do outro tutor.",
    seal: "bg-[hsl(var(--accent-yellow))] text-foreground dark:text-[hsl(155_30%_8%)] ring-[hsl(var(--accent-yellow))]/30",
  },
  {
    icon: FileText,
    name: "Registro declaratório",
    text: "Informação preenchida pelo próprio tutor, sem outra confirmação.",
    seal: "bg-warm text-foreground dark:text-[hsl(155_30%_8%)] ring-warm/25",
  },
];

const SignupButton = ({ className = "" }) => (
  <Button
    asChild
    size="lg"
    className={`shine group h-14 w-full rounded-full px-8 text-base font-bold shadow-soft transition-smooth hover:-translate-y-0.5 hover:shadow-glow sm:w-auto ${className}`}
  >
    <Link to={SIGNUP_PATH} state={backToPedigree}>
      Criar conta grátis
      <ArrowRight aria-hidden="true" className="ml-2 h-5 w-5 transition-smooth group-hover:translate-x-1" />
    </Link>
  </Button>
);

// Nomes inventados só para mostrar como a árvore fica (marcada como exemplo na tela).
const familiaExemplo = [
  { lugar: "avo_pat_m", nome: "Apolo", parentesco: "Avô paterno", tom: "pai" },
  { lugar: "avo_pat_f", nome: "Mel", parentesco: "Avó paterna", tom: "pai" },
  { lugar: "avo_mat_m", nome: "Zeus", parentesco: "Avô materno", tom: "mae" },
  { lugar: "avo_mat_f", nome: "Nina", parentesco: "Avó materna", tom: "mae" },
  { lugar: "pai", nome: "Thor", parentesco: "Pai", tom: "pai" },
  { lugar: "mae", nome: "Luna", parentesco: "Mãe", tom: "mae" },
];

const Abertura = () => (
  <section className="container py-4 sm:py-8">
    <div className="superficie-clara relative isolate grid items-center gap-4 overflow-hidden rounded-[2rem] bg-[linear-gradient(150deg,hsl(155_70%_11%),hsl(152_72%_19%)_60%,hsl(150_66%_24%))] px-4 pb-4 pt-8 text-white shadow-card sm:px-8 sm:pt-10 lg:grid-cols-[0.95fr_1.05fr] lg:gap-10 lg:px-12 lg:py-8">
      <PawPrint aria-hidden="true" className="absolute -left-8 -top-8 -z-10 h-40 w-40 rotate-[-24deg] text-white/[0.06]" />

      <div className="flex flex-col items-center gap-5 text-center animate-fade-up lg:items-start lg:text-left">
        <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-bold uppercase tracking-[0.16em]">
          <PawPrint aria-hidden="true" className="h-4 w-4 text-[hsl(var(--accent-yellow))]" />
          Pedigree LivePet
        </span>
        <h1 className="font-display text-4xl font-black leading-[1.05] text-balance sm:text-5xl lg:text-[3.4rem]">
          Toda família tem raízes. <span className="text-[hsl(var(--accent-yellow))]">A do seu pet também.</span>
        </h1>
        <p className="max-w-lg text-base text-white/90 sm:text-lg">
          Anote quem são os pais e os avós e veja cada um virar uma folha na árvore dele.
        </p>
        <div className="flex w-full flex-col items-center gap-3 sm:flex-row sm:justify-center sm:gap-5 lg:justify-start">
          <SignupButton className="bg-white text-primary hover:bg-white" />
          <Link
            to="/login"
            state={backToPedigree}
            className="inline-flex min-h-[44px] items-center text-sm font-semibold text-white underline underline-offset-4 hover:text-[hsl(var(--accent-yellow))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            Já tenho conta
          </Link>
        </div>
      </div>

      <figure className="mx-auto w-full max-w-[560px] lg:max-w-[max(400px,min(560px,calc((100vh-15rem)*0.857)))] rounded-b-3xl rounded-t-[45%] bg-gradient-to-b from-[#fdfbf0] to-[#e6f4dd] px-1 pb-3 pt-4 shadow-glow animate-fade-up dark:from-[#1a3327] dark:to-[#10211a] sm:px-4">
        <ArvoreViva rotulo="Exemplo de árvore genealógica da Amora">
          {familiaExemplo.map((f) => (
            <NaArvore key={f.lugar} lugar={f.lugar}>
              <Folha tom={f.tom}>
                <Parentesco>{f.parentesco}</Parentesco>
                <Nome>{f.nome}</Nome>
              </Folha>
            </NaArvore>
          ))}
          <NaArvore lugar="pet">
            <PlacaDoPet nome="Amora" detalhe="Seu pet" />
          </NaArvore>
        </ArvoreViva>
        <figcaption className="mt-1 text-center text-xs font-bold text-[#3d5347] dark:text-[#b9cec2]">
          Exemplo ilustrativo: os nomes são inventados
        </figcaption>
      </figure>
    </div>
  </section>
);

const SectionTitle = ({ id, children }) => (
  <h2 id={id} className="text-center font-display text-3xl font-bold text-foreground text-balance">
    {children}
  </h2>
);

const TreeNode = ({ name, role, strong = false }) => (
  <div
    className={`min-w-0 rounded-2xl border bg-card px-1.5 py-2 text-center shadow-soft ${
      strong ? "border-primary" : "border-border"
    }`}
  >
    <p className="truncate font-display text-sm font-bold text-foreground">{name}</p>
    <p className="truncate text-[11px] text-muted-foreground">{role}</p>
  </div>
);

/** Traço que liga um nó aos dois de baixo. */
const Branch = () => (
  <div aria-hidden="true" className="flex flex-col items-center">
    <span className="h-3 w-px bg-primary/50" />
    <span className="h-3 w-1/2 rounded-t-lg border-x border-t border-primary/50" />
  </div>
);

const ExampleTree = () => (
  <figure className="rounded-3xl border border-border/70 bg-primary-soft/50 p-4 shadow-card sm:p-6">
    <figcaption className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <span className="rounded-full bg-card px-3 py-1 text-xs font-bold text-muted-foreground">
        Exemplo ilustrativo
      </span>
      <span className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-xs font-bold text-primary-foreground">
        <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5" />
        Vínculo aprovado
      </span>
    </figcaption>

    <div className="mx-auto w-1/2">
      <TreeNode name="Amora" role="Seu pet" strong />
    </div>
    <Branch />
    <div className="grid grid-cols-2 gap-2">
      {[
        { name: "Thor", role: "Pai" },
        { name: "Luna", role: "Mãe" },
      ].map((parent) => (
        <div key={parent.role} className="min-w-0">
          <div className="mx-auto w-4/5">
            <TreeNode {...parent} />
          </div>
          <Branch />
          <div className="grid grid-cols-2 gap-1.5">
            <TreeNode name="Avô" role={parent.role === "Pai" ? "paterno" : "materno"} />
            <TreeNode name="Avó" role={parent.role === "Pai" ? "paterna" : "materna"} />
          </div>
        </div>
      ))}
    </div>
  </figure>
);

const PedigreeInfo = () => (
  <div className="bg-background">
    <Abertura />

    <section className="container py-10 sm:py-14" aria-labelledby="pedigree-serve">
      <SectionTitle id="pedigree-serve">Para que serve</SectionTitle>
      <ul className="mt-8 grid gap-4 md:grid-cols-3">
        {uses.map(({ icon: Icon, title, text }) => (
          <li
            key={title}
            className="group rounded-3xl border border-border/70 bg-card p-6 text-center shadow-card transition-smooth hover:-translate-y-1 hover:shadow-glow"
          >
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-soft text-primary transition-bounce group-hover:scale-110">
              <Icon aria-hidden="true" className="h-6 w-6" />
            </span>
            <h3 className="mt-4 font-display text-lg font-bold text-foreground">{title}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{text}</p>
          </li>
        ))}
      </ul>
    </section>

    <section className="container pb-10 sm:pb-14" aria-labelledby="pedigree-como">
      <SectionTitle id="pedigree-como">Como funciona</SectionTitle>
      <div className="mt-8 grid items-center gap-8 lg:grid-cols-2 lg:gap-12">
        <ol className="grid gap-5">
          {steps.map((step, index) => (
            <li key={step.title} className="flex items-start gap-4">
              <span className="gradient-primary flex h-11 w-11 shrink-0 items-center justify-center rounded-full font-display text-lg font-bold text-primary-foreground shadow-soft">
                {index + 1}
              </span>
              <div>
                <h3 className="font-display text-lg font-bold text-foreground">{step.title}</h3>
                <p className="text-sm text-muted-foreground">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <ExampleTree />
      </div>
    </section>

    <section className="bg-primary-soft/40 py-10 sm:py-14" aria-labelledby="pedigree-selos">
      <div className="container">
        <SectionTitle id="pedigree-selos">Selos de verificação</SectionTitle>
        <p className="mt-2 text-center text-muted-foreground">Cada vínculo mostra quem confirmou.</p>
        <ul className="mt-8 grid gap-4 md:grid-cols-3">
          {seals.map(({ icon: Icon, name, text, seal }) => (
            <li key={name} className="rounded-3xl border border-border/70 bg-card p-6 text-center shadow-card">
              <span
                className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ring-8 ${seal}`}
              >
                <Icon aria-hidden="true" className="h-8 w-8" />
              </span>
              <h3 className="mt-5 font-display text-lg font-bold text-foreground">{name}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{text}</p>
            </li>
          ))}
        </ul>
        <p className="mx-auto mt-6 flex max-w-2xl items-start gap-2 text-sm text-muted-foreground">
          <Info aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          Os selos não substituem o pedigree oficial de entidades de criação, como a CBKC. O LivePet não
          confere documentos.
        </p>
      </div>
    </section>

    <section className="container py-10 text-center sm:py-14" aria-labelledby="pedigree-cta">
      <SectionTitle id="pedigree-cta">Comece a árvore do seu pet.</SectionTitle>
      <div className="mt-6 flex justify-center">
        <SignupButton />
      </div>
    </section>
  </div>
);

export default PedigreeInfo;
