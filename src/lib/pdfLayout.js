/**
 * Apoio para montar PDFs A4 (medidas em mm) com quebra de linha e de página.
 * Usado pelos documentos da clínica, pelo cartão do pet e pela ficha de pedigree.
 */

export const PAGE_TOP = 20;
/** Última altura em que uma linha de texto ainda pode começar. */
export const PAGE_BOTTOM = 282;
/** Última altura que um bloco inteiro (assinatura, total) pode ocupar. */
export const PAGE_LIMIT = 287;

const GREEN = [21, 128, 61];

/** Distância que o jsPDF usa entre duas linhas do mesmo bloco. */
export const linePitch = (fontSize) => (fontSize * 1.15 * 25.4) / 72;

/** Divide o texto em linhas que cabem na largura, com a fonte que está ativa. */
export const wrapText = (doc, text, width) => {
  const lines = doc.splitTextToSize(String(text ?? ""), width);
  return Array.isArray(lines) ? lines : [String(lines)];
};

/** Faixa verde do topo, repetida em toda página. */
export const drawTopBand = (doc, height = 8) => {
  doc.setFillColor(...GREEN);
  doc.rect(0, 0, 210, height, "F");
};

/**
 * Escreve um texto que pode ocupar mais de uma linha. A primeira fica em `y`.
 * Devolve quanto o conteúdo seguinte precisa descer.
 */
export const drawWrapped = (doc, text, x, y, width, step, options) => {
  const lines = wrapText(doc, text, width);
  lines.forEach((line, index) => doc.text(line, x, y + index * step, options));
  return (lines.length - 1) * step;
};

/**
 * Mede linhas de um quadro com colunas. Cada linha: { y, step, style, cells }.
 * Uma célula longa empurra as linhas de baixo.
 */
export const measureColumns = (doc, rows, widths) => {
  let extra = 0;
  const placed = rows.map((row) => {
    row.style();
    const cells = row.cells.map((text, index) => (text == null ? [] : wrapText(doc, text, widths[index])));
    const item = { ...row, cells, y: row.y + extra };
    extra += (Math.max(1, ...cells.map((lines) => lines.length)) - 1) * row.step;
    return item;
  });
  return { placed, extra };
};

export const drawColumns = (doc, placed, xs) => {
  placed.forEach((row) => {
    row.style();
    row.cells.forEach((lines, index) =>
      lines.forEach((line, n) => doc.text(line, xs[index], row.y + n * row.step)),
    );
  });
};

/** Controla a troca de página de um documento. */
export const createPdfFlow = (doc, { top = PAGE_TOP, bottom = PAGE_BOTTOM, onNewPage } = {}) => {
  const newPage = () => {
    doc.addPage();
    onNewPage?.();
    return top;
  };

  return {
    newPage,

    /** Se um bloco de `height` mm não cabe a partir de `y`, começa outra página. */
    fit: (y, height = 0) => (y + height > bottom ? newPage() : y),

    /**
     * Escreve as linhas uma a uma, trocando de página quando a folha acaba.
     * `advance` é o espaço por linha que o documento reserva depois do bloco.
     * Devolve a altura em que o conteúdo seguinte começa.
     */
    lines: (lines, x, y, { size, advance, options } = {}) => {
      const pitch = linePitch(size);
      let start = y;
      let count = 0;
      lines.forEach((line) => {
        if (start + count * pitch > bottom) {
          start = newPage();
          count = 0;
        }
        doc.text(line, x, start + count * pitch, options);
        count += 1;
      });
      const reserve = Math.min(lines.length, 8) * ((advance ?? pitch) - pitch);
      return start + count * pitch + reserve;
    },
  };
};

/**
 * Assinaturas no fim do documento, sempre inteiras: se não cabem, vão para outra página.
 * columns: [{ from, to, name, role }]. Devolve a altura da linha de assinatura.
 */
export const drawSignatures = (doc, flow, y, { columns, nameSize, gap, floor, width }) => {
  const setName = () => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(nameSize);
    doc.setTextColor(30, 40, 35);
  };
  const setRole = () => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(100, 110, 105);
  };

  setName();
  const names = columns.map((column) => wrapText(doc, column.name, width));
  setRole();
  const roles = columns.map((column) => wrapText(doc, column.role, width));
  const nameExtra = (Math.max(...names.map((lines) => lines.length)) - 1) * 4.5;
  const roleExtra = (Math.max(...roles.map((lines) => lines.length)) - 1) * 4;
  const height = 10 + nameExtra + roleExtra;

  let sigY = Math.max(y + gap, floor);
  if (sigY + height > PAGE_LIMIT) {
    sigY = y + 15 + height <= PAGE_LIMIT ? PAGE_LIMIT - height : flow.newPage() + 25;
  }

  doc.setDrawColor(120, 130, 125);
  columns.forEach((column) => doc.line(column.from, sigY, column.to, sigY));

  setName();
  columns.forEach((column, index) => {
    const center = (column.from + column.to) / 2;
    names[index].forEach((line, n) => doc.text(line, center, sigY + 5 + n * 4.5, { align: "center" }));
  });
  setRole();
  columns.forEach((column, index) => {
    const center = (column.from + column.to) / 2;
    roles[index].forEach((line, n) =>
      doc.text(line, center, sigY + 10 + nameExtra + n * 4, { align: "center" }),
    );
  });

  return sigY;
};

/** Nome de arquivo simples: sem acento, espaço ou símbolo. */
export const fileSlug = (text, fallback = "pet") =>
  String(text ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 60)
    .replace(/^-+|-+$/g, "") || fallback;
