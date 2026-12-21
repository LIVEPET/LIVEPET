import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowUp, ChevronDown, ExternalLink, FileClock, List } from "lucide-react";
import { secoes as separar, pedacos } from "@/lib/legalText";
import { DOCUMENTOS, versaoDosTermos } from "@/content/legal";

const FOCO =
  "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

const pedeMenosMovimento = () =>
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Leva até a seção, põe o endereço dela na barra e entrega o foco ao título.
const irPara = (id) => {
  const alvo = document.getElementById(id);
  if (!alvo) return;
  alvo.scrollIntoView?.({ behavior: pedeMenosMovimento() ? "auto" : "smooth", block: "start" });
  window.history.replaceState(window.history.state, "", `#${id}`);
  document.getElementById(`${id}-titulo`)?.focus({ preventScroll: true });
};

// O que vem em "antes" (fechar o índice no celular) muda a altura da página: por isso é aplicado
// antes de rolar, para a seção parar no lugar certo.
// Altura, em pixels, em que uma seção passa a contar como "sendo lida": logo abaixo do ponto
// em que ela para quando é escolhida no índice (scroll-mt-24 = 96 px).
const LINHA_DE_LEITURA = 128;

const aoTocar = (id, antes) => (evento) => {
  evento.preventDefault();
  if (antes) flushSync(antes);
  irPara(id);
};

const Pedacos = ({ linha, partes = pedacos(linha) }) =>
  partes.map((parte, i) => {
    if (parte.tipo === "forte") {
      return (
        <strong key={i} className="font-bold text-foreground">
          <Pedacos partes={parte.partes} />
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
    if (parte.tipo === "endereco") {
      return (
        <a
          key={i}
          href={parte.texto}
          target="_blank"
          rel="noopener noreferrer"
          className={`rounded font-semibold text-primary underline underline-offset-2 [overflow-wrap:anywhere] hover:no-underline ${FOCO}`}
        >
          {parte.texto}
          <ExternalLink aria-hidden="true" className="ml-1 inline h-3.5 w-3.5 align-[-0.1em]" />
          <span className="sr-only"> (abre em nova aba)</span>
        </a>
      );
    }
    if (parte.tipo === "secao") {
      return (
        <a
          key={i}
          href={`#secao-${parte.numero}`}
          onClick={aoTocar(`secao-${parte.numero}`)}
          className={`rounded font-semibold text-primary underline underline-offset-2 hover:no-underline ${FOCO}`}
        >
          {parte.texto}
        </a>
      );
    }
    return <span key={i}>{parte.texto}</span>;
  });

// No celular cada linha vira um cartão, com o nome da coluna acima do dado: nada rola para o lado.
const Tabela = ({ bloco }) => (
  <div className="mt-4 overflow-hidden rounded-2xl border border-border bg-card shadow-card">
    <table role="table" className="block w-full text-left text-[15px] sm:table sm:text-sm">
      <thead role="rowgroup" className="sr-only sm:not-sr-only sm:table-header-group">
        <tr role="row" className="sm:table-row">
          {bloco.cabecalho.map((celula, i) => (
            <th
              key={i}
              role="columnheader"
              scope="col"
              className="bg-primary-soft px-4 py-3 font-bold text-foreground sm:table-cell"
            >
              <Pedacos linha={celula} />
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup" className="block sm:table-row-group">
        {bloco.linhas.map((linha, i) => (
          <tr
            key={i}
            role="row"
            className="block border-t border-border px-4 py-3 first:border-t-0 sm:table-row sm:border-t sm:p-0 sm:align-top"
          >
            {linha.map((celula, j) => (
              <td
                key={j}
                role="cell"
                className={`block [overflow-wrap:anywhere] sm:table-cell sm:px-4 sm:py-3 ${
                  j === 0 ? "font-bold text-foreground sm:w-[34%]" : "mt-2 sm:mt-0"
                }`}
              >
                {j > 0 && (
                  <span
                    aria-hidden="true"
                    className="block text-xs font-bold uppercase tracking-wide text-primary sm:hidden"
                  >
                    {bloco.cabecalho[j]}
                  </span>
                )}
                <Pedacos linha={celula} />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const Bloco = ({ bloco }) => {
  if (bloco.tipo === "titulo") {
    return (
      <h3 className="mt-6 font-display text-lg font-bold text-foreground">
        <Pedacos linha={bloco.texto} />
      </h3>
    );
  }
  if (bloco.tipo === "lista") {
    return (
      <ul className="mt-3 space-y-2.5">
        {bloco.itens.map((item, i) => (
          <li key={i} className="relative pl-6">
            <span
              aria-hidden="true"
              className="absolute left-1 top-[0.6em] h-2 w-2 rounded-full bg-primary"
            />
            <Pedacos linha={item} />
          </li>
        ))}
      </ul>
    );
  }
  if (bloco.tipo === "tabela") return <Tabela bloco={bloco} />;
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
    <p className="mt-4 text-muted-foreground">Texto em preparação</p>
    <Link to="/" className="mt-6 inline-block font-semibold text-primary hover:underline">
      Voltar para o início
    </Link>
  </section>
);

// Troca entre os dois documentos, no topo da página.
const Documentos = ({ atual }) => (
  <nav
    aria-label="Documentos do LivePet"
    className="inline-flex max-w-full rounded-full border border-border bg-card p-1 shadow-card"
  >
    {Object.entries(DOCUMENTOS).map(([chave, doc]) => {
      const aqui = chave === atual;
      return (
        <Link
          key={chave}
          to={doc.caminho}
          aria-current={aqui ? "page" : undefined}
          className={`inline-flex min-h-[44px] items-center rounded-full px-3 text-center text-sm font-bold leading-tight transition-smooth sm:px-5 ${FOCO} ${
            aqui
              ? "bg-primary text-primary-foreground shadow-soft"
              : "text-muted-foreground hover:bg-primary-soft hover:text-primary active:scale-95"
          }`}
        >
          {doc.titulo}
        </Link>
      );
    })}
  </nav>
);

// Índice: fechado no celular (abre ao toque) e sempre à vista, ao lado do texto, no computador.
const Indice = ({ secoes, ativa }) => {
  const [aberto, setAberto] = useState(false);

  return (
    <nav
      aria-label="Nesta página"
      className="rounded-3xl border border-border bg-card p-2 shadow-card lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto lg:p-3"
    >
      <h2 className="m-0 font-display text-base font-bold text-foreground">
        <button
          type="button"
          aria-expanded={aberto}
          aria-controls="indice-lista"
          onClick={() => setAberto((valor) => !valor)}
          className={`flex min-h-[44px] w-full items-center gap-2 rounded-2xl px-3 text-left transition-smooth hover:bg-primary-soft lg:hidden ${FOCO}`}
        >
          <List aria-hidden="true" className="h-5 w-5 flex-none text-primary" />
          <span className="flex-1">Nesta página</span>
          <span className="text-sm font-semibold text-muted-foreground">{secoes.length} seções</span>
          <ChevronDown
            aria-hidden="true"
            className={`h-5 w-5 flex-none text-primary transition-transform duration-300 ${aberto ? "rotate-180" : ""}`}
          />
        </button>
        <span className="hidden items-center gap-2 px-3 py-2 lg:flex">
          <List aria-hidden="true" className="h-5 w-5 flex-none text-primary" />
          Nesta página
        </span>
      </h2>
      <ol id="indice-lista" className={`mt-1 space-y-0.5 ${aberto ? "block" : "hidden"} lg:block`}>
        {secoes.map((secao) => {
          const aqui = secao.id === ativa;
          return (
            <li key={secao.id}>
              <a
                href={`#${secao.id}`}
                aria-current={aqui ? "location" : undefined}
                onClick={aoTocar(secao.id, () => setAberto(false))}
                className={`flex min-h-[44px] items-center gap-2.5 rounded-2xl px-3 py-1.5 text-sm leading-snug transition-smooth lg:min-h-[40px] ${FOCO} ${
                  aqui
                    ? "bg-primary-soft font-bold text-primary"
                    : "font-semibold text-muted-foreground hover:bg-primary-soft hover:text-primary active:scale-[0.98]"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-5 w-1 flex-none rounded-full transition-smooth ${aqui ? "bg-primary" : "bg-transparent"}`}
                />
                <span>{secao.titulo}</span>
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
};

const Secao = ({ secao, destaque }) => (
  <section
    id={secao.id}
    data-secao-legal
    aria-labelledby={`${secao.id}-titulo`}
    className={`scroll-mt-24 ${
      destaque ? "rounded-3xl border-2 border-warm/60 bg-warm-soft p-5 shadow-card sm:p-7" : ""
    }`}
  >
    <h2
      id={`${secao.id}-titulo`}
      tabIndex={-1}
      className="flex items-start gap-3 font-display text-xl font-bold leading-snug text-foreground outline-none sm:text-2xl"
    >
      {destaque ? (
        <span className="mt-0.5 grid h-8 w-8 flex-none place-items-center rounded-full bg-warm/20 text-foreground">
          <AlertTriangle aria-hidden="true" className="h-[18px] w-[18px]" />
        </span>
      ) : (
        secao.numero && (
          <span
            aria-hidden="true"
            className="mt-0.5 grid h-8 w-8 flex-none place-items-center rounded-full bg-primary-soft text-sm font-bold text-primary"
          >
            {secao.numero}
          </span>
        )
      )}
      {/* O leitor de tela ouve o título inteiro, com o número. */}
      <span className="sr-only">{secao.titulo}</span>
      <span aria-hidden="true">
        <Pedacos linha={destaque ? secao.titulo : secao.nome} />
      </span>
    </h2>
    {secao.blocos.map((bloco, i) => (
      <Bloco key={i} bloco={bloco} />
    ))}
  </section>
);

// Sem versão final e os dois textos completos, nada do texto aparece.
const LegalDocument = ({ documento }) => {
  const { titulo, texto, destaques = [] } = DOCUMENTOS[documento];
  const publicado = Boolean(versaoDosTermos());
  const [ativa, setAtiva] = useState("");

  // Marca no índice a seção que está sendo lida: a última que já chegou ao alto da tela.
  // Mede no máximo uma vez por quadro, para não pesar em celular simples.
  useEffect(() => {
    if (!publicado) return undefined;
    let pedido = 0;
    const medir = () => {
      pedido = 0;
      let atual = "";
      document.querySelectorAll("[data-secao-legal]").forEach((el) => {
        if (el.getBoundingClientRect().top <= LINHA_DE_LEITURA) atual = el.id;
      });
      setAtiva(atual);
    };
    const aoRolar = () => {
      if (!pedido) pedido = window.requestAnimationFrame(medir);
    };
    medir();
    window.addEventListener("scroll", aoRolar, { passive: true });
    window.addEventListener("resize", aoRolar);
    return () => {
      window.removeEventListener("scroll", aoRolar);
      window.removeEventListener("resize", aoRolar);
      if (pedido) window.cancelAnimationFrame(pedido);
    };
  }, [publicado, documento]);

  // Endereço que já chega apontando para uma seção.
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (publicado && id) document.getElementById(id)?.scrollIntoView?.({ block: "start" });
  }, [publicado, documento]);

  if (!publicado) return <EmPreparacao titulo={titulo} />;

  const { abertura, secoes } = separar(texto);
  const outros = Object.entries(DOCUMENTOS).filter(([chave]) => chave !== documento);

  return (
    <article id="topo" className="text-base leading-relaxed text-muted-foreground">
      <header className="border-b border-border bg-primary-soft/50">
        <div className="container max-w-6xl py-8 sm:py-12">
          <Documentos atual={documento} />
          {abertura.map((bloco, i) =>
            bloco.tipo === "titulo" ? (
              <h1
                key={i}
                className="mt-6 font-display text-3xl font-extrabold leading-tight tracking-tight text-foreground sm:text-4xl lg:text-5xl"
              >
                {bloco.texto}
              </h1>
            ) : (
              <div key={i} className="max-w-3xl">
                <Bloco bloco={bloco} />
              </div>
            ),
          )}
        </div>
      </header>

      <div className="container max-w-6xl py-6 lg:grid lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start lg:gap-10 lg:py-10">
        <Indice secoes={secoes} ativa={ativa} />

        <div className="mt-8 min-w-0 max-w-3xl space-y-10 lg:mt-0">
          {secoes.map((secao) => (
            <Secao key={secao.id} secao={secao} destaque={destaques.includes(secao.id)} />
          ))}

          <nav
            aria-label="Outros documentos"
            className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-6 text-sm"
          >
            <p>
              <span>Leia também: </span>
              {outros.map(([chave, doc], i) => (
                <span key={chave}>
                  {i > 0 && " · "}
                  <Link
                    to={doc.caminho}
                    className={`rounded font-bold text-primary underline underline-offset-2 hover:no-underline ${FOCO}`}
                  >
                    {doc.titulo}
                  </Link>
                </span>
              ))}
            </p>
            <a
              href="#topo"
              onClick={(evento) => {
                evento.preventDefault();
                window.scrollTo({ top: 0, behavior: pedeMenosMovimento() ? "auto" : "smooth" });
              }}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border border-border bg-card px-4 font-bold text-primary transition-smooth hover:bg-primary-soft active:scale-95 ${FOCO}`}
            >
              <ArrowUp aria-hidden="true" className="h-4 w-4" />
              Voltar ao começo
            </a>
          </nav>
        </div>
      </div>
    </article>
  );
};

export default LegalDocument;
