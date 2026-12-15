import { describe, expect, it } from "vitest";
import { emPedacos, interpretar, textoDaTela } from "./voz";

describe("comandos de voz", () => {
  it.each([
    ["abrir meus pets", "/pets"],
    ["Ir para Saúde", "/saude"],
    ["quero adicionar um pet", "/pets/novo"],
    ["tarefas", "/tasks"],
    ["cartão do pet", "/cartao"],
    ["página inicial", "/"],
  ])("%s", (frase, destino) => {
    expect(interpretar(frase)).toMatchObject({ acao: "ir", valor: destino });
  });

  it("entende tema, leitura e parada", () => {
    expect(interpretar("ativar tema escuro")).toMatchObject({ acao: "tema", valor: "dark" });
    expect(interpretar("tema claro")).toMatchObject({ acao: "tema", valor: "light" });
    expect(interpretar("leia a tela")).toMatchObject({ acao: "ler" });
    expect(interpretar("pare")).toMatchObject({ acao: "parar" });
  });

  it("não inventa um comando para o que não entendeu", () => {
    expect(interpretar("banana")).toBeNull();
  });
});

describe("leitura da tela", () => {
  it("lê o que aparece e nunca lê a senha nem o que é só enfeite", () => {
    const tela = document.createElement("main");
    tela.innerHTML = `<h1>Meus pets</h1><p>Toque no pet</p><span aria-hidden="true">enfeite</span>
      <label for="s">Senha</label><input id="s" type="password" value="segredo" />
      <img alt="Foto do Thor" src="x" /><button aria-label="Fechar">×</button>`;
    document.body.appendChild(tela);
    const texto = textoDaTela(tela);
    tela.remove();
    expect(texto).toContain("Meus pets. Toque no pet.");
    expect(texto).toContain("Imagem: Foto do Thor.");
    expect(texto).toContain("Fechar.");
    expect(texto).not.toMatch(/segredo|enfeite|×/);
  });

  it("divide textos longos em partes curtas", () => {
    const partes = emPedacos("palavra ".repeat(200));
    expect(partes.length).toBeGreaterThan(5);
    expect(Math.max(...partes.map((p) => p.length))).toBeLessThanOrEqual(180);
  });
});
