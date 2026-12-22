import { useEffect } from "react";

/** Troca o título da aba enquanto a tela está aberta e devolve o anterior ao sair. */
export const useTituloDaPagina = (titulo) => {
  useEffect(() => {
    const anterior = document.title;
    document.title = titulo;
    return () => {
      document.title = anterior;
    };
  }, [titulo]);
};
