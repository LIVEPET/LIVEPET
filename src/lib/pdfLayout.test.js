import { beforeEach, describe, expect, it, vi } from "vitest";
import { exportReceiptPdf } from "@/lib/clinicBilling";
import { CLINICAL_DOCUMENT_TEMPLATES, generateClinicalDocumentPdf } from "@/pages/Clinic/ClinicDocuments";
import { generateDischargeBulletinPdf } from "@/pages/Clinic/InpatientDischargeBulletin";
import { generatePrescriptionPdf } from "@/pages/Clinic/ClinicPrescription";
import { downloadHistoryPdf } from "@/components/saude/historyPdf";
import { foraDaFolha, pdfsGerados, sobrepostos } from "@/test/pdfGravador";

vi.mock("jspdf", async (importOriginal) => {
  const { gravarPdfs } = await import("@/test/pdfGravador");
  return gravarPdfs(await importOriginal());
});

// Tudo aqui é texto de exemplo, criado só para o teste. Não são dados reais.
const longo = (texto, vezes) => Array.from({ length: vezes }, (_, i) => `${texto} (trecho ${i + 1})`).join(" ");

const NOME_CLINICA = longo("Clínica Veterinária de Exemplo com Nome Bem Comprido", 3).slice(0, 150);
const ENDERECO = longo("Avenida de Exemplo, 1000, Setor de Exemplo, Goiânia, GO", 5).slice(0, 255);
const NOME_PET = "Pet de Exemplo com um Nome Muito Mais Comprido do que o Normal";
const NOME_TUTOR = "Tutor de Exemplo com Nome e Sobrenomes Bastante Compridos para o Teste";
const NOME_VET = "Dra. Veterinária de Exemplo com Nome e Sobrenomes Bastante Compridos";

const perfil = {
  name: NOME_CLINICA,
  crmv: "CRMV-EX 00000 registro de exemplo com texto comprido",
  phone: "62900000000",
  address: ENDERECO,
  team: [{ name: NOME_VET, crmv: "CRMV-EX 11111 registro de exemplo com texto comprido" }],
};

const ultimo = () => pdfsGerados[pdfsGerados.length - 1];
// Procura no texto todo, porque um trecho pode ficar dividido entre duas linhas.
const temTexto = (doc, trecho) =>
  doc.textos
    .map((t) => t.texto)
    .join(" ")
    .includes(trecho);

const conferirFolha = (doc) => {
  expect(foraDaFolha(doc)).toEqual([]);
  expect(sobrepostos(doc)).toEqual([]);
};

describe("PDFs com texto longo", () => {
  beforeEach(() => {
    pdfsGerados.length = 0;
  });

  it("recibo: muitos itens continuam em outra página, com total e assinatura", () => {
    exportReceiptPdf({
      receiptNumber: "REC-000001",
      clinicName: NOME_CLINICA,
      crmv: "CRMV-EX 00000",
      phone: "(62) 90000-0000",
      email: "contato-de-exemplo-com-endereco-bem-comprido@clinica-de-exemplo.example",
      address: ENDERECO,
      petName: NOME_PET,
      species: "Cachorro",
      breed: "Raça de exemplo com nome comprido",
      tutorName: NOME_TUTOR,
      tutorPhone: "(62) 90000-0000",
      vetName: NOME_VET,
      serviceName: longo("Serviço de exemplo com descrição comprida", 4),
      basePrice: 150,
      extraItems: Array.from({ length: 45 }, (_, i) => ({
        descricao: i % 3 === 0 ? longo(`Item de exemplo ${i + 1} com descrição comprida`, 3) : `Item de exemplo ${i + 1}`,
        valor: 10,
      })),
      discount: 10,
      total: 590,
      paymentMethod: "PIX",
      paid: true,
      paymentDate: "14/12/2026",
    });
    const doc = ultimo();

    expect(doc.getNumberOfPages()).toBeGreaterThan(1);
    conferirFolha(doc);
    expect(temTexto(doc, "Item de exemplo 45")).toBe(true);
    expect(temTexto(doc, "VALOR TOTAL PAGO:")).toBe(true);
    expect(temTexto(doc, "Declaramos ter recebido")).toBe(true);
    // O cabeçalho da tabela aparece de novo em cada página de itens.
    expect(doc.textos.filter((t) => t.texto === "ITEM / DESCRIÇÃO").length).toBeGreaterThan(1);
    // Total, termo e assinatura ficam na mesma página.
    const pagina = (trecho) => doc.textos.findLast((t) => t.texto.includes(trecho)).pagina;
    expect(pagina("Declaramos ter recebido")).toBe(pagina("VALOR TOTAL PAGO:"));
    expect(pagina("CRMV: CRMV-EX 00000")).toBe(pagina("VALOR TOTAL PAGO:"));
  });

  it.each(CLINICAL_DOCUMENT_TEMPLATES.map((template) => [template.slug, template]))(
    "%s: texto longo passa para outra página e a assinatura sai inteira",
    (_slug, template) => {
      generateClinicalDocumentPdf({
        template,
        subject: {
          petName: NOME_PET,
          tutor: NOME_TUTOR,
          species: "Cachorro",
          breed: "Raça de exemplo com nome comprido",
          phone: "62900000000",
          vet: NOME_VET,
          date: "2026-12-14",
        },
        vitals: { peso: "12,5 kg", temperatura: "38,5 °C", fc: "100 bpm", fr: "24 mpm", mucosas: "Normocoradas", hasAny: true },
        profile: perfil,
        vetName: NOME_VET,
        bodyText: longo("Texto de exemplo do documento, sem valor clínico.", 90),
        extraNotes: longo("Observação de exemplo.", 30),
      });
      const doc = ultimo();

      expect(doc.getNumberOfPages()).toBeGreaterThan(1);
      conferirFolha(doc);
      expect(temTexto(doc, "(trecho 90)")).toBe(true);
      expect(temTexto(doc, "(trecho 30)")).toBe(true);
      const assinatura = doc.textos.filter((t) => t.texto.includes("Médico(a) Veterinário(a)"));
      expect(assinatura).toHaveLength(1);
      // Nenhum texto do corpo fica abaixo da assinatura na mesma página.
      const depois = doc.textos.filter((t) => t.pagina === assinatura[0].pagina && t.texto.includes("(trecho"));
      depois.forEach((t) => expect(t.y).toBeLessThan(assinatura[0].y - 10));
    },
  );

  it("boletim de alta: remédios, evoluções e recomendações passam para outra página", () => {
    generateDischargeBulletinPdf({
      bed: { name: "Leito de exemplo com nome comprido", sector: "Setor de exemplo" },
      occupant: {
        petName: NOME_PET,
        tutor: NOME_TUTOR,
        species: "Cachorro",
        breed: "Raça de exemplo com nome comprido",
        vet: NOME_VET,
        admittedAt: "2026-12-10",
        reason: longo("Motivo de exemplo.", 14),
        diet: longo("Dieta de exemplo.", 14),
        prescription: longo("Prescrição de exemplo.", 20),
        medicationSchedule: Array.from({ length: 30 }, (_, i) => ({
          scheduledTime: "08:00",
          medication: i % 4 === 0 ? longo(`Remédio de exemplo ${i + 1}`, 6) : `Remédio de exemplo ${i + 1}`,
          dosage: "1 dose",
          status: i % 2 ? "Administrado" : "Pendente",
          administeredAt: "08:05",
        })),
        evolutions: Array.from({ length: 22 }, (_, i) => ({
          time: "09:00",
          vet: "Dra. Exemplo",
          temperature: "38,5",
          note: longo(`Evolução de exemplo ${i + 1}.`, 6),
        })),
      },
      profile: perfil,
      dischargeNote: longo("Recomendação de exemplo.", 40),
    });
    const doc = ultimo();

    expect(doc.getNumberOfPages()).toBeGreaterThan(1);
    conferirFolha(doc);
    expect(temTexto(doc, "Remédio de exemplo 30")).toBe(true);
    expect(temTexto(doc, "Evolução de exemplo 22.")).toBe(true);
    expect(temTexto(doc, "(trecho 40)")).toBe(true);
    expect(doc.textos.filter((t) => t.texto.includes("Médico(a) Veterinário(a)"))).toHaveLength(1);
  });

  it("receita: nomes compridos quebram a linha e as orientações passam para outra página", () => {
    generatePrescriptionPdf({
      appointment: {
        petName: NOME_PET,
        tutor: NOME_TUTOR,
        species: "Cachorro",
        breed: "Raça de exemplo com nome comprido",
        phone: "62900000000",
        vet: NOME_VET,
        peso: "12.5",
        date: "2026-12-14",
        prescricao_itens: Array.from({ length: 14 }, (_, i) => ({
          nome: longo(`Remédio de exemplo ${i + 1} com nome comprido`, 3),
          concentracao: "10 mg",
          via: i % 2 ? "Uso Oral" : "Uso Tópico",
          posologia: longo("Posologia de exemplo.", 8),
          duracao: "7 dias",
        })),
        prescricao: longo("Orientação de exemplo ao tutor.", 120),
      },
      profile: perfil,
    });
    const doc = ultimo();

    expect(doc.getNumberOfPages()).toBeGreaterThan(1);
    conferirFolha(doc);
    expect(temTexto(doc, "(trecho 120)")).toBe(true);
    const assinatura = doc.textos.filter((t) => t.texto.includes("Médico(a) Veterinário(a)"));
    expect(assinatura).toHaveLength(1);
    const depois = doc.textos.filter((t) => t.pagina === assinatura[0].pagina && t.texto.includes("(trecho"));
    depois.forEach((t) => expect(t.y).toBeLessThan(assinatura[0].y - 10));
  });

  it("histórico de saúde: nome comprido do pet não passa da margem", () => {
    downloadHistoryPdf(
      { id: 1, nome: longo(NOME_PET, 2), especie: "Cachorro", raca: "SRD", sexo: "Macho" },
      Array.from({ length: 40 }, (_, i) => ({
        day: "2026-03-10",
        title: `Registro de exemplo ${i + 1}`,
        source: "Clínica de exemplo",
        lines: [longo("Linha de exemplo.", 12)],
      })),
    );
    const doc = ultimo();

    expect(doc.getNumberOfPages()).toBeGreaterThan(1);
    conferirFolha(doc);
    expect(temTexto(doc, "Registro de exemplo 40")).toBe(true);
  });

  it("documento curto continua em uma página só", () => {
    generateClinicalDocumentPdf({
      template: CLINICAL_DOCUMENT_TEMPLATES[0],
      subject: { petName: "Thor", tutor: "Maria Exemplo", species: "Cachorro", breed: "SRD", date: "2026-12-14" },
      vitals: { hasAny: false },
      profile: { name: "Clínica Exemplo", crmv: "CRMV-EX 00000", address: "Rua de Exemplo, 100" },
      vetName: "Dra. Ana Exemplo",
      bodyText: "Texto de exemplo.",
      extraNotes: "",
    });
    const doc = ultimo();

    expect(doc.getNumberOfPages()).toBe(1);
    conferirFolha(doc);
    expect(doc.arquivo).toBe("atestado-saude-thor.pdf");
  });
});
