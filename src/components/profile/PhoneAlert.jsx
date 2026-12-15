import { Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { profileCompleteness } from "@/lib/profileCompleteness";

// O único aviso da tela: sem telefone, quem achar o pet não consegue ligar (#158).
// Fica sobre a abertura, como a faixa do Início.
const PhoneAlert = ({ user, onAdd }) => {
  if (!profileCompleteness(user).semTelefone) return null;

  return (
    <section
      aria-labelledby="aviso-telefone"
      className="flex flex-col gap-4 rounded-2xl border border-amber-300 bg-card dark:border-amber-500/40 p-5 shadow-card sm:flex-row sm:items-center"
    >
      <span className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300 sm:flex">
        <Phone className="h-6 w-6" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 id="aviso-telefone" className="font-display text-lg font-extrabold text-foreground">
          Falta o seu telefone
        </h2>
        <p className="text-base text-muted-foreground">Sem ele, quem achar o seu pet não consegue ligar para você.</p>
      </div>
      <Button type="button" onClick={onAdd} className="h-12 shrink-0 rounded-full px-6 text-base font-bold">
        Adicionar telefone
      </Button>
    </section>
  );
};

export default PhoneAlert;
