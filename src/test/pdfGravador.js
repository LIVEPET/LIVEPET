/**
 * Apoio de teste: usa o jsPDF de verdade e anota onde cada texto foi escrito
 * (página, altura e bordas), para conferir se o PDF cabe na folha A4.
 *
 * Uso no teste:
 *   vi.mock("jspdf", async (importOriginal) => gravarPdfs(await importOriginal()));
 */
export const pdfsGerados = [];

export const gravarPdfs = (real) => {
  const Real = real.jsPDF;

  function Gravador(...args) {
    const doc = new Real(...args);
    const textos = [];
    const escrever = doc.text.bind(doc);

    doc.text = (texto, x, y, opcoes, ...resto) => {
      const tamanho = doc.getFontSize();
      const passo = (tamanho * 1.15 * 25.4) / 72;
      (Array.isArray(texto) ? texto : [texto]).forEach((linha, indice) => {
        const largura = doc.getTextWidth(String(linha));
        const alinhamento = opcoes?.align || "left";
        const esquerda = alinhamento === "right" ? x - largura : alinhamento === "center" ? x - largura / 2 : x;
        textos.push({
          pagina: doc.getNumberOfPages(),
          texto: String(linha),
          y: y + indice * passo,
          esquerda,
          direita: esquerda + largura,
        });
      });
      return escrever(texto, x, y, opcoes, ...resto);
    };

    doc.save = (nome) => {
      doc.arquivo = nome;
      return doc;
    };
    doc.textos = textos;
    pdfsGerados.push(doc);
    return doc;
  }
  Gravador.API = Real.API;

  return { ...real, jsPDF: Gravador, default: Gravador };
};

/** Textos que passam da área útil da folha A4 (210 x 297 mm). */
export const foraDaFolha = (doc, { esquerda = 13, direita = 197, topo = 5, base = 290 } = {}) =>
  doc.textos.filter(
    (t) => t.esquerda < esquerda - 0.01 || t.direita > direita + 0.01 || t.y < topo || t.y > base,
  );

/** Pares de textos escritos um por cima do outro (mesma página, mesma linha). */
export const sobrepostos = (doc) => {
  const pares = [];
  doc.textos.forEach((a, i) => {
    doc.textos.slice(i + 1).forEach((b) => {
      if (a.pagina !== b.pagina || Math.abs(a.y - b.y) >= 2.5) return;
      const cruzamento = Math.min(a.direita, b.direita) - Math.max(a.esquerda, b.esquerda);
      if (cruzamento > 0.5) pares.push([a.texto, b.texto]);
    });
  });
  return pares;
};
