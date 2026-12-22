import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useClinicAuth } from "@/contexts/clinicAuth";
import { CADASTRO_VAZIO, clinicaAprovada } from "@/lib/clinicaCadastro";
import { cadastrar, entrar } from "@/services/clinicEntrada";
import { ABAS, CADASTRO, ENTRAR, ERROS } from "@/content/clinicaEntrada";
import { useTituloDaPagina } from "@/hooks/useTituloDaPagina";
import Moldura from "@/components/clinica-entrada/Moldura";
import { CampoDeSenha, CampoDeTexto } from "@/components/clinica-entrada/Campo";
import FormularioDaClinica from "@/components/clinica-entrada/FormularioDaClinica";
import { guardarRascunho, lerRascunho, limparRascunho } from "@/components/clinica-entrada/rascunho";

const DEMORA_MS = 8000;

// Texto para cada tipo de falha. O que foi digitado nunca é apagado.
const textoDaFalha = (falha) => {
  if (falha?.tipo === "limite") return ERROS.muitasTentativas;
  if (falha?.name === "FalhaDaEntrada" && falha.message) return falha.message;
  return ERROS.servidor;
};

const ClinicLogin = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { logout } = useClinicAuth();
  const modo = location.hash === "#cadastro" ? "cadastrar" : "entrar";

  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [faltas, setFaltas] = useState({});
  const [cadastro, setCadastro] = useState(() => ({ ...CADASTRO_VAZIO, ...lerRascunho() }));
  const [enviando, setEnviando] = useState(false);
  const [demora, setDemora] = useState(false);
  const [erro, setErro] = useState("");
  const [errosDoServidor, setErrosDoServidor] = useState(null);
  const podeJaExistir = useRef(false);
  const tituloRef = useRef(null);
  const jaAbriu = useRef(false);

  useTituloDaPagina(modo === "entrar" ? ENTRAR.tituloDaPagina : CADASTRO.tituloDaPagina);

  // Ao voltar do cadastro para o entrar, o foco vai para o título da tela.
  useEffect(() => {
    if (jaAbriu.current && modo === "entrar") tituloRef.current?.focus();
    jaAbriu.current = true;
  }, [modo]);

  // Rascunho do cadastro (sem a senha) nesta aba, para não perder o que foi digitado.
  useEffect(() => {
    guardarRascunho(cadastro);
  }, [cadastro]);

  const trocarModo = (novo) => {
    setErro("");
    navigate({ pathname: location.pathname, search: location.search, hash: novo === "cadastrar" ? "#cadastro" : "" }, { state: location.state });
  };

  const comEspera = async (tarefa) => {
    setEnviando(true);
    setErro("");
    setDemora(false);
    const relogio = setTimeout(() => setDemora(true), DEMORA_MS);
    try {
      await tarefa();
    } finally {
      clearTimeout(relogio);
      setDemora(false);
      setEnviando(false);
    }
  };

  const seguir = (clinica) => {
    if (!clinicaAprovada(clinica)) {
      navigate("/clinica/aguardando", { replace: true });
      return;
    }
    toast.success(ENTRAR.liberado(clinica.nome));
    const de = location.state?.from;
    const destino = de?.pathname?.startsWith("/clinica/") && !["/clinica/entrar", "/clinica/aguardando"].includes(de.pathname)
      ? `${de.pathname}${de.search || ""}${de.hash || ""}` : "/clinica";
    navigate(destino, { replace: true });
  };

  const aoEntrar = (evento) => {
    evento.preventDefault();
    if (enviando) return;
    const novas = {
      email: email.trim() ? undefined : ERROS.faltaCampo,
      senha: senha ? undefined : ERROS.faltaCampo,
    };
    setFaltas(novas);
    if (novas.email || novas.senha) {
      document.getElementById(novas.email ? "ec-entrar-email" : "ec-entrar-senha")?.focus();
      return;
    }
    comEspera(async () => {
      try {
        logout();
        const clinica = await entrar({ email, senha });
        setSenha("");
        // Entrou em uma conta: o rascunho de um cadastro deixado nesta aba não fica para a próxima pessoa.
        setCadastro({ ...CADASTRO_VAZIO });
        limparRascunho();
        seguir(clinica);
      } catch (falha) {
        setErro(falha?.tipo === "campos" ? ENTRAR.erroDeAcesso : textoDaFalha(falha));
      }
    });
  };

  const aoCadastrar = () => comEspera(async () => {
    setErrosDoServidor(null);
    try {
      logout();
      const clinica = await cadastrar(cadastro, { podeJaExistir: podeJaExistir.current });
      setCadastro({ ...CADASTRO_VAZIO });
      limparRascunho();
      toast.success(CADASTRO.enviado);
      seguir(clinica);
    } catch (falha) {
      // Sem resposta clara, o cadastro pode ter sido criado: a próxima tentativa leva isso em conta.
      podeJaExistir.current = falha?.tipo !== "campos" && falha?.tipo !== "recusado";
      if (falha?.tipo === "campos") setErrosDoServidor(falha.campos || {});
      setErro(textoDaFalha(falha));
    }
  });

  if (modo === "cadastrar") {
    return (
      <Moldura faixa="baixa">
        <FormularioDaClinica
          dados={cadastro}
          aoMudar={(parte) => setCadastro((antes) => ({ ...antes, ...parte }))}
          aoEnviar={aoCadastrar}
          enviando={enviando}
          erroGeral={erro}
          demora={demora}
          errosDoServidor={errosDoServidor}
          aoSairDoInicio={() => trocarModo("entrar")}
          apoioDoInicio={CADASTRO.apoio()}
          botaoFinal={CADASTRO.enviar()}
          focarAoAbrir
        />
      </Moldura>
    );
  }

  return (
    <Moldura faixa="alta">
      <div className="ec-passo">
        <div className="ec-abas" role="group" aria-label={ABAS.rotulo}>
          <button type="button" aria-pressed="true">{ABAS.entrar}</button>
          <button type="button" aria-pressed="false" onClick={() => trocarModo("cadastrar")}>{ABAS.cadastrar}</button>
        </div>
        <h1 ref={tituloRef} tabIndex={-1} className="ec-titulo font-display">{ENTRAR.titulo}</h1>
        <p className="ec-apoio">{ENTRAR.apoio}</p>

        <form className="ec-form" onSubmit={aoEntrar} noValidate>
          <CampoDeTexto
            id="ec-entrar-email"
            rotulo={ENTRAR.email}
            erro={faltas.email}
            type="email"
            inputMode="email"
            autoCapitalize="none"
            autoComplete="username"
            placeholder={ENTRAR.emailExemplo}
            maxLength={254}
            value={email}
            onChange={(e) => { setEmail(e.target.value); setFaltas((antes) => ({ ...antes, email: undefined })); }}
          />
          <CampoDeSenha
            id="ec-entrar-senha"
            rotulo={ENTRAR.senha}
            erro={faltas.senha}
            avisaCapsLock
            autoComplete="current-password"
            placeholder={ENTRAR.senhaExemplo}
            maxLength={128}
            value={senha}
            onChange={(e) => { setSenha(e.target.value); setFaltas((antes) => ({ ...antes, senha: undefined })); }}
          />

          {erro ? <p role="alert" className="ec-alerta">{erro}</p> : null}
          <p role="status" className={demora && enviando ? "ec-nota" : "sr-only"}>{demora && enviando ? ERROS.demora : ""}</p>

          <button type="submit" className="ec-btn" disabled={enviando}>
            {enviando ? <Loader2 className="ec-gira" aria-hidden="true" /> : null}
            {enviando ? ENTRAR.enviando : ENTRAR.botao}
          </button>
          <p className="ec-link">
            {ENTRAR.semCadastro}{" "}
            <button type="button" onClick={() => trocarModo("cadastrar")}>{ENTRAR.cadastrar}</button>
          </p>
        </form>
      </div>
    </Moldura>
  );
};

export default ClinicLogin;
