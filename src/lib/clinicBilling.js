/**
 * Utilitário financeiro para orçamentos, cálculo de procedimentos,
 * status de pagamento e geração de recibos em PDF (Issue #133).
 */
import { jsPDF } from "jspdf";
import { normalizeService } from "@/lib/clinicProfile";
import {
  PAGE_BOTTOM,
  PAGE_LIMIT,
  createPdfFlow,
  drawColumns,
  drawTopBand,
  measureColumns,
  wrapText,
} from "@/lib/pdfLayout";

export const PAYMENT_STATUS = {
  PAID: "Pago",
  PENDING: "Pendente",
};

export const PAYMENT_METHODS = ["PIX", "Cartão", "Dinheiro", "Outro"];

export const formatCurrency = (value) => {
  const num = typeof value === "number" ? value : parseFloat(String(value || 0).replace(/[^\d.-]/g, ""));
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    Number.isFinite(num) ? num : 0,
  );
};

/**
 * Busca o preço de um serviço cadastrado no perfil da clínica com base no nome.
 */
export const findServicePrice = (serviceName, servicesList = []) => {
  if (!serviceName || !Array.isArray(servicesList)) return null;
  const target = String(serviceName).trim().toLowerCase();

  for (const raw of servicesList) {
    const s = normalizeService(raw);
    if (s.name && s.name.trim().toLowerCase() === target) {
      return Number.isFinite(s.price) ? s.price : null;
    }
  }

  // Tenta correspondência parcial (ex: "Consulta Geral" em "Consulta")
  for (const raw of servicesList) {
    const s = normalizeService(raw);
    if (s.name) {
      const nameNorm = s.name.trim().toLowerCase();
      if (nameNorm.includes(target) || target.includes(nameNorm)) {
        return Number.isFinite(s.price) ? s.price : null;
      }
    }
  }

  return null;
};

/**
 * Calcula o valor total do atendimento a partir do serviço base, itens extras e desconto.
 */
export const calculateAppointmentTotal = ({
  basePrice = 0,
  extraItems = [],
  discount = 0,
}) => {
  const base = Number.isFinite(Number(basePrice)) ? Number(basePrice) : 0;
  const extras = Array.isArray(extraItems)
    ? extraItems.reduce((acc, item) => {
        const val = Number.isFinite(Number(item?.valor)) ? Number(item.valor) : 0;
        return acc + val;
      }, 0)
    : 0;
  const desc = Number.isFinite(Number(discount)) ? Number(discount) : 0;

  const total = Math.max(0, base + extras - desc);
  return Number(total.toFixed(2));
};

/**
 * Diz se o atendimento conta como pago: marcado "Pago", ou concluído sem estar
 * marcado "Pendente" (registros antigos, de antes de existir o status).
 */
export const isAppointmentPaid = (a) =>
  a?.status_pagamento === PAYMENT_STATUS.PAID ||
  (a?.status === "Concluído" && a?.status_pagamento !== PAYMENT_STATUS.PENDING);

/**
 * Calcula a receita acumulada total e contadores de pagamentos a partir dos agendamentos.
 */
export const computeClinicRevenue = (appointments = []) => {
  let totalRevenue = 0;
  let paidCount = 0;
  let pendingCount = 0;

  appointments.forEach((a) => {
    if (a.status === "Cancelado") return;

    const val = Number.isFinite(Number(a.valor_total))
      ? Number(a.valor_total)
      : Number.isFinite(Number(a.preco_servico))
        ? Number(a.preco_servico)
        : null;

    const isPaid = a.status_pagamento === PAYMENT_STATUS.PAID || (a.status === "Concluído" && a.status_pagamento !== PAYMENT_STATUS.PENDING && val !== null);

    if (isPaid && val !== null) {
      totalRevenue += val;
      paidCount += 1;
    } else if (a.status_pagamento === PAYMENT_STATUS.PENDING) {
      pendingCount += 1;
    }
  });

  return {
    totalRevenue: Number(totalRevenue.toFixed(2)),
    paidCount,
    pendingCount,
  };
};

/**
 * Gera um documento PDF de recibo timbrado usando jsPDF.
 */
export const exportReceiptPdf = (receiptData) => {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const {
    receiptNumber = `REC-${Date.now().toString().slice(-6)}`,
    clinicName = "Clínica Veterinária",
    crmv = "",
    phone = "",
    email = "",
    address = "",
    petName = "",
    species = "",
    breed = "",
    tutorName = "",
    tutorPhone = "",
    vetName = "",
    serviceName = "Consulta Veterinária",
    basePrice = 0,
    extraItems = [],
    discount = 0,
    total = 0,
    paymentMethod = "",
    paid = true,
    paymentDate = new Date().toLocaleDateString("pt-BR"),
  } = receiptData;

  const primaryColor = [21, 128, 61]; // #15803d verde escuro
  const flow = createPdfFlow(doc, { onNewPage: () => drawTopBand(doc) });

  // Cabeçalho da Clínica (a faixa cresce quando o nome ou o endereço ocupam mais de uma linha)
  const subHeader = [
    crmv ? `CRMV: ${crmv}` : null,
    phone ? `Tel: ${phone}` : null,
    email ? `E-mail: ${email}` : null,
  ].filter(Boolean).join("  |  ");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  const nameLines = wrapText(doc, clinicName || "LIVEPET CLÍNICA VETERINÁRIA", 182);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  const subLines = wrapText(doc, subHeader || "Atendimento Veterinário Especializado", 182);
  const addressLines = address ? wrapText(doc, address, 182) : [];
  const nameExtra = (nameLines.length - 1) * 7;
  const subExtra = (subLines.length - 1) * 4.5;
  const top = nameExtra + subExtra + Math.max(0, addressLines.length - 1) * 4.5;

  doc.setFillColor(...primaryColor);
  doc.rect(0, 0, 210, 28 + top, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  nameLines.forEach((line, index) => doc.text(line, 14, 12 + index * 7));

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  subLines.forEach((line, index) => doc.text(line, 14, 18 + nameExtra + index * 4.5));
  addressLines.forEach((line, index) => doc.text(line, 14, 23 + nameExtra + subExtra + index * 4.5));

  // Título do Recibo
  doc.setTextColor(30, 41, 59);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("RECIBO DE ATENDIMENTO VETERINÁRIO", 14, 40 + top);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(`Nº do Recibo: ${receiptNumber}  |  Emissão: ${paymentDate}`, 14, 46 + top);

  // Linha separadora
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.5);
  doc.line(14, 50 + top, 196, 50 + top);

  // Dados do Paciente e Tutor (Bloco em 2 colunas; texto longo quebra dentro da coluna)
  const boxRow = (bold) => () => {
    doc.setTextColor(30, 41, 59);
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(9);
  };
  const box = measureColumns(
    doc,
    [
      { y: 60 + top, step: 4.2, style: boxRow(true), cells: ["DADOS DO PACIENTE", "DADOS DO TUTOR / RESPONSÁVEL"] },
      { y: 66 + top, step: 4.2, style: boxRow(false), cells: [`Nome do Pet: ${petName || "—"}`, `Nome: ${tutorName || "—"}`] },
      {
        y: 72 + top,
        step: 4.2,
        style: boxRow(false),
        cells: [`Espécie / Raça: ${species || "—"} · ${breed || "—"}`, `Contato: ${tutorPhone || "—"}`],
      },
      {
        y: 78 + top,
        step: 4.2,
        style: boxRow(false),
        cells: [`Veterinário(a): ${vetName || "Equipe da Clínica"}`, `Data do Atendimento: ${paymentDate}`],
      },
    ],
    [86, 84],
  );
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, 54 + top, 182, 30 + box.extra, 2, 2, "F");
  drawColumns(doc, box.placed, [18, 108]);

  // Tabela de Serviços e Itens
  let currentY = 94 + top + box.extra;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(30, 41, 59);
  doc.text("DISCRIMINAÇÃO DOS SERVIÇOS & PROCEDIMENTOS", 14, currentY);

  currentY += 4;
  const tableHeader = () => {
    doc.setFillColor(241, 245, 249);
    doc.rect(14, currentY, 182, 7, "F");
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(71, 85, 105);
    doc.text("ITEM / DESCRIÇÃO", 18, currentY + 4.8);
    doc.text("VALOR", 175, currentY + 4.8, { align: "right" });
    currentY += 7;
  };
  tableHeader();

  // Uma linha da tabela: a descrição quebra antes da coluna do valor e,
  // quando a folha acaba, a tabela continua na página seguinte com o mesmo cabeçalho.
  const tableRow = (description, value, height, color) => {
    const rowStyle = () => {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(...color);
    };
    rowStyle();
    const lines = wrapText(doc, description, 120);
    const rowHeight = height + (lines.length - 1) * 4.2;
    if (currentY + rowHeight > PAGE_BOTTOM) {
      currentY = flow.newPage();
      tableHeader();
      rowStyle();
    }
    lines.forEach((line, index) => doc.text(line, 18, currentY + 5 + index * 4.2));
    doc.text(value, 175, currentY + 5, { align: "right" });
    currentY += rowHeight;
  };

  // Item Principal (Serviço Base)
  tableRow(`Serviço: ${serviceName}`, formatCurrency(basePrice), 8, [15, 23, 42]);

  // Procedimentos / Itens Extras
  if (Array.isArray(extraItems) && extraItems.length > 0) {
    extraItems.forEach((extra) => {
      if (!extra?.descricao) return;
      tableRow(extra.descricao, formatCurrency(extra.valor || 0), 7, [15, 23, 42]);
    });
  }

  // Desconto (se houver)
  if (discount > 0) {
    tableRow("Desconto Concedido", `- ${formatCurrency(discount)}`, 7, [220, 38, 38]);
  }

  doc.setDrawColor(226, 232, 240);
  doc.line(14, currentY + 2, 196, currentY + 2);
  currentY += 8;

  // Total, termo de quitação e assinatura ficam juntos na mesma página.
  const statement = paid
    ? "Declaramos ter recebido o valor acima discriminado referente aos serviços veterinários prestados."
    : "Valor acima discriminado referente aos serviços veterinários prestados. Pagamento ainda não recebido.";
  doc.setFont("helvetica", "italic");
  doc.setFontSize(8);
  const statementLines = wrapText(doc, statement, 182);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  const signerLines = wrapText(doc, vetName || clinicName, 150);
  const crmvLines = crmv ? wrapText(doc, `CRMV: ${crmv}`, 150) : [];
  const statementExtra = (statementLines.length - 1) * 4;
  const closingHeight = 62 + statementExtra + (signerLines.length + crmvLines.length) * 4;
  if (currentY + closingHeight > PAGE_LIMIT) {
    currentY = flow.newPage() + 4;
  }

  // Bloco de Total e Pagamento
  doc.setFillColor(240, 253, 244);
  doc.roundedRect(110, currentY, 86, 22, 2, 2, "F");
  doc.setTextColor(21, 128, 61);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text(paid ? "VALOR TOTAL PAGO:" : "VALOR TOTAL:", 114, currentY + 7);
  doc.setFontSize(14);
  doc.text(formatCurrency(total), 192, currentY + 8, { align: "right" });

  doc.setFontSize(8.5);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(71, 85, 105);
  doc.text(
    paid ? `Status: PAGO${paymentMethod ? ` via ${paymentMethod}` : ""}` : "Status: PAGAMENTO PENDENTE",
    114,
    currentY + 16,
  );

  // Termo de Quitação & Assinatura
  currentY += 38;
  doc.setFont("helvetica", "italic");
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  statementLines.forEach((line, index) => doc.text(line, 14, currentY + index * 4));

  currentY += 24 + statementExtra;
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.5);
  doc.line(65, currentY, 145, currentY);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  [...signerLines, ...crmvLines].forEach((line, index) =>
    doc.text(line, 105, currentY + 4 + index * 4, { align: "center" }),
  );

  return doc;
};
