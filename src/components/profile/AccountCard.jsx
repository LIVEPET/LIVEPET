import { useState } from "react";
import { ChevronDown, KeyRound, LogOut } from "lucide-react";
import SecurityCard from "./SecurityCard";

const LINHA =
  "flex min-h-[52px] w-full items-center gap-3 rounded-xl px-2 text-left text-base font-bold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

// "Minha conta": a troca de senha fica fechada até ser pedida, para a tela não começar com um formulário.
const AccountCard = ({ email, onSignOut }) => {
  const [aberto, setAberto] = useState(false);

  return (
    <section aria-labelledby="minha-conta" className="rounded-3xl border border-border bg-card p-5 shadow-soft">
      <h2 id="minha-conta" className="font-display text-xl font-extrabold text-foreground">
        Minha conta
      </h2>
      <div className="-mx-2 mt-2 space-y-1">
        <button type="button" onClick={() => setAberto((v) => !v)} aria-expanded={aberto} className={LINHA}>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="flex-1">Alterar senha</span>
          <ChevronDown className={`h-5 w-5 text-muted-foreground transition-transform ${aberto ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>
        {aberto && (
          <div className="px-2 pb-3">
            <SecurityCard email={email} />
          </div>
        )}
        <button type="button" onClick={onSignOut} className={LINHA}>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
            <LogOut className="h-5 w-5" aria-hidden="true" />
          </span>
          Sair da conta
        </button>
      </div>
    </section>
  );
};

export default AccountCard;
