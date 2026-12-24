// Itens das barras de navegação (topo no computador, rodapé no celular e tablet).

export const SIGNUP_PATH = "/login?tab=signup";

// Vitrine Pet congelada a pedido do dono: a tela, o código e os dados continuam
// guardados. Para voltar, basta trocar para true.
export const VITRINE_ATIVA = false;

// Atlas (ajuda do tutor, etapa A). false = o botão e a base não carregam para ninguém.
export const ATLAS_ATIVO = true;

// Nesta fase a ajuda aparece só para as contas desta lista (número da conta no LivePet).
// Lista vazia = não aparece para ninguém.
export const ATLAS_CONTAS = [22];

// Diz se a conta que entrou vê a ajuda. Sem conta (sem login), não vê.
export const contaVeAtlas = (conta) => Number.isInteger(conta?.id) && ATLAS_CONTAS.includes(conta.id);

export const publicNavItems = [
  { label: "Início", to: "/" },
  { label: "Pedigree", to: "/pedigree" },
  { label: "Parcerias", to: "/parcerias" },
];

export const memberNavItems = [
  { label: "Início", to: "/" },
  { label: "Pets", to: "/pets" },
  // Curtidas e mensagens ainda não existem, por isso o aviso.
  { label: "MatchPet", to: "/matchpet", soon: true },
  ...(VITRINE_ATIVA ? [{ label: "Vitrine Pet", to: "/vitrine-pet" }] : []),
  { label: "Parcerias", to: "/parcerias" },
];

export const isActivePath = (pathname, to) => {
  if (to === "/") return pathname === "/";
  if (to === "/pets") {
    return (
      pathname.startsWith("/pets") ||
      pathname.startsWith("/saude") ||
      pathname.startsWith("/historico-medico") ||
      pathname === "/tasks" ||
      pathname === "/cartao" ||
      pathname.startsWith("/pedigree")
    );
  }
  if (to === "/vitrine-pet") {
    return pathname.startsWith("/vitrine-pet") || pathname.startsWith("/filhotes");
  }
  return pathname.startsWith(to);
};
