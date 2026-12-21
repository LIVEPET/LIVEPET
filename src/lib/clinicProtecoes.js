// Regras pequenas das proteções da clínica: ficha na lista de arquivados e código do QR do pet.

const limpo = (texto) => String(texto ?? "").trim().toLowerCase();

/** Mesmo pet e mesmo tutor formam a mesma ficha. */
export const chaveDaFicha = (petName, tutor) => `${limpo(petName)}|${limpo(tutor)}`;

/**
 * Junta os atendimentos arquivados por ficha e tira as fichas que continuam na lista de pacientes.
 * Devolve, por ficha: chave, nome, espécie, tutor, quando foi arquivada (o mais recente) e os atendimentos.
 */
export const fichasArquivadas = (arquivados = [], pacientes = []) => {
  const ativas = new Set(pacientes.map((p) => chaveDaFicha(p.name, p.tutor)));
  const fichas = new Map();
  arquivados.forEach((a) => {
    const chave = chaveDaFicha(a.petName, a.tutor);
    if (ativas.has(chave)) return;
    const ficha = fichas.get(chave) || {
      chave,
      name: a.petName,
      species: a.species || "",
      tutor: a.tutor || "",
      arquivadoEm: null,
      atendimentos: [],
    };
    ficha.atendimentos.push(a);
    if (a.arquivadoEm && (!ficha.arquivadoEm || a.arquivadoEm > ficha.arquivadoEm)) ficha.arquivadoEm = a.arquivadoEm;
    fichas.set(chave, ficha);
  });
  return [...fichas.values()];
};

/**
 * "21/12/2026 às 14:30", no horário do aparelho, ou vazio se a data não vier.
 * O servidor marca a hora em UTC; se ela vier sem fuso, é lida como UTC.
 */
export const quandoArquivou = (iso) => {
  const texto = String(iso ?? "").trim();
  const comFuso = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(texto) || !texto.includes("T") ? texto : `${texto}Z`;
  const data = texto ? new Date(comFuso) : null;
  if (!data || Number.isNaN(data.getTime())) return "";
  const dia = data.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
  const hora = data.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return `${dia} às ${hora}`;
};

export const CODIGO_DO_PET = {
  vazio: "Cole o link do Cartão Animal ou digite o código do QR do pet.",
  numero:
    "Só o número do pet não serve. É preciso o código do QR: peça ao tutor para tocar em \"Copiar link\" no Cartão Animal e enviar para você.",
  linkSemCodigo: "Este link não traz o código do pet. Peça ao tutor o link copiado no Cartão Animal.",
  formato: "O código do QR não tem espaços. Cole o link inteiro ou só o código.",
  naoAchado: "Não achamos um pet com este código. Confira com o tutor se o link foi copiado inteiro.",
  limite: "Limite de 20 pedidos por hora atingido. Espere cerca de uma hora e tente de novo.",
  espera:
    "Ainda não dá para pedir o vínculo deste pet. Depois de uma recusa ou de um vínculo desfeito, a espera é de 7 dias.",
};

// O código do QR tem sempre 32 caracteres, de 0 a 9 e de a a f.
const FORMATO_DO_CODIGO = /^[0-9a-f]{32}$/i;

/**
 * Lê o que a clínica digitou ou colou e devolve { codigo } ou { erro }.
 * Aceita só o código sozinho ou o link do cartão do pet (/cartao?token=...) com o código nesse formato.
 * Qualquer outra coisa, como o link de outro site, fica na tela: nada é enviado.
 */
export const lerCodigoDoPet = (entrada) => {
  const texto = String(entrada ?? "").trim();
  if (!texto) return { erro: CODIGO_DO_PET.vazio };
  if (FORMATO_DO_CODIGO.test(texto)) return { codigo: texto.toLowerCase() };
  if (/\s/.test(texto)) return { erro: CODIGO_DO_PET.formato };

  const pareceLink = /^(https?:\/\/|www\.)/i.test(texto) || /[/?]/.test(texto);
  if (!pareceLink) return { erro: CODIGO_DO_PET.numero };

  const semFragmento = texto.split("#")[0];
  const corte = semFragmento.indexOf("?");
  const caminho = corte === -1 ? semFragmento : semFragmento.slice(0, corte);
  const consulta = corte === -1 ? "" : semFragmento.slice(corte + 1);
  const codigo = (new URLSearchParams(consulta).get("token") || "").trim();
  if (!codigo) return { erro: CODIGO_DO_PET.linkSemCodigo };
  // Link de outro lugar, ou código fora do formato: não é o link do Cartão Animal.
  if (!/(^|\/)cartao\/?$/i.test(caminho) || !FORMATO_DO_CODIGO.test(codigo)) return { erro: CODIGO_DO_PET.numero };
  return { codigo: codigo.toLowerCase() };
};

/** Texto para a clínica quando o servidor recusa o pedido de vínculo. */
export const erroDoPedidoDeVinculo = (err) => {
  if (err?.status === 404) return CODIGO_DO_PET.naoAchado;
  // 429 tem dois motivos: espera de 7 dias depois de recusado ou desfeito, ou limite de pedidos por hora.
  if (err?.status === 429) return /7 dias/i.test(err?.message || "") ? CODIGO_DO_PET.espera : CODIGO_DO_PET.limite;
  return err?.message || "Não foi possível enviar o pedido. Verifique sua conexão e tente de novo.";
};

/** Textos das confirmações de arquivar (conferidos pela equipe em 21/12/2026). */
export const ARQUIVAR = {
  atendimento: "Ele sai da agenda e das listas, mas continua guardado. Você pode restaurar na lista de arquivados.",
  pacienteComVinculo:
    "O paciente sai das listas, os registros ficam guardados e o vínculo com o tutor é encerrado. Restaurar não devolve o vínculo: faça um novo pedido e espere o tutor aprovar.",
  // Vale quando não há vínculo aprovado; cobre também a ficha com pedido ainda sem resposta.
  pacienteSemVinculo:
    "O paciente sai das listas, mas os registros ficam guardados e podem ser restaurados. Se houver pedido ou vínculo desta ficha com o tutor, ele é encerrado e restaurar não o devolve.",
};

/** Textos de desfazer o vínculo, na tela do tutor (conferidos pela equipe em 21/12/2026). */
export const DESFAZER_VINCULO = {
  oQueMuda:
    "A clínica deixa de ver o cadastro e o histórico do seu pet no painel, mas guarda os atendimentos que ela registrou. Quem tiver o QR code, inclusive a clínica, continua vendo a página pública do pet (foto, nome, espécie e vacinas registradas) e os botões para falar com você, se houver telefone no seu perfil.",
  novoAcesso: "Para ter acesso de novo, a clínica precisa esperar 7 dias e enviar outro pedido. Você precisa aprovar.",
  jaMudou: "Este vínculo já tinha mudado. A lista foi atualizada.",
  naoAchado: "Este vínculo não foi encontrado. A lista foi atualizada.",
  falhou: "Não foi possível desfazer o vínculo agora. Tente de novo em instantes.",
};

/**
 * Clínicas que têm acesso aprovado a um pet, uma linha por clínica.
 * Qualquer outra situação (pendente, recusado, desfeito, cancelado, encerrado_clinica) fica de fora.
 */
export const clinicasComAcesso = (pedidos, petId) => {
  const vistas = new Set();
  return (Array.isArray(pedidos) ? pedidos : []).filter((p) => {
    if (!p || p.status !== "aprovado" || p.pet_id == null || String(p.pet_id) !== String(petId)) return false;
    const chave = String(p.clinic_id ?? `pedido-${p.id}`);
    if (vistas.has(chave)) return false;
    vistas.add(chave);
    return true;
  });
};
