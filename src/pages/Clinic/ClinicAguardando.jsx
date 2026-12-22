import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useClinicAuth } from "@/contexts/clinicAuth";
import { useClinic } from "@/contexts/ClinicContext";
import { useConferencia } from "@/hooks/useConferencia";
import { cadastroDaClinica, clinicaAprovada, formatarCnpj, situacaoDaClinica } from "@/lib/clinicaCadastro";
import { consultarSituacao, corrigirCadastro } from "@/services/clinicEntrada";
import { CADASTRO, ENTRAR, ERROS, ESPERA, RECUSA } from "@/content/clinicaEntrada";
import { useTituloDaPagina } from "@/hooks/useTituloDaPagina";
import Moldura from "@/components/clinica-entrada/Moldura";
import SalaDeEspera from "@/components/clinica-entrada/SalaDeEspera";
import FormularioDaClinica from "@/components/clinica-entrada/FormularioDaClinica";
import { limparRascunho } from "@/components/clinica-entrada/rascunho";

const DEMORA_MS = 8000;
// Tempo para a porta do desenho abrir antes de o painel entrar.
const PORTA_MS = 900;

const DadosEnviados = ({ clinica }) => {
  const d = ESPERA.dados;
  const linhas = [
    [d.nome, clinica.nome],
    [d.cnpj, clinica.sem_cnpj === true ? d.semCnpj : clinica.cnpj && formatarCnpj(clinica.cnpj)],
    [d.cidade, [clinica.cidade, clinica.uf].filter(Boolean).join(" / ")],
    [d.responsavel, clinica.responsavel_nome],
    [d.crmv, clinica.crmv],
    [d.telefone, clinica.telefone],
    [d.email, clinica.email],
  ];
  return (
    <section id="ec-dados" className="ec-dados" aria-labelledby="ec-dados-titulo">
      <h2 id="ec-dados-titulo">{d.titulo}</h2>
      <dl>
        {linhas.map(([nome, valor]) => (
          <div key={nome}>
            <dt>{nome}</dt>
            <dd>{valor || d.vazio}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
};

/**
 * Sala de espera da clínica: cadastro aguardando a conferência ou recusado.
 * Só mostra o que o servidor respondeu. Quando ele aprova, o painel abre sozinho.
 */
const ClinicAguardando = () => {
  const { status, clinic, error, retry, logout } = useClinicAuth();
  const { refreshData } = useClinic();
  const [vista, setVista] = useState(null);
  const [aviso, setAviso] = useState("");
  const [anuncio, setAnuncio] = useState("");
  const [mostraDados, setMostraDados] = useState(false);
  const [corrigindo, setCorrigindo] = useState(false);
  const [correcao, setCorrecao] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [demora, setDemora] = useState(false);
  const [erro, setErro] = useState("");
  const [errosDoServidor, setErrosDoServidor] = useState(null);
  const tituloRef = useRef(null);
  const focarTitulo = useRef(false);
  const avisouLiberacao = useRef(false);

  // A resposta mais nova do servidor vale mais que a guardada na sessão.
  const atual = vista && clinic && vista.id !== clinic.id ? clinic : (vista ?? clinic);
  const situacao = atual ? situacaoDaClinica(atual) : null;
  const liberada = situacao === "aprovada";
  const painelPronto = status === "authenticated" && clinicaAprovada(clinic);

  useTituloDaPagina(situacao === "recusada" ? RECUSA.tituloDaPagina : ESPERA.tituloDaPagina);

  const sair = useCallback(() => {
    limparRascunho();
    logout();
  }, [logout]);

  const perderSessao = useCallback(() => {
    toast.error(ERROS.sessaoAcabou);
    sair();
  }, [sair]);

  const { vendo, verDeNovo } = useConferencia({
    ativa: situacao === "aguardando" && !corrigindo,
    aoReceber: setVista,
    aoPerderSessao: perderSessao,
  });

  // Quando a sessão traz uma leitura nova do servidor, ela passa a valer.
  useEffect(() => {
    if (clinic) {
      setVista(null);
      avisouLiberacao.current = false;
    }
  }, [clinic]);

  // A situação mudou com a tela aberta: avisa quem usa leitor de tela.
  const situacaoAnterior = useRef(null);
  useEffect(() => {
    if (situacaoAnterior.current && situacao && situacaoAnterior.current !== situacao) {
      if (situacao === "recusada") setAnuncio(RECUSA.titulo);
      if (situacao === "aprovada") setAnuncio(ENTRAR.liberado(atual?.nome));
      setAviso("");
      setMostraDados(false);
    }
    if (situacao) situacaoAnterior.current = situacao;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [situacao]);

  // Aprovada com a tela aberta: a porta abre e o painel entra sozinho.
  useEffect(() => {
    if (!liberada || painelPronto || avisouLiberacao.current) return undefined;
    avisouLiberacao.current = true;
    toast.success(ENTRAR.liberado(atual?.nome));
    const relogio = setTimeout(() => {
      retry();
      Promise.resolve(refreshData?.()).catch(() => {});
    }, PORTA_MS);
    return () => clearTimeout(relogio);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liberada, painelPronto]);

  useEffect(() => {
    if (focarTitulo.current) {
      focarTitulo.current = false;
      tituloRef.current?.focus();
    }
  });

  if (status === "anonymous") return <Navigate to="/clinica/entrar" replace />;
  if (painelPronto && liberada) return <Navigate to="/clinica" replace />;

  if (status === "error") {
    return (
      <Moldura faixa="sem">
        <div role="alert" className="ec-alerta">{error}</div>
        <div className="ec-botoes">
          <button type="button" className="ec-btn" onClick={retry}>{ESPERA.tentarDeNovo}</button>
          <button type="button" className="ec-btn ec-sec" onClick={sair}>{ESPERA.sair}</button>
        </div>
      </Moldura>
    );
  }

  if (!atual) {
    return (
      <Moldura faixa="sem">
        <p role="status" className="ec-texto">{ESPERA.carregando}</p>
      </Moldura>
    );
  }

  const verSituacao = async () => {
    if (vendo) return;
    setAviso("");
    const resposta = await verDeNovo();
    if (!resposta) return;
    if (resposta.falha) {
      if (resposta.falha.tipo !== "sessao") setAviso(resposta.falha.tipo === "limite" ? ERROS.muitasTentativas : ESPERA.semResposta);
    } else if (situacaoDaClinica(resposta.clinica) === "aguardando") {
      setAviso(ESPERA.continua);
    }
  };

  const abrirCorrecao = () => {
    setCorrecao(cadastroDaClinica(atual));
    setErro("");
    setErrosDoServidor(null);
    setCorrigindo(true);
  };

  const fecharCorrecao = () => {
    setCorrigindo(false);
    focarTitulo.current = true;
  };

  const enviarCorrecao = async () => {
    setEnviando(true);
    setErro("");
    setErrosDoServidor(null);
    setDemora(false);
    const relogio = setTimeout(() => setDemora(true), DEMORA_MS);
    try {
      let nova = await corrigirCadastro(correcao);
      if (!nova?.id || !nova.conferencia) nova = await consultarSituacao();
      setVista(nova);
      toast.success(CADASTRO.enviado);
      fecharCorrecao();
    } catch (falha) {
      if (falha?.tipo === "sessao") {
        perderSessao();
        return;
      }
      // O servidor avisou que o cadastro já foi aprovado: lê a situação de novo e segue para o painel.
      if (falha?.status === 409) {
        try {
          setVista(await consultarSituacao());
          fecharCorrecao();
          return;
        } catch (outra) {
          if (outra?.tipo === "sessao") {
            perderSessao();
            return;
          }
        }
      }
      if (falha?.tipo === "campos") setErrosDoServidor(falha.campos || {});
      setErro(falha?.tipo === "limite" ? ERROS.muitasTentativas
        : falha?.name === "FalhaDaEntrada" && falha.message ? falha.message : ERROS.servidor);
    } finally {
      clearTimeout(relogio);
      setDemora(false);
      setEnviando(false);
    }
  };

  const motivo = String(atual.conferencia?.motivo || "").trim();
  const caixaDoMotivo = motivo ? <p className="ec-motivo"><b>{RECUSA.motivo}</b> {motivo}</p> : null;

  if (situacao === "recusada" && corrigindo && correcao) {
    return (
      <Moldura faixa="baixa">
        <FormularioDaClinica
          dados={correcao}
          aoMudar={(parte) => setCorrecao((antes) => ({ ...antes, ...parte }))}
          passos={[1, 2]}
          aoEnviar={enviarCorrecao}
          enviando={enviando}
          erroGeral={erro}
          demora={demora}
          errosDoServidor={errosDoServidor}
          aoSairDoInicio={fecharCorrecao}
          tituloDoInicio={RECUSA.titulo}
          botaoFinal={RECUSA.enviar}
          antesDosCampos={caixaDoMotivo}
          focarAoAbrir
        />
      </Moldura>
    );
  }

  return (
    <Moldura faixa="sem">
      <div className="ec-sala-caixa"><SalaDeEspera situacao={situacao} /></div>
      <p role="status" className="sr-only">{anuncio}</p>

      {liberada && (
        <>
          <h1 ref={tituloRef} tabIndex={-1} className="ec-titulo font-display">{ENTRAR.liberado(atual.nome)}</h1>
          <p className="ec-texto ec-abrindo">
            <Loader2 className="ec-gira" aria-hidden="true" />
            {ESPERA.abrindo}
          </p>
        </>
      )}

      {situacao === "recusada" && (
        <>
          <h1 ref={tituloRef} tabIndex={-1} className="ec-titulo font-display">{RECUSA.titulo}</h1>
          {caixaDoMotivo}
          <p className="ec-texto">{RECUSA.texto}</p>
          <div className="ec-botoes">
            <button type="button" className="ec-btn" onClick={abrirCorrecao}>{RECUSA.botao}</button>
            <button type="button" className="ec-btn ec-sec" onClick={sair}>{ESPERA.sair}</button>
          </div>
        </>
      )}

      {situacao === "aguardando" && (
        <>
          <h1 ref={tituloRef} tabIndex={-1} className="ec-titulo font-display">{ESPERA.titulo}</h1>
          <p className="ec-texto">{ESPERA.texto(atual.conferencia?.avisa_por_email === true)}</p>
          <div className="ec-botoes">
            <button
              type="button"
              className="ec-btn"
              aria-expanded={mostraDados}
              aria-controls="ec-dados"
              onClick={() => setMostraDados((antes) => !antes)}
            >
              {mostraDados ? ESPERA.esconderDados : ESPERA.verDados}
            </button>
            {mostraDados && <DadosEnviados clinica={atual} />}
            <button type="button" className="ec-btn ec-sec" aria-busy={vendo} onClick={verSituacao}>
              {vendo ? <Loader2 className="ec-gira" aria-hidden="true" /> : null}
              {vendo ? ESPERA.vendo : ESPERA.verDeNovo}
            </button>
            <button type="button" className="ec-btn ec-sec" onClick={sair}>{ESPERA.sair}</button>
          </div>
          <p role="status" className="ec-situacao">{aviso}</p>
        </>
      )}
    </Moldura>
  );
};

export default ClinicAguardando;
