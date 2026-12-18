// Textos dos Termos de Uso e da Política de Privacidade: entram só nesta pasta.
//
// Enquanto não houver texto final, as páginas mostram "Texto em preparação" e o
// cadastro não envia o aceite. Para publicar, preencha os três juntos:
//   termos.md e privacidade.md: troque a linha PREENCHER pelo texto completo,
//           começando por "# Título", sem campos {ASSIM} por preencher;
//   PUBLICACAO.versao: uma só para os dois textos, igual à do servidor.
import { camposUsados, pendencias } from "@/lib/legalText";
import termos from "./termos.md?raw";
import privacidade from "./privacidade.md?raw";

export const DOCUMENTOS = {
  termos: { titulo: "Termos de Uso", caminho: "/termos", texto: termos },
  privacidade: { titulo: "Política de Privacidade", caminho: "/privacidade", texto: privacidade },
};

export const PUBLICACAO = { versao: "" };

const completo = ({ texto }) =>
  Boolean(texto.trim()) && !camposUsados(texto).length && !pendencias(texto).length;

// Trava: só há o que aceitar com a versão e os dois textos completos.
export const versaoDosTermos = () =>
  PUBLICACAO.versao && Object.values(DOCUMENTOS).every(completo) ? PUBLICACAO.versao : null;
