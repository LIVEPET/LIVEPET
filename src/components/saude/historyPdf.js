import jsPDF from "jspdf";
import { toBR } from "./healthData";

/** Cópia do histórico em PDF, para levar à consulta. */
export const downloadHistoryPdf = (pet, entries) => {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const width = doc.internal.pageSize.getWidth();
  const margin = 15;
  let y = 50;

  const write = (text, { size = 10, bold = false, gray = false } = {}) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(gray ? 100 : 30);
    for (const line of doc.splitTextToSize(text, width - margin * 2)) {
      if (y > 280) {
        doc.addPage();
        y = 20;
      }
      doc.text(line, margin, y);
      y += size * 0.5;
    }
  };

  // Nome longo: o título ocupa mais linhas e a faixa verde cresce junto.
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  const titleLines = doc.splitTextToSize(`LivePet · Saúde de ${pet.nome}`, width - margin * 2);
  const extra = (titleLines.length - 1) * 7.5;
  y += extra;

  doc.setFillColor(14, 103, 61);
  doc.rect(0, 0, width, 34 + extra, "F");
  doc.setTextColor(255);
  titleLines.forEach((line, index) => doc.text(line, margin, 17 + index * 7.5));
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(
    `Emitido em ${new Date().toLocaleDateString("pt-BR")} · Número do pet na LivePet: ${pet.id}`,
    margin,
    26 + extra,
  );

  const details = [pet.especie, pet.raca, pet.sexo].filter(Boolean).join(" · ");
  if (details) write(details, { size: 11 });
  y += 4;

  if (entries.length === 0) write("Nenhum registro até o momento.");
  for (const entry of entries) {
    write(`${toBR(entry.day)}  ${entry.title}`, { size: 11, bold: true });
    if (entry.source) write(entry.source, { gray: true });
    entry.lines.forEach((line) => write(line));
    y += 4;
  }

  doc.save(`saude-${pet.nome.toLowerCase()}.pdf`);
};
