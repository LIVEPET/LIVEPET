import { useState } from "react";
import { ChevronRight, KeyRound, LogOut } from "lucide-react";
import FormPopup from "@/components/form/FormPopup";
import SecurityCard from "./SecurityCard";

const LINHA =
  "flex min-h-[52px] w-full items-center gap-3 rounded-xl px-2 text-left text-base font-bold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

// "Minha conta": a troca de senha abre em janela, para a tela não começar com um formulário.
// Conta criada só pelo Google não tem senha no LivePet: a linha "Alterar senha" dá lugar a um aviso.
const AccountCard = ({ email, temSenha = true, onSignOut }) => {
  const [aberto, setAberto] = useState(false);

  return (
    <section aria-labelledby="minha-conta" className="rounded-3xl border border-border bg-card p-5 shadow-soft">
      <h2 id="minha-conta" className="font-display text-xl font-extrabold text-foreground">
        Minha conta
      </h2>
      <div className="-mx-2 mt-2 space-y-1">
        {temSenha ? (
          <button type="button" onClick={() => setAberto(true)} aria-haspopup="dialog" className={LINHA}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <KeyRound className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="flex-1">Alterar senha</span>
            <ChevronRight className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
          </button>
        ) : (
          <p className="flex min-h-[52px] items-center gap-3 px-2 text-sm text-muted-foreground">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
              <KeyRound className="h-5 w-5" aria-hidden="true" />
            </span>
            Quem entra só com o Google não usa senha do LivePet.
          </p>
        )}
        <button type="button" onClick={onSignOut} className={LINHA}>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
            <LogOut className="h-5 w-5" aria-hidden="true" />
          </span>
          Sair da conta
        </button>
      </div>
      {temSenha && aberto && (
        <FormPopup onClose={() => setAberto(false)} title="Nova senha" subtitle="Confira no olhinho antes de salvar.">
          <SecurityCard email={email} onDone={() => setAberto(false)} />
        </FormPopup>
      )}
    </section>
  );
};

export default AccountCard;
