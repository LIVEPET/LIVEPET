import { readFileSync } from "node:fs";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AtlasAjuda from "./AtlasAjuda";
import { AtlasLiberado } from "./visibilidade";
import PetCard from "@/pages/PetCard";
import { getStoredUser, petsService } from "@/services/api";
import base from "@/lib/atlas/ajuda-tutor.json";

// O teste recebe os arquivos de estilo vazios, então este é lido direto do disco.
const estilo = readFileSync("./src/components/atlas/atlas.css", "utf8").replace(/\r\n/g, "\n");

vi.mock("@/components/petcard/petCardPdf", async (importOriginal) => ({
  ...(await importOriginal()),
  downloadPetCardPdf: vi.fn(),
}));

vi.mock("@/services/api", () => ({
  getStoredUser: vi.fn(),
  petsService: {
    list: vi.fn(),
    getPublicEmergency: vi.fn(),
    addCareContact: vi.fn(),
    deleteCareContact: vi.fn(),
  },
}));

const Onde = () => {
  const { pathname, search } = useLocation();
  return <output data-testid="onde">{pathname + search}</output>;
};

const mostrar = (rota, tela = null) =>
  render(
    <MemoryRouter initialEntries={[rota]}>
      {tela}
      <Onde />
      <AtlasAjuda />
    </MemoryRouter>,
  );

const botaoDoAtlas = () => screen.queryByRole("button", { name: /ajuda do Atlas/ });

const abrir = async (user) => {
  await user.click(screen.getByRole("button", { name: "Abrir ajuda do Atlas" }));
  const janela = await screen.findByRole("dialog", { name: "Atlas" });
  await within(janela).findByText(base.avisos.topo);
  return janela;
};

const daTela = (rota) => base.perguntas.filter((p) => p.rota === rota);

describe("Atlas: onde o botão aparece", () => {
  it.each(["/", "/pets", "/pets/novo", "/tasks", "/saude", "/pedigree", "/matchpet", "/parcerias", "/perfil", "/termos", "/privacidade", "/pagina-que-nao-existe"])(
    "aparece na tela do tutor %s",
    (rota) => {
      mostrar(rota);
      expect(botaoDoAtlas()).toBeInTheDocument();
    },
  );

  it.each(["/clinica", "/clinica/", "/clinica/login", "/clinica/painel", "/clinica/pacientes/7", "/CLINICA/agenda"])(
    "não aparece na área da clínica %s",
    (rota) => {
      mostrar(rota);
      expect(botaoDoAtlas()).toBeNull();
    },
  );

  it("no Cartão Animal fica escondido até a tela do tutor liberar", () => {
    const { unmount } = mostrar("/cartao");
    expect(botaoDoAtlas()).toBeNull();
    unmount();
    mostrar("/cartao", <AtlasLiberado />);
    expect(botaoDoAtlas()).toBeInTheDocument();
  });
});

describe("Atlas: página pública do QR Code (teste 17)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getStoredUser.mockReturnValue({ nome: "Pessoa de Teste", telefone: "62900000000" });
    petsService.list.mockResolvedValue([
      { id: 1, nome: "Thor", especie: "Cachorro", raca: "Sem raça", token_publico: "abc", vaccines: [], care_contacts: [] },
    ]);
    petsService.getPublicEmergency.mockResolvedValue({
      nome: "Thor",
      especie: "Cachorro",
      token_publico: "abc",
      tutor_telefone: "62900000000",
      vacinas_principais: [],
      contatos_emergencia: [],
    });
  });

  it("não mostra o botão em /cartao?token=", async () => {
    mostrar("/cartao?token=abc", <PetCard />);
    expect(await screen.findByRole("heading", { name: "Thor" })).toBeInTheDocument();
    expect(botaoDoAtlas()).toBeNull();
    expect(document.querySelector(".atl-raiz")).toBeNull();
  });

  it("mostra o botão no Cartão Animal aberto pelo tutor", async () => {
    mostrar("/cartao?id=1", <PetCard />);
    expect(await screen.findByRole("heading", { name: "Cartão Animal" })).toBeInTheDocument();
    expect(botaoDoAtlas()).toBeInTheDocument();
  });
});

describe("Atlas: janela de ajuda", () => {
  it("abre com o aviso no alto e as dúvidas da tela", async () => {
    const user = userEvent.setup();
    mostrar("/pets");
    expect(screen.queryByRole("dialog")).toBeNull();
    const janela = await abrir(user);

    expect(janela).toHaveAttribute("aria-modal", "false");
    expect(within(janela).getByText("Ajuda da tela Meus pets")).toBeInTheDocument();
    expect(within(janela).getByText(base.avisos.topo)).toBeInTheDocument();
    expect(within(janela).getByText(new RegExp(base.avisos.privacidade_busca.replace(/\./g, "\\.")))).toBeInTheDocument();
    for (const p of daTela("/pets")) {
      expect(within(janela).getByRole("button", { name: p.pergunta })).toBeInTheDocument();
    }
    expect(screen.getByRole("button", { name: "Fechar ajuda do Atlas" })).toHaveAttribute("aria-expanded", "true");
  });

  it("usa as dúvidas da tela principal nas telas filhas", async () => {
    const user = userEvent.setup();
    mostrar("/pets/12/editar");
    const janela = await abrir(user);
    expect(within(janela).getByText("Ajuda da tela Cadastrar pet")).toBeInTheDocument();
    expect(within(janela).getByRole("button", { name: daTela("/pets/novo")[0].pergunta })).toBeInTheDocument();
  });

  it("em tela sem dúvidas próprias mostra só os atalhos", async () => {
    const user = userEvent.setup();
    mostrar("/chat");
    const janela = await abrir(user);
    expect(within(janela).getByText(base.avisos.titulo)).toBeInTheDocument();
    expect(within(janela).getByRole("heading", { name: "Atalhos" })).toBeInTheDocument();
    expect(within(janela).getByRole("button", { name: "Meus pets" })).toBeInTheDocument();
  });

  it("o campo de busca aceita até 200 letras e não guarda histórico (teste 15)", async () => {
    const user = userEvent.setup();
    mostrar("/pets");
    const janela = await abrir(user);
    const campo = within(janela).getByRole("searchbox", { name: "Buscar na ajuda" });

    expect(campo).toHaveAttribute("maxlength", "200");
    expect(campo).toHaveAttribute("autocomplete", "off");
    expect(campo).toHaveValue("");
    fireEvent.change(campo, { target: { value: "a".repeat(500) } });
    expect(campo.value).toHaveLength(200);
  });

  it("não lê o endereço: a busca abre vazia mesmo com texto na URL", async () => {
    const user = userEvent.setup();
    mostrar("/pets?q=senha&atlas=aberto#saude");
    expect(screen.queryByRole("dialog")).toBeNull();
    const janela = await abrir(user);
    expect(within(janela).getByRole("searchbox")).toHaveValue("");
    expect(within(janela).getByRole("button", { name: daTela("/pets")[0].pergunta })).toBeInTheDocument();
  });

  it("acha uma dúvida pela busca e mostra a resposta com os passos", async () => {
    const user = userEvent.setup();
    mostrar("/perfil");
    const janela = await abrir(user);
    const novo = base.perguntas.find((p) => p.id === "novo-1");

    await user.type(within(janela).getByRole("searchbox"), "como cadastro meu cachorro");
    expect(within(janela).getByRole("status")).toHaveTextContent(/resposta/);
    await user.click(within(janela).getByRole("button", { name: new RegExp(novo.pergunta.replace(/[?.]/g, "\\$&")) }));

    expect(within(janela).getByRole("heading", { name: novo.pergunta })).toHaveFocus();
    expect(within(janela).getByText(novo.resposta)).toBeInTheDocument();
    // Com a resposta aberta a busca sai, e o aviso do alto continua.
    expect(within(janela).queryByRole("searchbox")).toBeNull();
    expect(within(janela).getByText(base.avisos.topo)).toBeInTheDocument();
    const passos = within(janela).getAllByRole("list")[0];
    expect(within(passos).getAllByRole("listitem").map((li) => li.textContent)).toEqual(novo.passos);

    await user.click(within(janela).getByRole("button", { name: "Voltar às dúvidas" }));
    expect(within(janela).queryByRole("heading", { name: novo.pergunta })).toBeNull();
    expect(within(janela).getByRole("searchbox")).toHaveValue("como cadastro meu cachorro");
    expect(within(janela).getByRole("searchbox")).toHaveFocus();
  });

  it("pergunta de saúde recebe só a resposta fixa, sem lista de dúvidas", async () => {
    const user = userEvent.setup();
    mostrar("/saude");
    const janela = await abrir(user);
    const saude = base.respostas_fixas.saude_do_pet;

    await user.type(within(janela).getByRole("searchbox"), "meu cachorro pode tomar dipirona");
    expect(within(janela).getByRole("heading", { name: saude.resposta })).toBeInTheDocument();
    expect(within(janela).getByRole("button", { name: saude.ir_para.rotulo })).toBeInTheDocument();
    expect(janela.querySelector(".atl-chips")).toBeNull();

    await user.clear(within(janela).getByRole("searchbox"));
    await user.type(within(janela).getByRole("searchbox"), "meu cachorro comeu chocolate");
    expect(within(janela).getByRole("heading", { name: saude.urgencia.resposta })).toBeInTheDocument();
    expect(janela.querySelector(".atl-chips")).toBeNull();
  });

  it("quando não acha, diz que não achou e oferece os atalhos", async () => {
    const user = userEvent.setup();
    mostrar("/pets");
    const janela = await abrir(user);
    const nada = base.respostas_fixas.nao_encontrei;

    await user.type(within(janela).getByRole("searchbox"), "qual a capital da frança");
    expect(within(janela).getByRole("heading", { name: nada.resposta })).toBeInTheDocument();
    expect(within(janela).getByText(nada.linha_saude)).toBeInTheDocument();
    for (const atalho of nada.atalhos) {
      expect(within(janela).getByRole("button", { name: atalho.rotulo })).toBeInTheDocument();
    }
  });

  it("mostra o que foi digitado como texto simples (teste 14)", async () => {
    const user = userEvent.setup();
    mostrar("/pets");
    const janela = await abrir(user);
    fireEvent.change(within(janela).getByRole("searchbox"), {
      target: { value: '<img src=x onerror="alert(1)"><a href="javascript:alert(1)">pet</a>' },
    });
    expect(janela.querySelectorAll("a, img, iframe, script, form").length).toBe(0);

    fireEvent.change(within(janela).getByRole("searchbox"), { target: { value: "excluir pet" } });
    await user.click(within(janela).getAllByRole("button", { name: /pet/i })[0]);
    expect(janela.querySelectorAll("a, img, iframe, script, form").length).toBe(0);
  });

  it("o botão de ir para a tela leva só para dentro do site e fecha a janela", async () => {
    const user = userEvent.setup();
    mostrar("/pets");
    const janela = await abrir(user);
    const duvida = base.perguntas.find((p) => p.id === "pets-2");

    await user.click(within(janela).getByRole("button", { name: duvida.pergunta }));
    await user.click(within(janela).getByRole("button", { name: duvida.ir_para.rotulo }));

    expect(screen.getByTestId("onde")).toHaveTextContent(duvida.ir_para.rota);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("fecha com Esc e com o botão de fechar, e devolve o foco ao botão", async () => {
    const user = userEvent.setup();
    mostrar("/pets");
    await abrir(user);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("button", { name: "Abrir ajuda do Atlas" })).toHaveFocus();

    const janela = await abrir(user);
    await user.click(within(janela).getByRole("button", { name: "Fechar ajuda" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("button", { name: "Abrir ajuda do Atlas" })).toHaveFocus();
  });

  it("a chave Menos movimento para as animações e continua valendo ao reabrir", async () => {
    const user = userEvent.setup();
    mostrar("/pets");
    let janela = await abrir(user);
    const raiz = document.querySelector(".atl-raiz");
    expect(raiz).toHaveClass("atl-mexe");

    const chave = within(janela).getByRole("switch", { name: "Menos movimento" });
    expect(chave).toHaveAttribute("aria-checked", "false");
    await user.click(chave);
    expect(chave).toHaveAttribute("aria-checked", "true");
    expect(raiz).toHaveClass("atl-parado");
    expect(raiz).not.toHaveClass("atl-mexe");

    await user.keyboard("{Escape}");
    janela = await abrir(user);
    expect(within(janela).getByRole("switch", { name: "Menos movimento" })).toHaveAttribute("aria-checked", "true");
  });

  it("não grava nada no aparelho ao abrir, buscar e fechar", async () => {
    const user = userEvent.setup();
    const gravar = vi.spyOn(Storage.prototype, "setItem");
    const cookieAntes = document.cookie;
    mostrar("/pets");
    const janela = await abrir(user);
    await user.type(within(janela).getByRole("searchbox"), "como excluo um pet");
    await user.click(within(janela).getByRole("switch", { name: "Menos movimento" }));
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    expect(gravar).not.toHaveBeenCalled();
    expect(document.cookie).toBe(cookieAntes);
    gravar.mockRestore();
  });
});

describe("Atlas: lugar do botão no celular", () => {
  const CAIXA_DO_BOTAO = { offsetLeft: 314, offsetTop: 699, offsetWidth: 60, offsetHeight: 60 };
  const originais = {};
  const caixa = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top });

  // O navegador de teste não desenha a tela: aqui o teste diz onde cada coisa está.
  const desenhar = ({ celular = true, embaixo = () => [] } = {}) => {
    vi.stubGlobal("matchMedia", (consulta) => ({ matches: celular && consulta.includes("max-width: 1023px"), media: consulta, addEventListener() {}, removeEventListener() {} }));
    for (const [nome, valor] of Object.entries(CAIXA_DO_BOTAO)) {
      originais[nome] = Object.getOwnPropertyDescriptor(HTMLElement.prototype, nome);
      Object.defineProperty(HTMLElement.prototype, nome, { configurable: true, get() { return this.classList.contains("atl-fab") ? valor : 0; } });
    }
    document.elementsFromPoint = vi.fn(embaixo);
  };

  afterEach(() => {
    vi.unstubAllGlobals();
    for (const [nome, descricao] of Object.entries(originais)) Object.defineProperty(HTMLElement.prototype, nome, descricao);
    delete document.elementsFromPoint;
  });

  const subida = () => botaoDoAtlas().style.getPropertyValue("--atl-sobe");
  const esperarConferencia = () => new Promise((fim) => setTimeout(fim, 450));

  it("sobe quando para em cima de um botão pequeno da tela, e só até um lugar livre", async () => {
    // "Baixar PDF" (exemplo) ocupa a faixa onde o botão descansa; um link pequeno ocupa a faixa logo acima.
    desenhar({
      embaixo: (x, y) => {
        if (y >= 699) return [screen.getByRole("button", { name: "Baixar PDF" })];
        if (y >= 635) return [screen.getByRole("link", { name: "Adicionar telefone" })];
        return [];
      },
    });
    mostrar(
      "/pets",
      <>
        <button type="button">Baixar PDF</button>
        <a href="/perfil/editar">Adicionar telefone</a>
      </>,
    );
    vi.spyOn(screen.getByRole("button", { name: "Baixar PDF" }), "getBoundingClientRect").mockReturnValue(caixa(199, 705, 159, 48));
    vi.spyOn(screen.getByRole("link", { name: "Adicionar telefone" }), "getBoundingClientRect").mockReturnValue(caixa(250, 640, 120, 44));

    await waitFor(() => expect(subida()).toBe("128px"), { timeout: 2000 });
    expect(document.elementsFromPoint).toHaveBeenCalled();
  });

  it("fica no lugar quando embaixo há só um cartão grande, um botão largo ou nada", async () => {
    desenhar({ embaixo: (x, y) => (y >= 699 ? [screen.getByRole("link", { name: "Cartão do pet" }), screen.getByRole("button", { name: "Salvar" })] : []) });
    mostrar(
      "/pets",
      <>
        <a href="/pets">Cartão do pet</a>
        <button type="button">Salvar</button>
      </>,
    );
    vi.spyOn(screen.getByRole("link", { name: "Cartão do pet" }), "getBoundingClientRect").mockReturnValue(caixa(16, 660, 358, 120));
    vi.spyOn(screen.getByRole("button", { name: "Salvar" }), "getBoundingClientRect").mockReturnValue(caixa(16, 705, 358, 48));

    await esperarConferencia();
    expect(document.elementsFromPoint).toHaveBeenCalled();
    expect(subida()).toBe("");
  });

  it("não conta os controles da própria ajuda", async () => {
    desenhar({ embaixo: () => [botaoDoAtlas()] });
    mostrar("/pets");
    await esperarConferencia();
    expect(document.elementsFromPoint).toHaveBeenCalled();
    expect(subida()).toBe("");
  });

  it("no computador o botão não muda de lugar", async () => {
    desenhar({ celular: false, embaixo: () => [screen.getByRole("button", { name: "Baixar PDF" })] });
    mostrar("/pets", <button type="button">Baixar PDF</button>);
    vi.spyOn(screen.getByRole("button", { name: "Baixar PDF" }), "getBoundingClientRect").mockReturnValue(caixa(199, 705, 159, 48));
    await esperarConferencia();
    expect(document.elementsFromPoint).not.toHaveBeenCalled();
    expect(subida()).toBe("");
  });

  it("a janela termina abaixo do topo do site e ganha espaço quando ele rola para fora", async () => {
    const user = userEvent.setup();
    mostrar("/pets", <header data-testid="topo-do-site">Topo do site</header>);
    const medida = vi.spyOn(screen.getByTestId("topo-do-site"), "getBoundingClientRect").mockReturnValue(caixa(0, 0, 844, 64));
    const janela = await abrir(user);
    expect(janela.style.getPropertyValue("--atl-teto")).toBe("64px");

    medida.mockReturnValue(caixa(0, -80, 844, 64));
    fireEvent.scroll(window);
    await waitFor(() => expect(janela.style.getPropertyValue("--atl-teto")).toBe("0px"));
  });
});

describe("Atlas: medidas do desenho", () => {
  const regra = (seletor) => {
    const inicio = estilo.indexOf(`\n${seletor} {`);
    expect(inicio, seletor).toBeGreaterThan(-1);
    return estilo.slice(inicio, estilo.indexOf("}", inicio));
  };
  const numero = (texto, propriedade) => Number(new RegExp(`${propriedade}:\\s*(\\d+)px`).exec(texto)?.[1]);

  it("o botão e a janela ficam acima do menu de baixo do celular", () => {
    expect(regra(".atl-raiz")).toContain("--atl-menu: calc(4rem + 1px + env(safe-area-inset-bottom, 0px))");
    expect(regra(".atl-fab")).toContain("bottom: calc(var(--atl-menu) + 16px)");
    expect(regra(".atl-painel")).toContain("bottom: calc(var(--atl-menu) + 8px)");
    expect(regra(".atl-veu")).toContain("inset: 0 0 var(--atl-menu) 0");
    // Acima do menu de baixo (40) e abaixo do cabeçalho (50).
    expect(regra(".atl-fab")).toContain("z-index: 45");
    expect(regra(".atl-painel")).toContain("z-index: 45");
    // Nenhuma regra põe a janela por cima do topo do site.
    expect(estilo.match(/z-index:\s*\d+/g).every((z) => Number(z.replace(/\D/g, "")) < 50)).toBe(true);
    expect(regra(".atl-painel")).toContain("max-height: calc(100dvh - var(--atl-teto, var(--header-h, 4rem)) - var(--atl-menu) - 24px)");
  });

  it("no celular o botão sobe pelo valor que a tela calcula", () => {
    expect(estilo).toMatch(/@media \(max-width: 1023px\) \{[^@]*\.atl-fab \{ translate: 0 calc\(var\(--atl-sobe, 0px\) \* -1\); \}/);
    // O deslize só existe dentro do bloco de movimento.
    expect(estilo.split("@media (prefers-reduced-motion: no-preference)")[0]).not.toMatch(/transition:[^;]*translate/);
  });

  it("tudo que se toca tem pelo menos 48px", () => {
    expect(numero(regra(".atl-fab"), "width")).toBeGreaterThanOrEqual(48);
    expect(numero(regra(".atl-fab"), "height")).toBeGreaterThanOrEqual(48);
    expect(numero(regra(".atl-fechar"), "width")).toBeGreaterThanOrEqual(48);
    expect(numero(regra(".atl-fechar"), "height")).toBeGreaterThanOrEqual(48);
    expect(numero(regra(".atl-busca"), "height")).toBeGreaterThanOrEqual(48);
    for (const seletor of [".atl-chip", ".atl-voltar", ".atl-btn", ".atl-atalho", ".atl-mov"]) {
      expect(numero(regra(seletor), "min-height"), seletor).toBeGreaterThanOrEqual(48);
    }
  });

  it("só se mexe quando o aparelho permite, e a chave para tudo", () => {
    const semMovimento = estilo.split("@media (prefers-reduced-motion: no-preference)")[0];
    // Fora do bloco de movimento só existem os dois efeitos curtos de aparecer.
    const animacoes = semMovimento.match(/animation:[^;]+;/g) || [];
    expect(animacoes.every((a) => a.includes("atl-aparece"))).toBe(true);
    expect(estilo).toMatch(/\.atl-parado \*[^{]*\{[^}]*animation: none !important;[^}]*transition: none !important;/);
    expect(estilo).not.toMatch(/animation:[^;]*infinite[^;]*;[^}]*\}\s*\.atl-mexe \.atl-fab/);
  });

  it("some na impressão e não chama nada de fora", () => {
    expect(estilo).toMatch(/@media print\s*\{\s*\.atl-raiz \{ display: none !important; \}/);
    expect(estilo).not.toMatch(/url\(|@import|https?:/);
  });
});
