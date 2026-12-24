import { readFileSync } from "node:fs";
import { act, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import Layout from "@/components/Layout";
import { ATLAS_ATIVO, ATLAS_CONTAS, contaVeAtlas } from "@/lib/navigation";
import { clearStoredAuth, setStoredAuth } from "@/services/api";

// O layout do site como está no código: chave geral ligada e a ajuda só para as contas da lista.
// As contas daqui são de exemplo; o número da lista é lido do código, sem repetir aqui.
const DA_LISTA = { id: ATLAS_CONTAS[0], nome: "Tutora de exemplo", email: "tutora@example.com" };
const OUTRA = { id: Math.max(...ATLAS_CONTAS) + 1, nome: "Outro tutor de exemplo", email: "outro@example.com" };

const entrar = (conta) => setStoredAuth("entrada-de-exemplo", conta);

const montar = (rota) =>
  render(
    <MemoryRouter initialEntries={[rota]}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="*" element={<h1>Tela de teste</h1>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );

const semAtlas = async () => {
  expect(await screen.findByRole("heading", { name: "Tela de teste" })).toBeInTheDocument();
  await new Promise((fim) => setTimeout(fim, 300));
  expect(screen.queryByRole("button", { name: /Atlas/ })).toBeNull();
  expect(document.querySelector(".atl-raiz")).toBeNull();
};

const ROTAS = ["/", "/pets", "/saude", "/cartao", "/cartao?token=abc", "/perfil"];

describe("Atlas no layout do tutor: só para as contas da lista", () => {
  beforeAll(() => {
    window.scrollTo = vi.fn();
  });
  afterEach(() => act(() => clearStoredAuth()));

  it("a chave geral está ligada e a lista é curta, só com números de conta", () => {
    expect(ATLAS_ATIVO).toBe(true);
    expect(ATLAS_CONTAS.length).toBeGreaterThanOrEqual(1);
    expect(ATLAS_CONTAS.length).toBeLessThanOrEqual(3);
    for (const numero of ATLAS_CONTAS) expect(Number.isInteger(numero) && numero > 0, String(numero)).toBe(true);
  });

  it("a conta é reconhecida só pelo número", () => {
    expect(contaVeAtlas(DA_LISTA)).toBe(true);
    expect(contaVeAtlas({ id: DA_LISTA.id })).toBe(true);
    for (const naoVe of [null, undefined, {}, OUTRA, { id: String(DA_LISTA.id) }, { id: -DA_LISTA.id }, { id: 0 }, { email: DA_LISTA.email }, { nome: DA_LISTA.nome }, [DA_LISTA.id], DA_LISTA.id]) {
      expect(contaVeAtlas(naoVe), JSON.stringify(naoVe)).toBe(false);
    }
  });

  it("o código da trava não leva e-mail e o layout só lê a conta", () => {
    const ler = (caminho) => readFileSync(caminho, "utf8");
    const trava = ler("./src/lib/navigation.js") + ler("./src/components/Layout.jsx");
    expect(trava).not.toMatch(/[\w.-]+@[\w-]+\.[a-z]{2,}/i);
    expect(ler("./src/components/Layout.jsx")).not.toMatch(/setStoredAuth|clearStoredAuth|setItem|removeItem|localStorage|sessionStorage|document\.cookie|\bfetch\b/);
  });

  it.each(ROTAS)("sem login, o site não mostra o botão nem monta a ajuda em %s", async (rota) => {
    montar(rota);
    await semAtlas();
  });

  it.each(ROTAS)("com outra conta logada, o site não mostra o botão nem monta a ajuda em %s", async (rota) => {
    entrar(OUTRA);
    montar(rota);
    await semAtlas();
  });

  it("com a conta da lista, o botão aparece nas telas do tutor, fora do conteúdo e do menu de baixo", async () => {
    entrar(DA_LISTA);
    montar("/pets");
    const botao = await screen.findByRole("button", { name: "Abrir ajuda do Atlas" });
    expect(botao.closest("main")).toBeNull();
    expect(botao.closest("nav")).toBeNull();
    expect(botao.closest("header")).toBeNull();
    const menu = document.querySelector(".bottom-nav");
    expect(menu).toBeInTheDocument();
    expect(menu.contains(botao)).toBe(false);
  });

  it("mesmo com a conta da lista, continua fora da página pública do QR Code", async () => {
    entrar(DA_LISTA);
    montar("/cartao?token=abc");
    await semAtlas();
  });

  it("some ao sair da conta e ao trocar por outra; aparece ao entrar com a conta da lista", async () => {
    montar("/pets");
    await semAtlas();

    act(() => entrar(DA_LISTA));
    expect(await screen.findByRole("button", { name: "Abrir ajuda do Atlas" })).toBeInTheDocument();

    act(() => entrar(OUTRA));
    await waitFor(() => expect(screen.queryByRole("button", { name: /Atlas/ })).toBeNull());
    expect(document.querySelector(".atl-raiz")).toBeNull();

    act(() => entrar(DA_LISTA));
    expect(await screen.findByRole("button", { name: "Abrir ajuda do Atlas" })).toBeInTheDocument();

    act(() => clearStoredAuth());
    await waitFor(() => expect(screen.queryByRole("button", { name: /Atlas/ })).toBeNull());
    expect(document.querySelector(".atl-raiz")).toBeNull();
  });
});
