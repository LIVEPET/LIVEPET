import { Link } from "react-router-dom";
import {
  ChevronRight,
  GitBranch,
  Heart,
  PawPrint,
  QrCode,
  Stethoscope,
  Syringe,
} from "lucide-react";
import { VITRINE_ATIVA } from "@/lib/navigation";

// Cada item leva direto à tela onde a tarefa é feita. Os que pedem conta
// passam pelo login e voltam para o destino (ver ProtectedRoute e Login).
const TASKS = [
  { to: "/pets/novo", icon: PawPrint, title: "Cadastrar meu pet", text: "Nome, raça e foto" },
  { to: "/saude", icon: Syringe, title: "Cuidar das vacinas", text: "Veja o que está atrasado" },
  { to: "/pedigree", icon: GitBranch, title: "Montar o pedigree", text: "Pais e avós do seu pet" },
  { to: "/cartao", icon: QrCode, title: "Fazer o Cartão Animal", text: "Ajuda se o pet se perder" },
  ...(VITRINE_ATIVA
    ? [{ to: "/vitrine-pet", icon: Heart, title: "Adotar um pet", text: "Anúncios de tutores", open: true }]
    : []),
  { to: "/parcerias", icon: Stethoscope, title: "Achar uma clínica", text: "Telefone ou WhatsApp", open: true },
];

// Quem já entrou na conta não precisa ler sobre criar conta.
const QuickTasks = ({ member = false }) => (
  <section id="features" aria-labelledby="tarefas-titulo" className="container px-4 py-6 sm:px-8 sm:py-8">
    <div className="mx-auto max-w-5xl">
      <h2
        id="tarefas-titulo"
        className="font-display text-2xl font-bold text-foreground text-balance sm:text-3xl"
      >
        {member ? "O que você quer fazer hoje?" : "O que você quer fazer?"}
      </h2>
      {!member && (
        <p className="mt-1 text-sm text-muted-foreground">
          As marcadas “sem conta” são livres. Para as outras, a conta é grátis.
        </p>
      )}

      <ul className="mt-4 grid gap-2 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3">
        {TASKS.map(({ to, icon: Icon, title, text, open }) => (
          <li key={to}>
            <Link
              to={to}
              className="group flex h-full min-h-[64px] items-center gap-3 rounded-2xl border border-border bg-card px-3 py-2.5 transition-smooth hover:border-primary/50 hover:bg-primary-soft/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
                <Icon aria-hidden="true" className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-bold leading-tight text-foreground">
                  {title}
                </span>
                <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">
                  {text}
                  {open && !member && <span className="font-semibold text-primary"> · sem conta</span>}
                </span>
              </span>
              <ChevronRight
                aria-hidden="true"
                className="h-4 w-4 shrink-0 text-muted-foreground transition-smooth group-hover:translate-x-0.5 group-hover:text-primary"
              />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  </section>
);

export default QuickTasks;
