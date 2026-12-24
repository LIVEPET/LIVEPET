import { useEffect, useSyncExternalStore } from "react";

// Há telas em que a ajuda (Atlas) só pode aparecer quando a própria tela libera.
// Exemplo: o Cartão Animal aberto pelo tutor libera; a página aberta pelo QR Code não.
// O aviso fica só na memória da página.
let liberacoes = 0;
const ouvintes = new Set();
const avisar = () => ouvintes.forEach((ouvinte) => ouvinte());
const assinar = (ouvinte) => {
  ouvintes.add(ouvinte);
  return () => ouvintes.delete(ouvinte);
};

export const useAtlasLiberado = () => useSyncExternalStore(assinar, () => liberacoes > 0);

// Coloque dentro da tela que libera a ajuda. Não desenha nada.
export const AtlasLiberado = () => {
  useEffect(() => {
    liberacoes += 1;
    avisar();
    return () => {
      liberacoes -= 1;
      avisar();
    };
  }, []);
  return null;
};
