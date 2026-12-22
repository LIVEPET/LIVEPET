// Textos dos Termos de Uso e da Política de Privacidade: entram só nesta pasta.
//
// Sem texto completo ou sem versão, as páginas mostram "Texto em preparação" e o
// cadastro não envia o aceite. Ao mudar um texto, mude os três juntos:
//   termos.md e privacidade.md: texto completo, começando por "# Título", sem
//           campos {ASSIM} por preencher nem marcas de trabalho entre colchetes;
//   PUBLICACAO.versao: uma só para os dois textos, igual à do servidor.
// "destaques" são as seções de aviso, mostradas em quadro próprio.
import { camposUsados, marcasInternas, pendencias } from "@/lib/legalText";
import termos from "./termos.md?raw";
import privacidade from "./privacidade.md?raw";

export const DOCUMENTOS = {
  termos: { titulo: "Termos de Uso", caminho: "/termos", texto: termos, destaques: ["secao-5"] },
  privacidade: {
    titulo: "Política de Privacidade",
    caminho: "/privacidade",
    texto: privacidade,
    destaques: ["secao-2"],
  },
};

export const PUBLICACAO = { versao: "1.0" };

const completo = ({ texto }) =>
  Boolean(texto.trim()) &&
  !camposUsados(texto).length &&
  !pendencias(texto).length &&
  !marcasInternas(texto).length;

// Trava: só há o que aceitar com a versão e os dois textos completos.
export const versaoDosTermos = () =>
  PUBLICACAO.versao && Object.values(DOCUMENTOS).every(completo) ? PUBLICACAO.versao : null;
