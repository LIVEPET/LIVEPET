import { jsPDF } from "jspdf";
import { fileSlug, wrapText } from "@/lib/pdfLayout";

// Mesmas medidas do cartão impresso (em mm).
const CARD = { x: 12, y: 12, width: 130, padding: 5, gap: 4, photo: 28, qr: 27.5 };
const GREEN = [11, 93, 59];
const INK = [15, 23, 42];

export const PET_CARD_TEXT = {
  brand: "LivePet · Cartão Animal",
  hint: "Achou? Aponte a câmera para o QR Code.",
};

/**
 * Monta o PDF do cartão com o mesmo conteúdo da versão impressa:
 * foto, nome, resumo (espécie, raça e sexo) e QR Code. Sem dados do tutor.
 * `photo` e `qr` são imagens já prontas (data URL); a foto pode faltar.
 */
export const buildPetCardPdf = ({ name, summary, photo, qr }) => {
  // compress: o QR Code é uma imagem sem perda; sem isso o arquivo passa de 1 MB.
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const left = CARD.x + CARD.padding;
  const textX = photo ? left + CARD.photo + CARD.gap : left;
  const qrX = CARD.x + CARD.width - CARD.padding - CARD.qr;
  const textWidth = qrX - CARD.gap - textX;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  const nameLines = wrapText(doc, name, textWidth);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  const summaryLines = summary ? wrapText(doc, summary, textWidth) : [];
  doc.setFontSize(8);
  const hintLines = wrapText(doc, PET_CARD_TEXT.hint, textWidth);

  const textHeight = 4 + nameLines.length * 7 + summaryLines.length * 4.6 + 2 + hintLines.length * 3.6;
  const inner = Math.max(CARD.photo, textHeight);
  const top = CARD.y + CARD.padding;

  doc.setDrawColor(...GREEN);
  doc.setLineWidth(0.5);
  doc.roundedRect(CARD.x, CARD.y, CARD.width, inner + CARD.padding * 2, 4, 4, "S");

  if (photo) doc.addImage(photo, "JPEG", left, top + (inner - CARD.photo) / 2, CARD.photo, CARD.photo);
  doc.addImage(qr, "PNG", qrX, top + (inner - CARD.qr) / 2, CARD.qr, CARD.qr);

  let y = top + (inner - textHeight) / 2 + 3;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(...GREEN);
  doc.text(PET_CARD_TEXT.brand.toUpperCase(), textX, y);
  y += 7.2;

  doc.setFontSize(18);
  doc.setTextColor(...INK);
  nameLines.forEach((line, index) => doc.text(line, textX, y + index * 7));
  y += (nameLines.length - 1) * 7 + 5;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  summaryLines.forEach((line, index) => doc.text(line, textX, y + index * 4.6));
  y += summaryLines.length * 4.6 + 1.6;

  doc.setFontSize(8);
  hintLines.forEach((line, index) => doc.text(line, textX, y + index * 3.6));

  return doc;
};

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    if (/^https?:/i.test(src)) image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Imagem não carregou"));
    image.src = src;
  });

const newCanvas = (size) => {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, size, size);
  return { canvas, context };
};

/** Foto quadrada com corte central e cantos arredondados, como no cartão impresso. */
const squarePhoto = async (src, size = 600) => {
  const image = await loadImage(src);
  const { canvas, context } = newCanvas(size);
  const radius = (size * 3) / CARD.photo;
  context.beginPath();
  context.moveTo(radius, 0);
  context.arcTo(size, 0, size, size, radius);
  context.arcTo(size, size, 0, size, radius);
  context.arcTo(0, size, 0, 0, radius);
  context.arcTo(0, 0, size, 0, radius);
  context.closePath();
  context.clip();
  const width = image.naturalWidth || size;
  const height = image.naturalHeight || size;
  const side = Math.min(width, height);
  context.drawImage(image, (width - side) / 2, (height - side) / 2, side, side, 0, 0, size, size);
  return canvas.toDataURL("image/jpeg", 0.9);
};

/** O QR Code que já está na tela, transformado em imagem para o PDF. */
const qrImage = async (svg, size = 600) => {
  const source = new XMLSerializer().serializeToString(svg);
  const image = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`);
  const { canvas, context } = newCanvas(size);
  context.imageSmoothingEnabled = false;
  context.drawImage(image, 0, 0, size, size);
  return canvas.toDataURL("image/png");
};

/** Gera e baixa o PDF do cartão. Se a foto não puder ser lida, o cartão sai sem ela. */
export const downloadPetCardPdf = async ({ name, summary, photoUrl, qrSvg }) => {
  if (!qrSvg) throw new Error("QR Code não encontrado");
  const [photo, qr] = await Promise.all([squarePhoto(photoUrl).catch(() => null), qrImage(qrSvg)]);
  const doc = buildPetCardPdf({ name, summary, photo, qr });
  doc.save(`cartao-${fileSlug(name)}.pdf`);
  return doc;
};
