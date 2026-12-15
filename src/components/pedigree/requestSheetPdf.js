import { jsPDF } from "jspdf";
import { createPdfFlow, fileSlug, wrapText } from "@/lib/pdfLayout";
import { SHEET_TEXT } from "./sheetText";

const LEFT = 14;
const WIDTH = 182;
const LABEL_WIDTH = WIDTH * 0.38;
const INK = [15, 23, 42];
const GREEN = [11, 93, 59];
const AMBER = [180, 83, 9];
const GRID = [148, 163, 184];
const ROW_STEP = 4.4;

/**
 * Monta o PDF da ficha do pedido, com o mesmo conteúdo da ficha impressa.
 * Só usa o que já está na tela; nada é salvo nem enviado.
 */
export const buildRequestSheetPdf = ({ entity, situation, groups, price }) => {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const flow = createPdfFlow(doc, { top: 20, bottom: 283 });
  const font = (style, size, color = INK) => {
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
    doc.setTextColor(...color);
  };

  font("bold", 9, GREEN);
  doc.text(SHEET_TEXT.brand.toUpperCase(), LEFT, 18);

  font("bold", 17);
  let y = flow.lines(wrapText(doc, situation, WIDTH), LEFT, 26, { size: 17 }) - 3;

  // Aviso: este papel não é o documento oficial.
  font("bold", 10);
  const warning = wrapText(doc, SHEET_TEXT.warning, WIDTH - 6);
  const warningHeight = warning.length * ROW_STEP + 4;
  doc.setDrawColor(...AMBER);
  doc.setLineWidth(0.4);
  doc.rect(LEFT, y, WIDTH, warningHeight);
  warning.forEach((line, index) => doc.text(line, LEFT + 3, y + 5.2 + index * ROW_STEP));
  y += warningHeight + 7;

  doc.text(SHEET_TEXT.entity, LEFT, y);
  const labelWidth = doc.getTextWidth(`${SHEET_TEXT.entity} `);
  font("normal", 10);
  y = flow.lines(wrapText(doc, entity.name, WIDTH - labelWidth), LEFT + labelWidth, y, { size: 10, advance: ROW_STEP });

  const table = (title, rows) => {
    const measured = rows.map(([label, value]) => {
      font("bold", 10);
      const labels = wrapText(doc, label, LABEL_WIDTH - 4);
      font("normal", 10);
      const values = value ? wrapText(doc, value, WIDTH - LABEL_WIDTH - 4) : [];
      return { labels, values, height: Math.max(labels.length, values.length, 1) * ROW_STEP + 2.6 };
    });

    // O título fica junto da primeira linha da tabela.
    y = flow.fit(y + 3, 6 + (measured[0]?.height || 0));
    font("bold", 11);
    doc.text(title, LEFT, y + 3);
    y += 5.5;

    measured.forEach((row) => {
      y = flow.fit(y, row.height);
      doc.setDrawColor(...GRID);
      doc.setLineWidth(0.2);
      doc.rect(LEFT, y, LABEL_WIDTH, row.height);
      doc.rect(LEFT + LABEL_WIDTH, y, WIDTH - LABEL_WIDTH, row.height);
      font("bold", 10);
      row.labels.forEach((line, index) => doc.text(line, LEFT + 2, y + 4.3 + index * ROW_STEP));
      font("normal", 10);
      row.values.forEach((line, index) => doc.text(line, LEFT + LABEL_WIDTH + 2, y + 4.3 + index * ROW_STEP));
      y += row.height;
    });
  };

  groups.forEach(([title, rows]) => table(title, rows));
  if (price?.rows?.length > 0) table(SHEET_TEXT.price, price.rows);

  // Linhas para preencher à mão e rodapé, juntos na mesma página.
  font("normal", 8);
  const foot = wrapText(doc, `${SHEET_TEXT.foot} ${entity.site[1]}`, WIDTH);
  y = flow.fit(y, 31 + foot.length * 3.6);
  [SHEET_TEXT.signer, SHEET_TEXT.signature].forEach((label) => {
    y += 11;
    font("normal", 10);
    doc.text(label, LEFT, y);
    doc.setDrawColor(...INK);
    doc.setLineWidth(0.3);
    doc.line(LEFT, y + 2, LEFT + WIDTH, y + 2);
    y += 2;
  });
  font("normal", 8);
  foot.forEach((line, index) => doc.text(line, LEFT, y + 6 + index * 3.6));

  return doc;
};

export const downloadRequestSheetPdf = (sheet, petName) => {
  const doc = buildRequestSheetPdf(sheet);
  doc.save(`ficha-pedigree-${fileSlug(petName)}.pdf`);
  return doc;
};
