// Telas do tutor que a ajuda conhece (Atlas, etapa A).
// Usa só o caminho da página (pathname). Nunca lê o que vem depois de "?" no endereço.

// Únicos destinos aceitos no botão "ir para a tela". Qualquer outro valor é ignorado.
export const DESTINOS = [
  "/",
  "/#faq",
  "/login",
  "/login?tab=signup",
  "/pets",
  "/pets/novo",
  "/tasks",
  "/tasks/nova",
  "/saude",
  "/cartao",
  "/pedigree",
  "/matchpet",
  "/parcerias",
  "/perfil",
  "/perfil/editar",
  "/termos",
  "/privacidade",
];

export const destinoSeguro = (rota) => typeof rota === "string" && DESTINOS.includes(rota);

export const caminhoLimpo = (pathname) => String(pathname ?? "/").toLowerCase().replace(/\/+$/, "") || "/";

export const ehClinica = (caminho) => caminho === "/clinica" || caminho.startsWith("/clinica/");

// Telas que dividem a ajuda com a tela principal.
const FILHAS = [
  [/^\/pets\/[^/]+\/editar$/, "/pets/novo"],
  [/^\/tasks\/nova$/, "/tasks"],
  [/^\/perfil\/editar$/, "/perfil"],
];

const foraDaBase = (caminho, base) =>
  (base.rotas_fora_da_base || []).some(({ rota }) =>
    rota.endsWith("/*")
      ? caminho === rota.slice(0, -2) || caminho.startsWith(rota.slice(0, -1))
      : caminho === rota,
  );

// Devolve { rota, nome } da tela atual, ou null quando a tela não tem dúvidas próprias.
export function telaAtual(pathname, base) {
  const caminho = caminhoLimpo(pathname);
  if (foraDaBase(caminho, base)) return null;
  const rotas = new Map(base.perguntas.map((p) => [p.rota, p.tela]));
  let rota = rotas.has(caminho) ? caminho : null;
  if (!rota) {
    const filha = FILHAS.find(([padrao]) => padrao.test(caminho));
    rota = filha ? filha[1] : "*";
  }
  return rotas.has(rota) ? { rota, nome: rotas.get(rota) } : null;
}
