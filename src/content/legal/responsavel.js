// Dados do responsável pelo LivePet, mostrados nos Termos de Uso, na Política
// de Privacidade, no Aviso de Cookies e na página "Esqueci minha senha".
//
// ENQUANTO HOUVER CAMPO VAZIO AQUI, essas páginas mostram "Página em preparação"
// no site publicado. Preencha entre as aspas. Tudo o que for escrito aqui fica
// público na internet.

export const RESPONSAVEL = {
  NOME: "", // nome ou razão social
  DOCUMENTO: "", // CPF ou CNPJ
  ENDERECO: "", // endereço completo
  EMAIL: "", // e-mail de atendimento e privacidade (recebe também "esqueci a senha")
};

// O que cada campo significa (aparece na marca de pendência do rascunho).
export const DESCRICOES = {
  NOME: "nome ou razão social",
  DOCUMENTO: "CPF ou CNPJ",
  ENDERECO: "endereço",
  EMAIL: "e-mail de atendimento",
};

/** Campos que ainda faltam para as páginas poderem aparecer. */
export const camposFaltando = (dados = RESPONSAVEL) =>
  Object.keys(DESCRICOES).filter((campo) => !String(dados[campo] ?? "").trim());
