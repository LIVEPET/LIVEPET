import { Link } from "react-router-dom";
import { KeyRound, Mail } from "lucide-react";
import { AvisoRascunho, EmPreparacao } from "@/components/LegalDocument";
import { RESPONSAVEL, camposFaltando } from "@/content/legal/responsavel";

const TITULO = "Esqueci minha senha";

// A troca de senha é pedida ao atendimento. Esta página só explica como pedir:
// ela não envia nada e não recebe dados.
const EsqueciSenha = ({ dados = RESPONSAVEL, rascunho = import.meta.env.DEV }) => {
  const email = String(dados.EMAIL ?? "").trim();
  const faltando = camposFaltando(dados).filter((campo) => campo === "EMAIL");

  if (!email && !rascunho) return <EmPreparacao titulo={TITULO} />;

  const assunto = encodeURIComponent("Esqueci minha senha do LivePet");

  return (
    <section className="container max-w-xl py-16 text-muted-foreground">
      {!email && <AvisoRascunho faltando={faltando} />}
      <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-3xl bg-primary-soft text-primary">
        <KeyRound className="h-8 w-8" aria-hidden="true" />
      </div>
      <h1 className="font-display text-3xl font-bold tracking-tight text-foreground">{TITULO}</h1>
      <p className="mt-4">
        A troca de senha é feita pelo nosso atendimento. Não há envio automático de link.
      </p>

      <ol className="mt-6 list-decimal space-y-3 pl-5">
        <li>
          Escreva para{" "}
          {email ? (
            <a href={`mailto:${email}?subject=${assunto}`} className="font-semibold text-primary hover:underline">
              {email}
            </a>
          ) : (
            <mark className="rounded bg-yellow-200 px-1 font-semibold text-yellow-950">
              ⟦PREENCHER: e-mail de atendimento⟧
            </mark>
          )}{" "}
          usando o mesmo e-mail da sua conta no LivePet.
        </li>
        <li>Diga que esqueceu a senha e informe o seu nome completo.</li>
        <li>Vamos confirmar a sua identidade antes de ajudar.</li>
      </ol>

      <p className="mt-6 rounded-xl border border-border bg-card p-4 text-sm">
        <strong className="text-foreground">Nunca envie a sua senha por e-mail.</strong> Ninguém do
        LivePet vai pedir a sua senha atual.
      </p>

      {email && (
        <a
          href={`mailto:${email}?subject=${assunto}`}
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 font-semibold text-primary-foreground transition-smooth hover:opacity-90"
        >
          <Mail className="h-4 w-4" aria-hidden="true" /> Escrever para o atendimento
        </a>
      )}

      <p className="mt-8 text-sm">
        Lembrou a senha?{" "}
        <Link to="/login" className="font-semibold text-primary hover:underline">
          Voltar para o login
        </Link>
      </p>
    </section>
  );
};

export default EsqueciSenha;
