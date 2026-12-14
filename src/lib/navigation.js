// Itens das barras de navegação (topo no computador, rodapé no celular e tablet).

export const SIGNUP_PATH = "/login?tab=signup";

export const publicNavItems = [
  { label: "Início", to: "/" },
  { label: "Vitrine Pet", to: "/vitrine-pet" },
  { label: "Parcerias", to: "/parcerias" },
];

export const memberNavItems = [
  { label: "Início", to: "/" },
  { label: "Pets", to: "/pets" },
  { label: "Saúde", to: "/saude" },
  // Curtidas e mensagens ainda não existem, por isso o aviso.
  { label: "MatchPet", to: "/matchpet", soon: true },
  { label: "Vitrine Pet", to: "/vitrine-pet" },
  { label: "Parcerias", to: "/parcerias" },
];

export const isActivePath = (pathname, to) => {
  if (to === "/") return pathname === "/";
  if (to === "/pets") {
    return (
      pathname.startsWith("/pets") ||
      pathname === "/tasks" ||
      pathname === "/cartao" ||
      pathname.startsWith("/pedigree")
    );
  }
  if (to === "/saude") {
    return pathname.startsWith("/saude") || pathname.startsWith("/historico-medico");
  }
  if (to === "/vitrine-pet") {
    return pathname.startsWith("/vitrine-pet") || pathname.startsWith("/filhotes");
  }
  return pathname.startsWith(to);
};
