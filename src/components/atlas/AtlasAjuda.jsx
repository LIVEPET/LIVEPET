import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, ChevronRight, CircleHelp, Info, PawPrint, Search, X } from "lucide-react";
import AtlasDesenho from "./AtlasDesenho";
import { useAtlasLiberado } from "./visibilidade";
import { criarBusca, destacar, LIMITE_BUSCA } from "@/lib/atlas/busca";
import { caminhoLimpo, destinoSeguro, ehClinica, telaAtual } from "@/lib/atlas/telas";
import "./atlas.css";

// Atlas: ajuda do tutor com respostas prontas (etapa A).
// Tudo acontece no navegador. O que a pessoa digita não é salvo nem enviado,
// e os textos saem da lista de respostas como texto simples.

// A lista de respostas só é baixada na primeira vez que a ajuda abre.
let pronta = null;
let carga = null;
const carregarAjuda = () => {
  carga ||= import("@/lib/atlas/ajuda-tutor.json")
    .then((modulo) => (pronta = criarBusca(modulo.default)))
    .catch((erro) => {
      carga = null;
      throw erro;
    });
  return carga;
};

const classes = (...lista) => lista.filter(Boolean).join(" ");

// No celular o foco vai para a janela (o teclado não sobe sozinho); no computador, para a busca.
const focarInicio = (painel, campo) => {
  const toque = window.matchMedia?.("(pointer: coarse)").matches;
  (toque ? painel.current : campo.current)?.focus();
};

// ---- Lugar do botão no celular ----
// O botão flutua por cima da tela. Se ele parar em cima de um botão ou link pequeno
// (por exemplo "Baixar PDF" no Cartão Animal), sobe até achar um lugar livre.
// Só olha a posição e o tamanho dos controles, nunca o que está escrito neles.
const CONTROLES =
  'a[href], button, input, select, textarea, summary, [role="button"], [role="link"], [role="switch"], [role="tab"]';
const PASSO_SUBIDA = 64;
const SUBIDAS = 3;
const TETO_SUBIDA = 96;
// Incomoda quando esconde 1/5 da largura e 1/10 da altura de um controle. Controle bem maior que o botão não conta.
const LARGURA_TAPADA = 0.2;
const ALTURA_TAPADA = 0.1;
const CONTROLE_GRANDE = 6;

const emCelular = () => Boolean(window.matchMedia?.("(max-width: 1023px)").matches);

// Diz se o botão, parado nesta caixa, taparia boa parte de um controle pequeno da tela.
const tapaControle = (caixa) => {
  const folga = 6;
  const pontos = [
    [(caixa.left + caixa.right) / 2, (caixa.top + caixa.bottom) / 2],
    [caixa.left + folga, caixa.top + folga],
    [caixa.right - folga, caixa.top + folga],
    [caixa.left + folga, caixa.bottom - folga],
    [caixa.right - folga, caixa.bottom - folga],
  ];
  const areaDoBotao = (caixa.right - caixa.left) * (caixa.bottom - caixa.top);
  const vistos = new Set();
  for (const [x, y] of pontos) {
    for (const elemento of document.elementsFromPoint(x, y) || []) {
      if (elemento.closest(".atl-raiz")) continue;
      const controle = elemento.closest(CONTROLES);
      if (!controle || vistos.has(controle)) continue;
      vistos.add(controle);
      const c = controle.getBoundingClientRect();
      const area = c.width * c.height;
      if (!area || area > areaDoBotao * CONTROLE_GRANDE) continue;
      const largura = Math.min(caixa.right, c.right) - Math.max(caixa.left, c.left);
      const altura = Math.min(caixa.bottom, c.bottom) - Math.max(caixa.top, c.top);
      if (largura / c.width >= LARGURA_TAPADA && altura / c.height >= ALTURA_TAPADA) return true;
    }
  }
  return false;
};

// Quantos passos o botão sobe (0 a 3). Fica o mais baixo possível.
const subidaLivre = (botao) => {
  if (!botao || !emCelular() || typeof document.elementsFromPoint !== "function") return 0;
  // Posição de descanso: offsetTop não conta o deslocamento da subida nem as animações.
  const { offsetLeft: left, offsetTop: top, offsetWidth: largura, offsetHeight: altura } = botao;
  if (!largura || !altura) return 0;
  for (let n = 0; n <= SUBIDAS; n += 1) {
    const topo = top - n * PASSO_SUBIDA;
    if (n > 0 && topo < TETO_SUBIDA) break;
    if (!tapaControle({ left, right: left + largura, top: topo, bottom: topo + altura })) return n;
  }
  return 0;
};

// Até onde o topo do site aparece na tela (0 quando ele já rolou para fora). null se não achar o topo.
const fimDoTopoDoSite = () => {
  const topo = [...document.querySelectorAll("header")].find((h) => !h.closest(".atl-raiz"));
  return topo ? Math.max(0, Math.round(topo.getBoundingClientRect().bottom)) : null;
};

const Duvida = ({ pergunta, ordem, consulta, outraTela, aoEscolher }) => (
  <li style={{ "--i": ordem }}>
    <button type="button" className="atl-chip" onClick={() => aoEscolher(pergunta.id)}>
      <span className="atl-chip-ic" aria-hidden="true">
        <CircleHelp />
      </span>
      <span className="atl-chip-texto">
        {destacar(pergunta.pergunta, consulta).map((parte, n) =>
          parte.marca ? <mark key={n}>{parte.texto}</mark> : <span key={n}>{parte.texto}</span>,
        )}
        {outraTela && <small>{pergunta.tela}</small>}
      </span>
      <ChevronRight className="atl-chip-seta" aria-hidden="true" />
    </button>
  </li>
);

const Janela = ({ caminho, menosMovimento, aoTrocarMovimento }) => {
  const navigate = useNavigate();
  const [aberto, setAberto] = useState(false);
  const [ajuda, setAjuda] = useState(() => pronta);
  const [falhou, setFalhou] = useState(false);
  const [consulta, setConsulta] = useState("");
  const [escolhida, setEscolhida] = useState(null);
  const [mini, setMini] = useState(false);
  const [sobe, setSobe] = useState(0);
  const [teto, setTeto] = useState(null);
  const botao = useRef(null);
  const painel = useRef(null);
  const campo = useRef(null);
  const meio = useRef(null);
  const tituloResposta = useRef(null);
  const devolverFoco = useRef(false);
  const voltou = useRef(false);
  const vivo = useRef(true);
  const idPainel = useId();
  const idTitulo = useId();
  const idAviso = useId();

  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);

  const carregar = () => {
    setFalhou(false);
    carregarAjuda().then(
      (a) => vivo.current && setAjuda(a),
      () => vivo.current && setFalhou(true),
    );
  };

  const abrir = () => {
    setAberto(true);
    if (!ajuda) carregar();
  };

  const fechar = () => {
    devolverFoco.current = true;
    setAberto(false);
  };

  useEffect(() => {
    if (!aberto) {
      if (devolverFoco.current) botao.current?.focus();
      devolverFoco.current = false;
      return undefined;
    }
    focarInicio(painel, campo);
    const tecla = (evento) => {
      if (evento.key !== "Escape") return;
      devolverFoco.current = true;
      setAberto(false);
    };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [aberto]);

  // Ao rolar a página para baixo o botão encolhe; ao subir, volta.
  useEffect(() => {
    let ultimo = window.scrollY;
    const rolou = () => {
      const agora = window.scrollY;
      if (Math.abs(agora - ultimo) < 8) return;
      setMini(agora > ultimo && agora > 80);
      ultimo = agora;
    };
    window.addEventListener("scroll", rolou, { passive: true });
    return () => window.removeEventListener("scroll", rolou);
  }, []);

  // Com a ajuda fechada: quando a tela para de se mexer, confere se o botão está em cima de algum controle.
  useEffect(() => {
    if (aberto) return undefined;
    let espera = 0;
    const conferir = () => vivo.current && setSobe(subidaLivre(botao.current));
    const marcar = () => {
      window.clearTimeout(espera);
      espera = window.setTimeout(conferir, 160);
    };
    // A tela ainda pode estar chegando (fotos, dados do pet): confere mais de uma vez.
    const inicio = [300, 1200, 3000].map((ms) => window.setTimeout(conferir, ms));
    window.addEventListener("scroll", marcar, { passive: true });
    window.addEventListener("resize", marcar);
    const tamanho = typeof ResizeObserver === "function" ? new ResizeObserver(marcar) : null;
    tamanho?.observe(document.body);
    return () => {
      window.clearTimeout(espera);
      inicio.forEach((t) => window.clearTimeout(t));
      window.removeEventListener("scroll", marcar);
      window.removeEventListener("resize", marcar);
      tamanho?.disconnect();
    };
  }, [aberto]);

  // Com a ajuda aberta: a janela termina abaixo do topo do site, mesmo quando ele rola com a página.
  useEffect(() => {
    if (!aberto) return undefined;
    let quadro = 0;
    const medir = () => {
      quadro = 0;
      if (vivo.current) setTeto(fimDoTopoDoSite());
    };
    const marcar = () => {
      quadro ||= window.requestAnimationFrame(medir);
    };
    medir();
    window.addEventListener("scroll", marcar, { passive: true });
    window.addEventListener("resize", marcar);
    return () => {
      window.cancelAnimationFrame(quadro);
      window.removeEventListener("scroll", marcar);
      window.removeEventListener("resize", marcar);
    };
  }, [aberto]);

  useEffect(() => {
    if (escolhida) tituloResposta.current?.focus();
    else if (voltou.current) focarInicio(painel, campo);
    voltou.current = false;
    if (meio.current) meio.current.scrollTop = 0;
  }, [escolhida]);

  const base = ajuda?.base;
  const tela = useMemo(() => (base ? telaAtual(caminho, base) : null), [base, caminho]);
  const daTela = useMemo(() => (ajuda && tela ? ajuda.daTela(tela.rota) : []), [ajuda, tela]);
  const resultado = useMemo(() => (ajuda ? ajuda.buscar(consulta) : { tipo: "vazio" }), [ajuda, consulta]);
  const pergunta = escolhida && ajuda ? ajuda.pergunta(escolhida) : null;
  const fixa = resultado.tipo === "fixa" ? base.respostas_fixas[resultado.nome] : null;
  const deSaude = resultado.tipo === "fixa" && resultado.nome === "saude_do_pet";
  const nada = resultado.tipo === "nao_encontrei" ? base.respostas_fixas.nao_encontrei : null;
  const achadas = resultado.tipo === "achou" ? resultado.ids.map((id) => ajuda.pergunta(id)) : [];
  const outras = daTela.filter((p) => !achadas.includes(p) && p !== pergunta);

  let humor = "normal";
  if (pergunta || achadas.length) humor = "feliz";
  else if (deSaude) humor = resultado.urgente ? "aviso" : "calmo";
  else if (nada) humor = "duvida";

  let aviso = "";
  if (!ajuda) aviso = falhou ? "" : "Abrindo a ajuda...";
  else if (pergunta) aviso = "";
  else if (achadas.length) aviso = achadas.length === 1 ? "1 resposta encontrada" : `${achadas.length} respostas encontradas`;
  else if (fixa) aviso = resultado.urgente ? fixa.urgencia.resposta : fixa.resposta;
  else if (nada) aviso = nada.resposta;

  const escolher = (id) => setEscolhida(id);
  const voltar = () => {
    voltou.current = true;
    setEscolhida(null);
  };
  const digitar = (evento) => {
    setConsulta(evento.target.value.slice(0, LIMITE_BUSCA));
    setEscolhida(null);
  };
  const irPara = (rota) => {
    if (!destinoSeguro(rota)) return;
    setAberto(false);
    navigate(rota);
  };

  const ir = (destino) =>
    destinoSeguro(destino?.rota) ? (
      <button type="button" className="atl-btn" onClick={() => irPara(destino.rota)}>
        <span>{destino.rotulo}</span>
        <ArrowRight aria-hidden="true" />
      </button>
    ) : null;

  const lista = (perguntas, comDestaque) => (
    <ul className="atl-chips" role="list">
      {perguntas.map((p, i) => (
        <Duvida
          key={p.id}
          pergunta={p}
          ordem={i}
          consulta={comDestaque ? consulta : ""}
          outraTela={comDestaque && p.rota !== tela?.rota}
          aoEscolher={escolher}
        />
      ))}
    </ul>
  );

  const conteudo = () => {
    if (!ajuda) {
      return falhou ? (
        <div className="atl-vazio" role="alert">
          <p>Não foi possível abrir a ajuda. Confira a internet e tente de novo.</p>
          <button type="button" className="atl-btn atl-btn-sec" onClick={carregar}>
            Tentar de novo
          </button>
        </div>
      ) : null;
    }
    if (pergunta) {
      return (
        <article className="atl-resposta">
          <button type="button" className="atl-voltar" onClick={voltar}>
            <ArrowLeft aria-hidden="true" />
            Voltar às dúvidas
          </button>
          <h3 ref={tituloResposta} tabIndex={-1}>
            {pergunta.pergunta}
          </h3>
          <p>{pergunta.resposta}</p>
          {pergunta.passos.length > 0 && (
            <ol className="atl-passos" role="list">
              {pergunta.passos.map((passo, i) => (
                <li key={i} style={{ "--i": i }}>
                  <span>{passo}</span>
                </li>
              ))}
            </ol>
          )}
          {pergunta.nao_cobre && (
            <p className="atl-limite">
              <Info aria-hidden="true" />
              <span>{pergunta.nao_cobre}</span>
            </p>
          )}
          {ir(pergunta.ir_para)}
          {outras.length > 0 && (
            <>
              <h4 className="atl-rotulo">Outras dúvidas desta tela</h4>
              {lista(outras.slice(0, 3), false)}
            </>
          )}
        </article>
      );
    }
    if (fixa) {
      return (
        <div className={classes("atl-vazio", "atl-fixa", deSaude && "atl-saude")}>
          <AtlasDesenho humor={humor} className="atl-grande" />
          <h3>{resultado.urgente ? fixa.urgencia.resposta : fixa.resposta}</h3>
          {fixa.complemento && <p>{fixa.complemento}</p>}
          {ir(fixa.ir_para)}
        </div>
      );
    }
    if (nada) {
      return (
        <>
          <div className="atl-vazio">
            <AtlasDesenho humor="duvida" className="atl-grande" />
            <h3>{nada.resposta}</h3>
            <p className="atl-linha-saude">{nada.linha_saude}</p>
          </div>
          <ul className="atl-atalhos" role="list">
            {nada.atalhos
              .filter((a) => destinoSeguro(a.rota))
              .map((a) => (
                <li key={a.rota}>
                  <button type="button" className="atl-atalho" onClick={() => irPara(a.rota)}>
                    {a.rotulo}
                  </button>
                </li>
              ))}
          </ul>
        </>
      );
    }
    if (achadas.length) {
      return (
        <>
          {lista(achadas, true)}
          {outras.length > 0 && (
            <>
              <h3 className="atl-rotulo">Outras dúvidas desta tela</h3>
              {lista(outras, false)}
            </>
          )}
        </>
      );
    }
    return daTela.length > 0 ? (
      <>
        <h3 className="atl-rotulo">
          <i aria-hidden="true" />
          Dúvidas desta tela
        </h3>
        {lista(daTela, false)}
      </>
    ) : (
      <>
        <h3 className="atl-rotulo">Atalhos</h3>
        <ul className="atl-atalhos" role="list">
          {base.respostas_fixas.nao_encontrei.atalhos
            .filter((a) => destinoSeguro(a.rota))
            .map((a) => (
              <li key={a.rota}>
                <button type="button" className="atl-atalho" onClick={() => irPara(a.rota)}>
                  {a.rotulo}
                </button>
              </li>
            ))}
        </ul>
      </>
    );
  };

  return (
    <div className={classes("atl-raiz", menosMovimento ? "atl-parado" : "atl-mexe", aberto && "atl-aberta")}>
      {aberto && <div className="atl-veu" onClick={fechar} aria-hidden="true" />}
      <button
        ref={botao}
        type="button"
        className={classes("atl-fab", aberto && "atl-fab-aberto", mini && !aberto && "atl-fab-mini")}
        aria-label={aberto ? "Fechar ajuda do Atlas" : "Abrir ajuda do Atlas"}
        aria-expanded={aberto}
        aria-controls={aberto ? idPainel : undefined}
        style={sobe ? { "--atl-sobe": `${sobe * PASSO_SUBIDA}px` } : undefined}
        onClick={aberto ? fechar : abrir}
      >
        <span className="atl-fab-rosto">
          {aberto ? <X aria-hidden="true" /> : <AtlasDesenho corte="cabeca" />}
        </span>
      </button>
      {aberto && (
        <section
          ref={painel}
          id={idPainel}
          className="atl-painel"
          role="dialog"
          aria-modal="false"
          aria-labelledby={idTitulo}
          aria-describedby={base ? idAviso : undefined}
          style={teto === null ? undefined : { "--atl-teto": `${teto}px` }}
          tabIndex={-1}
        >
          <header className="atl-topo">
            <PawPrint className="atl-pata" aria-hidden="true" />
            <span className="atl-rosto">
              <AtlasDesenho corte="cabeca" humor={humor} />
            </span>
            <div className="atl-nome">
              <h2 id={idTitulo}>Atlas</h2>
              <p>{tela ? `Ajuda da tela ${tela.nome}` : base?.avisos.titulo || "Ajuda do LivePet"}</p>
            </div>
            <button type="button" className="atl-fechar" aria-label="Fechar ajuda" onClick={fechar}>
              <X aria-hidden="true" />
            </button>
          </header>
          {base && (
            <p id={idAviso} className="atl-aviso-topo">
              <Info aria-hidden="true" />
              <span>{base.avisos.topo}</span>
            </p>
          )}
          <div ref={meio} className="atl-meio">
            {/* Com uma resposta aberta, a busca dá lugar ao texto. "Voltar às dúvidas" traz a busca de volta. */}
            {!pergunta && (
              <>
                <label className="atl-busca">
                  <Search aria-hidden="true" />
                  <input
                    ref={campo}
                    type="search"
                    name="atlas-busca"
                    aria-label="Buscar na ajuda"
                    placeholder="Busque sua dúvida"
                    value={consulta}
                    onChange={digitar}
                    maxLength={LIMITE_BUSCA}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    enterKeyHint="search"
                  />
                </label>
                {base && (
                  <p className="atl-nota">
                    {base.avisos.sob_busca} {base.avisos.privacidade_busca}
                  </p>
                )}
              </>
            )}
            <p className={classes("atl-vivo", !achadas.length && ajuda && "atl-so-leitor")} role="status">
              {aviso}
            </p>
            {conteudo()}
          </div>
          <footer className="atl-pe">
            <button
              type="button"
              className="atl-mov"
              role="switch"
              aria-checked={menosMovimento}
              onClick={() => aoTrocarMovimento(!menosMovimento)}
            >
              <span>Menos movimento</span>
              <span className="atl-chave" aria-hidden="true" />
            </button>
          </footer>
        </section>
      )}
    </div>
  );
};

const AtlasAjuda = () => {
  const { pathname } = useLocation();
  const liberado = useAtlasLiberado();
  const [menosMovimento, setMenosMovimento] = useState(false);
  const caminho = caminhoLimpo(pathname);

  // Só telas do tutor. Nunca na área da clínica.
  if (ehClinica(caminho)) return null;
  // O Cartão Animal serve também de página pública do QR Code: ali só aparece se a tela do tutor liberar.
  if (caminho === "/cartao" && !liberado) return null;

  return (
    <Janela key={caminho} caminho={caminho} menosMovimento={menosMovimento} aoTrocarMovimento={setMenosMovimento} />
  );
};

export default AtlasAjuda;
