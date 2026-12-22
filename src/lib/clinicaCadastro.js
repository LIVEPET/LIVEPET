// Regras do cadastro da clínica que não dependem da tela: CNPJ, CRMV, situação da conferência.
import { isValidPhone } from "@/lib/phone";

export const UFS = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA",
  "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
];

// CNPJ: 14 posições. As 12 primeiras aceitam letras e números; as 2 últimas são números.
export const limparCnpj = (valor) => String(valor ?? "").toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 14);

export const formatarCnpj = (valor) => {
  const c = limparCnpj(valor);
  return [
    c.slice(0, 2),
    c.length > 2 ? `.${c.slice(2, 5)}` : "",
    c.length > 5 ? `.${c.slice(5, 8)}` : "",
    c.length > 8 ? `/${c.slice(8, 12)}` : "",
    c.length > 12 ? `-${c.slice(12, 14)}` : "",
  ].join("");
};

// Dígito verificador por módulo 11. Cada posição vale o código ASCII menos 48
// (0 a 9 continuam 0 a 9; A vale 17, B vale 18 e assim por diante).
const digitoCnpj = (base) => {
  let peso = 2;
  let soma = 0;
  for (let i = base.length - 1; i >= 0; i -= 1) {
    soma += (base.charCodeAt(i) - 48) * peso;
    peso = peso === 9 ? 2 : peso + 1;
  }
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
};

export const cnpjValido = (valor) => {
  const c = limparCnpj(valor);
  if (!/^[0-9A-Z]{12}[0-9]{2}$/.test(c)) return false;
  if (/^(.)\1{13}$/.test(c)) return false;
  const primeiro = digitoCnpj(c.slice(0, 12));
  const segundo = digitoCnpj(c.slice(0, 12) + primeiro);
  return c.slice(12) === `${primeiro}${segundo}`;
};

// A tela pede estado e número separados; o servidor recebe "CRMV-UF 12345".
// O número tem de 1 a 8 dígitos, como o servidor aceita.
export const DIGITOS_DO_CRMV = 8;
const NUMERO_DO_CRMV = new RegExp(`^\\d{1,${DIGITOS_DO_CRMV}}$`);
export const montarCrmv = (uf, numero) => `CRMV-${uf} ${String(numero).trim()}`;

export const separarCrmv = (crmv) => {
  const partes = /^CRMV[-\s/]*([A-Za-z]{2})[\s-]*(\d+)$/i.exec(String(crmv ?? "").trim());
  const uf = partes ? partes[1].toUpperCase() : "";
  return UFS.includes(uf) ? { uf, numero: partes[2] } : { uf: "", numero: "" };
};

// O servidor aceita senha de até 100 caracteres; o campo da tela não deixa passar disso.
export const TAMANHO_MAXIMO_DA_SENHA = 100;
// As regras da senha são as mesmas que o servidor cobra no cadastro da clínica:
// de 6 a 100 caracteres, uma letra de A a Z (sem acento) e um número.
export const regrasDaSenha = (senha) => {
  const texto = String(senha ?? "");
  const tamanho = Array.from(texto).length;
  return {
    tamanho: tamanho >= 6 && tamanho <= TAMANHO_MAXIMO_DA_SENHA,
    letra: /[A-Za-z]/.test(texto),
    numero: /\p{Nd}/u.test(texto),
  };
};
export const senhaValida = (senha) => Object.values(regrasDaSenha(senha)).every(Boolean);
export const emailValido = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email ?? "").trim());

/**
 * Situação da conferência do cadastro.
 * Resposta sem "conferencia" vem de servidor antigo e vale como aprovada.
 * Situação desconhecida fica como aguardando: na dúvida, o painel não abre.
 */
export const situacaoDaClinica = (clinica) => {
  const conferencia = clinica?.conferencia;
  if (conferencia === undefined || conferencia === null) return "aprovada";
  const situacao = typeof conferencia === "object" ? conferencia.situacao : conferencia;
  return situacao === "aprovada" || situacao === "recusada" ? situacao : "aguardando";
};

export const clinicaAprovada = (clinica) => situacaoDaClinica(clinica) === "aprovada";

export const CADASTRO_VAZIO = {
  nome: "", semCnpj: false, cnpj: "", cidade: "", uf: "", telefone: "",
  responsavel: "", crmvUf: "", crmvNumero: "", email: "", senha: "",
};

// Devolve { campo: chaveDoErro } com o que falta em cada passo. Vazio = pode seguir.
export const errosDoPasso = (passo, d) => {
  const erros = {};
  if (passo === 1) {
    if (d.nome.trim().length < 2) erros.nome = "faltaCampo";
    if (!d.semCnpj) {
      if (!limparCnpj(d.cnpj)) erros.cnpj = "faltaCnpj";
      else if (!cnpjValido(d.cnpj)) erros.cnpj = "cnpj";
    }
    if (d.cidade.trim().length < 2) erros.cidade = "faltaCampo";
    if (!d.uf) erros.uf = "faltaCampo";
    if (!d.telefone.trim()) erros.telefone = "faltaCampo";
    else if (!isValidPhone(d.telefone)) erros.telefone = "confira";
  }
  if (passo === 2) {
    if (d.responsavel.trim().length < 2) erros.responsavel = "faltaCampo";
    if (!d.crmvUf) erros.crmvUf = "crmvUf";
    if (!NUMERO_DO_CRMV.test(d.crmvNumero.trim())) erros.crmvNumero = "crmvNumero";
  }
  if (passo === 3) {
    if (!d.email.trim()) erros.email = "faltaCampo";
    else if (!emailValido(d.email)) erros.email = "confira";
    if (!senhaValida(d.senha)) erros.senha = "senha";
  }
  return erros;
};

// Corpo enviado ao servidor, com os nomes combinados.
export const corpoDoCadastro = (d, { comAcesso = true } = {}) => ({
  nome: d.nome.trim(),
  sem_cnpj: Boolean(d.semCnpj),
  cnpj: d.semCnpj ? null : limparCnpj(d.cnpj),
  cidade: d.cidade.trim(),
  uf: d.uf,
  responsavel_nome: d.responsavel.trim(),
  crmv: montarCrmv(d.crmvUf, d.crmvNumero),
  telefone: d.telefone.trim(),
  ...(comAcesso ? { email: d.email.trim().toLowerCase(), senha: d.senha } : {}),
});

// Em qual campo da tela mostrar um erro que o servidor apontou.
export const CAMPO_DO_SERVIDOR = {
  nome: "nome", sem_cnpj: "cnpj", cnpj: "cnpj", cidade: "cidade", uf: "uf", telefone: "telefone",
  responsavel_nome: "responsavel", crmv: "crmvNumero", email: "email", senha: "senha",
};

export const PASSO_DO_CAMPO = {
  nome: 1, cnpj: 1, cidade: 1, uf: 1, telefone: 1,
  responsavel: 2, crmvUf: 2, crmvNumero: 2,
  email: 3, senha: 3,
};

// Preenche o formulário com o que o servidor já tem, para corrigir e enviar de novo.
export const cadastroDaClinica = (clinica) => {
  const crmv = separarCrmv(clinica?.crmv);
  return {
    ...CADASTRO_VAZIO,
    nome: clinica?.nome || "",
    semCnpj: clinica?.sem_cnpj === true || (clinica?.sem_cnpj === undefined && !clinica?.cnpj),
    cnpj: formatarCnpj(clinica?.cnpj || ""),
    cidade: clinica?.cidade || "",
    uf: UFS.includes(clinica?.uf) ? clinica.uf : "",
    telefone: clinica?.telefone || "",
    responsavel: clinica?.responsavel_nome || "",
    crmvUf: crmv.uf,
    crmvNumero: crmv.numero,
    email: clinica?.email || "",
  };
};
