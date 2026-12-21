// Rascunho do cadastro da clínica: fica só nesta aba (sessionStorage) e some ao fechar.
// A senha nunca entra aqui.
import { CADASTRO_VAZIO } from "@/lib/clinicaCadastro";

const CHAVE = "livepet_clinica_cadastro_rascunho";
const CAMPOS = Object.keys(CADASTRO_VAZIO).filter((campo) => campo !== "senha");

export const lerRascunho = () => {
  try {
    const guardado = JSON.parse(window.sessionStorage.getItem(CHAVE) || "null");
    if (!guardado || typeof guardado !== "object") return {};
    return Object.fromEntries(CAMPOS
      .filter((campo) => typeof guardado[campo] === typeof CADASTRO_VAZIO[campo])
      .map((campo) => [campo, guardado[campo]]));
  } catch {
    return {};
  }
};

export const guardarRascunho = (cadastro) => {
  try {
    const semSenha = Object.fromEntries(CAMPOS.map((campo) => [campo, cadastro[campo]]));
    const vazio = CAMPOS.every((campo) => semSenha[campo] === CADASTRO_VAZIO[campo]);
    if (vazio) window.sessionStorage.removeItem(CHAVE);
    else window.sessionStorage.setItem(CHAVE, JSON.stringify(semSenha));
  } catch {
    /* armazenamento indisponível: segue sem rascunho */
  }
};

export const limparRascunho = () => {
  try {
    window.sessionStorage.removeItem(CHAVE);
  } catch {
    /* armazenamento indisponível */
  }
};
