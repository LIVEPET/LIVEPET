import { Link } from "react-router-dom";
import { FileClock } from "lucide-react";
import { blocos, pedacos, pendencias, preencher } from "@/lib/legalText";
import { DOCUMENTOS } from "@/content/legal";
import { DESCRICOES, RESPONSAVEL, camposFaltando } from "@/content/legal/responsavel";

const Pedacos = ({ linha }) =>
  pedacos(linha).map((parte, i) => {
    if (parte.tipo === "forte") {
      return (
        <strong key={i} className="font-semibold text-foreground">
          {parte.partes.map((p) => p.texto).join("")}
        </strong>
      );
    }
    if (parte.tipo === "codigo") {
      return (
        <code key={i} className="rounded bg-muted px-1 py-0.5 text-[0.9em]">
          {parte.texto}
        </code>
      );
    }
    if (parte.tipo === "pendente") {
      return (
        <mark key={i} className="rounded bg-yellow-200 px-1 font-semibold text-yellow-950">
          {parte.texto}
        </mark>
      );
    }
    return <span key={i}>{parte.texto}</span>;
  });

const Bloco = ({ bloco }) => {
  if (bloco.tipo === "titulo") {
    if (bloco.nivel === 1) {
      return (
        <h1 className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          {bloco.texto}
        </h1>
      );
    }
    const Titulo = bloco.nivel === 2 ? "h2" : "h3";
    return (
      <Titulo className="mt-10 font-display text-xl font-bold text-foreground">
        <Pedacos linha={bloco.texto} />
      </Titulo>
    );
  }
  if (bloco.tipo === "lista") {
    return (
      <ul className="mt-3 list-disc space-y-2 pl-5">
        {bloco.itens.map((item, i) => (
          <li key={i}>
            <Pedacos linha={item} />
          </li>
        ))}
      </ul>
    );
  }
  if (bloco.tipo === "tabela") {
    return (
      <div className="mt-4 overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[480px] text-left text-sm">
          <thead className="bg-muted/60 text-foreground">
            <tr>
              {bloco.cabecalho.map((celula, i) => (
                <th key={i} scope="col" className="px-4 py-3 font-semibold">
                  <Pedacos linha={celula} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {bloco.linhas.map((linha, i) => (
              <tr key={i} className="border-t border-border align-top">
                {linha.map((celula, j) => (
                  <td key={j} className="px-4 py-3">
                    <Pedacos linha={celula} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  return (
    <p className="mt-3">
      {bloco.linhas.map((linha, i) => (
        <span key={i}>
          {i > 0 && " "}
          <Pedacos linha={linha} />
        </span>
      ))}
    </p>
  );
};

export const EmPreparacao = ({ titulo }) => (
  <section className="container max-w-xl py-20 text-center">
    <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-3xl bg-primary-soft text-primary">
      <FileClock className="h-8 w-8" aria-hidden="true" />
    </div>
    <h1 className="font-display text-3xl font-bold tracking-tight text-foreground">{titulo}</h1>
    <p className="mt-4 text-muted-foreground">
      Página em preparação. O conteúdo será publicado em breve.
    </p>
    <Link to="/" className="mt-6 inline-block font-semibold text-primary hover:underline">
      Voltar para o início
    </Link>
  </section>
);

export const AvisoRascunho = ({ faltando }) => (
  <div
    role="note"
    className="mb-8 rounded-xl border border-yellow-400 bg-yellow-50 p-4 text-sm text-yellow-950"
  >
    <p className="font-bold">RASCUNHO, visível só no computador de quem desenvolve.</p>
    <p className="mt-1">
      Faltam os dados: {faltando.map((campo) => DESCRICOES[campo] || campo).join(", ")}. No site
      publicado, esta página mostra "Página em preparação" até eles serem preenchidos.
    </p>
  </div>
);

// `rascunho` mostra o texto com as pendências marcadas. Só o ambiente de
// desenvolvimento liga isso: no site publicado, texto incompleto nunca aparece.
const LegalDocument = ({ documento, dados = RESPONSAVEL, rascunho = import.meta.env.DEV }) => {
  const { titulo, texto } = DOCUMENTOS[documento];
  const faltando = camposFaltando(dados);
  const preenchido = preencher(texto, dados, DESCRICOES);
  const incompleto = faltando.length > 0 || pendencias(preenchido).length > 0;

  if (incompleto && !rascunho) return <EmPreparacao titulo={titulo} />;

  const outros = Object.entries(DOCUMENTOS).filter(([chave]) => chave !== documento);

  return (
    <article className="container max-w-3xl py-12 text-base leading-relaxed text-muted-foreground">
      {incompleto && <AvisoRascunho faltando={faltando} />}
      {blocos(preenchido).map((bloco, i) => (
        <Bloco key={i} bloco={bloco} />
      ))}
      <nav aria-label="Outros documentos" className="mt-12 border-t border-border pt-6 text-sm">
        <span>Leia também: </span>
        {outros.map(([chave, doc], i) => (
          <span key={chave}>
            {i > 0 && " · "}
            <Link to={doc.caminho} className="font-semibold text-primary hover:underline">
              {doc.titulo}
            </Link>
          </span>
        ))}
      </nav>
    </article>
  );
};

export default LegalDocument;
