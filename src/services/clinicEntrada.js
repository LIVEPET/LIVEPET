// Conversa da entrada da clínica com o servidor: entrar, cadastrar, corrigir e ver a situação.
// Cada falha vira um tipo simples, para a tela dizer o que houve sem perder o que foi digitado.
import { API_BASE_URL, getClinicAuthToken, setStoredClinicAuth } from "@/services/api";
import { clinicTokenExpiry } from "@/lib/clinicSession";
import { CAMPO_DO_SERVIDOR, corpoDoCadastro } from "@/lib/clinicaCadastro";
import { ENTRAR, ERROS } from "@/content/clinicaEntrada";

// O servidor pode estar dormindo e levar um tempo para acordar.
export const LIMITE_DE_ESPERA_MS = 70000;

export class FalhaDaEntrada extends Error {
  constructor(tipo, mensagem, extras = {}) {
    super(mensagem);
    this.name = "FalhaDaEntrada";
    this.tipo = tipo;
    Object.assign(this, extras);
  }
}

const semInternet = () => typeof navigator !== "undefined" && navigator.onLine === false;

const falhaDeRede = () => (semInternet()
  ? new FalhaDaEntrada("internet", ERROS.semInternet)
  : new FalhaDaEntrada("servidor", ERROS.servidor));

const segundosDeEspera = (resposta) => {
  const valor = Number(resposta.headers?.get?.("retry-after"));
  return Number.isFinite(valor) && valor > 0 ? Math.min(valor, 3600) : null;
};

const TEXTO_DO_CAMPO = { cnpj: ERROS.cnpj, crmvNumero: ERROS.crmvNumero, senha: ERROS.senha };

// O servidor aponta o campo recusado em detail[].loc. Texto escrito por ele ("Value error, ...")
// aparece como veio; aviso técnico em inglês vira o texto da tela.
const camposRecusados = (detalhe) => {
  const campos = {};
  if (!Array.isArray(detalhe)) return campos;
  detalhe.forEach((item) => {
    const nome = Array.isArray(item?.loc) ? item.loc[item.loc.length - 1] : null;
    const campo = CAMPO_DO_SERVIDOR[nome];
    if (!campo || campos[campo]) return;
    const proprio = /^Value error, /i.test(item?.msg || "") ? item.msg.replace(/^Value error, /i, "").trim() : "";
    campos[campo] = proprio || TEXTO_DO_CAMPO[campo] || ERROS.confira;
  });
  return campos;
};

const pedir = async (caminho, { metodo = "GET", corpo, comSessao = false } = {}) => {
  if (semInternet()) throw new FalhaDaEntrada("internet", ERROS.semInternet);
  const controle = new AbortController();
  const relogio = setTimeout(() => controle.abort(), LIMITE_DE_ESPERA_MS);
  const cabecalhos = { Accept: "application/json" };
  if (corpo !== undefined) cabecalhos["Content-Type"] = "application/json";
  if (comSessao) {
    const token = getClinicAuthToken();
    if (!token) throw new FalhaDaEntrada("sessao", ENTRAR.erroDeAcesso);
    cabecalhos.Authorization = `Bearer ${token}`;
  }

  let resposta;
  try {
    resposta = await fetch(`${API_BASE_URL}${caminho}`, {
      method: metodo,
      headers: cabecalhos,
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      signal: controle.signal,
    });
  } catch {
    throw falhaDeRede();
  } finally {
    clearTimeout(relogio);
  }

  let dados = null;
  try {
    dados = await resposta.json();
  } catch {
    dados = null;
  }

  if (resposta.ok) {
    if (!dados || typeof dados !== "object") throw new FalhaDaEntrada("resposta", ERROS.respostaInvalida);
    return dados;
  }

  const detalhe = dados?.detail;
  const status = resposta.status;
  if (status === 429) {
    throw new FalhaDaEntrada("limite", ERROS.muitasTentativas, { esperar: segundosDeEspera(resposta) });
  }
  if (status === 422) {
    const campos = camposRecusados(detalhe);
    const texto = typeof detalhe === "string" && detalhe.trim() ? detalhe.trim() : ERROS.camposRecusados;
    throw new FalhaDaEntrada("campos", texto, { campos });
  }
  if (status === 401) throw new FalhaDaEntrada("acesso", ENTRAR.erroDeAcesso, { status });
  if (status >= 500) throw falhaDeRede();
  throw new FalhaDaEntrada(
    "recusado",
    typeof detalhe === "string" && detalhe.trim() ? detalhe.trim() : ERROS.servidor,
    { status },
  );
};

/** Entra com e-mail e senha. A senha só passa por aqui: nunca é guardada no navegador. */
export const entrar = async ({ email, senha }) => {
  const dados = await pedir("/api/clinicas/login", {
    metodo: "POST",
    corpo: { email: String(email).trim().toLowerCase(), senha },
  });
  if (!dados.clinica?.id || !(clinicTokenExpiry(dados.access_token) > Date.now())) {
    throw new FalhaDaEntrada("resposta", ERROS.respostaInvalida);
  }
  setStoredClinicAuth(dados.access_token, dados.clinica);
  return dados.clinica;
};

/**
 * Envia o cadastro e já entra.
 * `podeJaExistir`: a tentativa anterior ficou sem resposta e o cadastro pode ter sido criado.
 * Nesse caso, se o servidor disser que o e-mail já existe, tentamos entrar com a senha digitada.
 */
export const cadastrar = async (cadastro, { podeJaExistir = false } = {}) => {
  try {
    await pedir("/api/clinicas/register", { metodo: "POST", corpo: corpoDoCadastro(cadastro) });
  } catch (falha) {
    if (!(podeJaExistir && falha.tipo === "recusado")) throw falha;
    try {
      return await entrar(cadastro);
    } catch {
      throw falha;
    }
  }
  return entrar(cadastro);
};

/** Corrige um cadastro recusado e devolve a clínica, de volta à conferência. */
export const corrigirCadastro = async (cadastro) => {
  try {
    const dados = await pedir("/api/clinicas/cadastro", {
      metodo: "PUT",
      corpo: corpoDoCadastro(cadastro, { comAcesso: false }),
      comSessao: true,
    });
    return dados.clinica ?? dados;
  } catch (falha) {
    throw falha.tipo === "acesso" ? new FalhaDaEntrada("sessao", falha.message) : falha;
  }
};

/** Lê a situação atual da conferência. */
export const consultarSituacao = async () => {
  try {
    const dados = await pedir("/api/clinicas/perfil", { comSessao: true });
    if (!dados.id) throw new FalhaDaEntrada("resposta", ERROS.respostaInvalida);
    return dados;
  } catch (falha) {
    throw falha.tipo === "acesso" || falha.status === 403 ? new FalhaDaEntrada("sessao", falha.message) : falha;
  }
};
