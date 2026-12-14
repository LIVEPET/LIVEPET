import { describe, expect, it } from "vitest";
import { dateBR, phoneBR } from "@/lib/clinicFormat";

describe("dateBR", () => {
  it("mostra a data no formato dd/mm/aaaa", () => {
    expect(dateBR("2026-12-13")).toBe("13/12/2026");
  });

  it("troca a data dentro de um texto e mantém o resto", () => {
    expect(dateBR("2026-12-13 · 09:00")).toBe("13/12/2026 · 09:00");
  });

  it("usa o dia local quando a data vem com hora", () => {
    const iso = new Date(2026, 11, 13, 22, 30).toISOString();
    expect(dateBR(iso)).toBe("13/12/2026");
  });

  it("não mexe no que já está pronto ou não é data", () => {
    expect(dateBR("13/12/2026")).toBe("13/12/2026");
    expect(dateBR("Hoje")).toBe("Hoje");
    expect(dateBR("—")).toBe("—");
  });

  it("devolve vazio quando não há data", () => {
    expect(dateBR("")).toBe("");
    expect(dateBR(null)).toBe("");
    expect(dateBR(undefined)).toBe("");
  });
});

describe("phoneBR", () => {
  it("põe a máscara em celular e fixo", () => {
    expect(phoneBR("11900000000")).toBe("(11) 90000-0000");
    expect(phoneBR("1133334444")).toBe("(11) 3333-4444");
  });

  it("mantém o telefone que já tem máscara", () => {
    expect(phoneBR("(11) 90000-0000")).toBe("(11) 90000-0000");
  });

  it("não mexe em valor vazio ou fora do padrão", () => {
    expect(phoneBR("—")).toBe("—");
    expect(phoneBR("Não informado")).toBe("Não informado");
    expect(phoneBR("+351 912 345 678")).toBe("+351 912 345 678");
    expect(phoneBR(null)).toBe("");
  });
});
