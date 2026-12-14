import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import Profile from "./Profile";
import EditProfile from "./EditProfile";
import { authService, petsService } from "@/services/api";

vi.mock("@/services/api", () => ({
  authService: {
    getMe: vi.fn(),
    getCurrentUser: vi.fn(),
    updateMe: vi.fn(),
    verifyPassword: vi.fn(),
    logout: vi.fn(),
  },
  petsService: { list: vi.fn() },
}));

vi.mock("@/lib/image", () => ({
  compressImage: vi.fn(async () => "data:image/jpeg;base64,FOTO_NOVA"),
}));

vi.mock("sonner", () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
    loading: vi.fn(),
    dismiss: vi.fn(),
  },
}));

const TUTOR = {
  id: 1,
  nome: "Yasmim Souza",
  email: "yasmim@livepet.com",
  telefone: "(62) 99999-0000",
  cidade: "Goiânia",
  estado: "GO",
  nome_canil: "",
  bio: "",
  foto_url: "",
  criado_em: "2026-01-10T12:00:00Z",
};

const PETS = [
  { id: 10, nome: "Thor", especie: "Cachorro", raca: "Golden Retriever" },
  { id: 11, nome: "Mia", especie: "Gato", raca: "" },
];

const renderizar = (initialEntries = ["/perfil"]) =>
  render(
    <MemoryRouter initialEntries={initialEntries}>
      <Routes>
        <Route path="/perfil" element={<Profile />} />
        <Route path="/perfil/editar" element={<EditProfile />} />
        <Route path="/login" element={<p>Tela de entrar</p>} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  authService.getMe.mockResolvedValue(TUTOR);
  petsService.list.mockResolvedValue(PETS);
});

describe("<Profile />", () => {
  it("mostra o carregamento e depois o nome do tutor", async () => {
    renderizar();

    expect(screen.getByText("Carregando seu perfil...")).toBeInTheDocument();
    expect(await screen.findByText("Yasmim Souza")).toBeInTheDocument();
    expect(screen.queryByText("Carregando seu perfil...")).not.toBeInTheDocument();
  });

  it("mostra cada pet uma única vez, com um só botão de adicionar", async () => {
    renderizar();

    expect(await screen.findByRole("heading", { name: "Thor" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Mia" })).toBeInTheDocument();
    expect(screen.getAllByText("Thor")).toHaveLength(1);
    expect(screen.getByText("Gato · Sem raça definida")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /Adicionar pet/i })).toHaveLength(1);
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
  });

  it("mostra o convite quando o tutor não tem pets", async () => {
    petsService.list.mockResolvedValue([]);
    renderizar();

    expect(await screen.findByText("Você ainda não cadastrou um pet")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Cadastrar primeiro pet/i })).toHaveAttribute(
      "href",
      "/pets/novo",
    );
  });

  it("edita o nome e salva chamando authService.updateMe", async () => {
    const user = userEvent.setup();
    const salvo = { ...TUTOR, nome: "Yasmim Lima" };
    authService.updateMe.mockImplementation(async () => {
      authService.getMe.mockResolvedValue(salvo);
      return salvo;
    });
    renderizar();

    await user.click(await screen.findByRole("button", { name: /Editar meus dados/i }));
    const campoNome = await screen.findByLabelText(/Nome Completo/i);
    await user.clear(campoNome);
    await user.type(campoNome, "Yasmim Lima");
    await user.click(screen.getByRole("button", { name: /Salvar Alterações/i }));

    expect(authService.updateMe).toHaveBeenCalledTimes(1);
    expect(authService.updateMe).toHaveBeenCalledWith(
      expect.objectContaining({ nome: "Yasmim Lima", cidade: "Goiânia", estado: "GO" }),
    );
    expect(toast.success).toHaveBeenCalledWith("Perfil salvo com sucesso!", expect.anything());
    expect(await screen.findByText("Yasmim Lima")).toBeInTheDocument();
  });

  it("mostra o esqueleto da tela enquanto carrega", async () => {
    renderizar();

    expect(screen.getByRole("status")).toHaveAttribute("aria-busy", "true");
    await screen.findByText("Yasmim Souza");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("avisa quando os pets não carregam, sem fingir lista vazia, e tenta de novo", async () => {
    const user = userEvent.setup();
    vi.spyOn(console, "error").mockImplementation(() => {});
    petsService.list.mockRejectedValueOnce(new Error("Falha na rede"));
    renderizar();

    expect(await screen.findByText("Não foi possível carregar seus pets")).toBeInTheDocument();
    expect(screen.queryByText("Você ainda não cadastrou um pet")).not.toBeInTheDocument();
    expect(screen.getByText("Yasmim Souza")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Tentar de novo/i }));

    expect(await screen.findByRole("heading", { name: "Thor" })).toBeInTheDocument();
    expect(screen.queryByText("Não foi possível carregar seus pets")).not.toBeInTheDocument();
    expect(petsService.list).toHaveBeenCalledTimes(2);
  });

  it("avisa quando os dados do tutor não carregam e tenta de novo", async () => {
    const user = userEvent.setup();
    vi.spyOn(console, "error").mockImplementation(() => {});
    authService.getMe.mockRejectedValueOnce(new Error("Falha na rede"));
    authService.getCurrentUser.mockReturnValueOnce(null);
    renderizar();

    expect(await screen.findByText("Não foi possível carregar seu perfil")).toBeInTheDocument();
    expect(screen.queryByText("Tutor Responsável")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Tentar de novo/i }));

    expect(await screen.findByText("Yasmim Souza")).toBeInTheDocument();
    expect(screen.queryByText("Não foi possível carregar seu perfil")).not.toBeInTheDocument();
  });

  it("não mostra selo Oficial nem botão Compartilhar no cabeçalho", async () => {
    renderizar();

    await screen.findByText("Yasmim Souza");
    expect(screen.queryByText("Oficial")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Compartilhar perfil/i })).not.toBeInTheDocument();
  });

  it("pet com raça e sem linhagem não mostra pedigree", async () => {
    renderizar();

    await screen.findByRole("heading", { name: "Thor" });
    expect(screen.queryByText(/Pedigree:/)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Ver árvore/i })).not.toBeInTheDocument();
  });

  it("mostra o pedigree só no pet com linhagem, com registro e status reais", async () => {
    petsService.list.mockResolvedValue([
      ...PETS,
      {
        id: 12,
        nome: "Luna",
        especie: "Cachorro",
        raca: "Border Collie",
        lineage: { registro: "CBKC 4521987", status_verificacao: "aprovado" },
      },
      { id: 13, nome: "Bob", especie: "Cachorro", raca: "Beagle", lineage: { status_verificacao: "declaratorio" } },
    ]);
    renderizar();

    await screen.findByRole("heading", { name: "Luna" });
    expect(screen.getAllByText(/Pedigree:/)).toHaveLength(2);
    expect(screen.getByText("Registro: CBKC 4521987")).toBeInTheDocument();
    expect(screen.getAllByText(/^Registro:/)).toHaveLength(1);
    expect(screen.getByText("Vínculo aprovado")).toBeInTheDocument();
    expect(screen.getByText("Declarado pelo tutor")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver árvore de Bob" })).toHaveAttribute("href", "/pedigree?petId=13");
  });

  it("diz a situação das vacinas de cada pet em palavras", async () => {
    const dia = (n) => {
      const d = new Date();
      d.setDate(d.getDate() + n);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    };
    const dose = (nome, proxima) => ({ nome, data_aplicacao: dia(-300), proxima_dose: dia(proxima) });
    petsService.list.mockResolvedValue([
      { ...PETS[0], vaccines: [dose("V10", 12)] },
      { ...PETS[1], vaccines: [dose("Antirrábica", -35)] },
      { id: 12, nome: "Luna", especie: "Cachorro", vaccines: [dose("V8", 200)] },
      { id: 13, nome: "Bob", especie: "Cachorro" },
    ]);
    renderizar();

    expect(await screen.findByText("Reforço da V10: faltam 12 dias")).toBeInTheDocument();
    expect(screen.getByText("Reforço da Antirrábica: venceu há 35 dias")).toBeInTheDocument();
    expect(screen.getByText("Nenhum reforço atrasado ou perto de vencer")).toBeInTheDocument();
    expect(screen.getByText("Nenhuma vacina anotada")).toBeInTheDocument();
  });

  it("não inventa apelido nem texto sobre o tutor", async () => {
    renderizar();

    await screen.findByText("Yasmim Souza");
    expect(screen.queryByText(/@yasmim_souza/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Amor, cuidado e segurança/)).not.toBeInTheDocument();
    expect(screen.getByText("Goiânia, GO · No LivePet desde 2026")).toBeInTheDocument();
  });

  it("Cancelar descarta o que foi digitado e reabre com os dados salvos", async () => {
    const user = userEvent.setup();
    renderizar();

    // Passo a passo do erro da #153: editar, trocar o nome, cancelar e abrir de novo
    await user.click(await screen.findByRole("button", { name: /Editar meus dados/i }));
    const campoNome = await screen.findByLabelText(/Nome Completo/i);
    await user.clear(campoNome);
    await user.type(campoNome, "Nome que desisti");
    await user.click(screen.getByRole("button", { name: /^Cancelar$/i }));

    expect(screen.queryByLabelText(/Nome Completo/i)).not.toBeInTheDocument();
    expect(await screen.findByText("Yasmim Souza")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Editar meus dados/i }));
    expect(await screen.findByLabelText(/Nome Completo/i)).toHaveValue("Yasmim Souza");
    expect(authService.updateMe).not.toHaveBeenCalled();
  });

  it("botão de voltar retorna para a página de perfil sem salvar", async () => {
    const user = userEvent.setup();
    renderizar();

    await user.click(await screen.findByRole("button", { name: /Editar meus dados/i }));
    expect(await screen.findByText("Editar Perfil do Tutor")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Voltar para o perfil/i }));
    expect(await screen.findByText("Yasmim Souza")).toBeInTheDocument();
    expect(authService.updateMe).not.toHaveBeenCalled();
  });

  it("não salva com nome vazio: mostra o erro no campo e desabilita Salvar", async () => {
    const user = userEvent.setup();
    renderizar();

    await user.click(await screen.findByRole("button", { name: /Editar meus dados/i }));
    const campoNome = await screen.findByLabelText(/Nome Completo/i);
    await user.clear(campoNome);
    await user.type(campoNome, "   ");

    expect(await screen.findByText("Informe seu nome completo.")).toBeInTheDocument();
    expect(campoNome).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: /Salvar Alterações/i })).toBeDisabled();
    expect(authService.updateMe).not.toHaveBeenCalled();
  });

  it("aplica a máscara no telefone e avisa quando ele é inválido", async () => {
    const user = userEvent.setup();
    renderizar();

    await user.click(await screen.findByRole("button", { name: /Editar meus dados/i }));
    const campoTel = await screen.findByLabelText(/Telefone/i);
    await user.clear(campoTel);
    await user.type(campoTel, "6399999");

    expect(campoTel).toHaveValue("(63) 9999-9");
    expect(await screen.findByText(/Telefone inválido/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Salvar Alterações/i })).toBeDisabled();

    await user.type(campoTel, "0000");
    expect(campoTel).toHaveValue("(63) 99999-0000");
    expect(screen.queryByText(/Telefone inválido/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Salvar Alterações/i })).toBeEnabled();
  });

  it("UF é escolhida numa lista com as 27 opções e é salva", async () => {
    const user = userEvent.setup();
    authService.updateMe.mockResolvedValue({ ...TUTOR, estado: "TO" });
    renderizar();

    await user.click(await screen.findByRole("button", { name: /Editar meus dados/i }));
    const campoUf = await screen.findByLabelText(/Estado \(UF\)/i);
    expect(campoUf.tagName).toBe("SELECT");
    expect(within(campoUf).getAllByRole("option")).toHaveLength(28); // "Selecione" + 27 UFs
    expect(within(campoUf).queryByRole("option", { name: "ZZ" })).not.toBeInTheDocument();

    await user.selectOptions(campoUf, "TO");
    await user.click(screen.getByRole("button", { name: /Salvar Alterações/i }));

    expect(authService.updateMe).toHaveBeenCalledWith(
      expect.objectContaining({ estado: "TO", telefone: "(62) 99999-0000" }),
    );
  });

  it("UF antiga fora da lista aparece com erro até o tutor corrigir", async () => {
    const user = userEvent.setup();
    authService.getMe.mockResolvedValue({ ...TUTOR, estado: "Goiás" });
    renderizar();

    await user.click(await screen.findByRole("button", { name: /Editar meus dados/i }));
    expect(await screen.findByText("Escolha uma UF da lista.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Salvar Alterações/i })).toBeDisabled();

    await user.selectOptions(screen.getByLabelText(/Estado \(UF\)/i), "GO");
    expect(screen.queryByText("Escolha uma UF da lista.")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Salvar Alterações/i })).toBeEnabled();
  });

  it("mostra o contador da bio e bloqueia acima de 500 caracteres", async () => {
    const user = userEvent.setup();
    renderizar();

    await user.click(await screen.findByRole("button", { name: /Editar meus dados/i }));
    const campoBio = await screen.findByLabelText(/Bio/i);
    expect(screen.getByText("0/500")).toBeInTheDocument();

    await user.click(campoBio);
    await user.paste("a".repeat(501));

    expect(screen.getByText("501/500")).toBeInTheDocument();
    expect(await screen.findByText("A bio pode ter no máximo 500 caracteres.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Salvar Alterações/i })).toBeDisabled();
  });
  const imagem = (nome = "gato.jpg", tamanho = 1024) =>
    new File([new Uint8Array(tamanho)], nome, { type: "image/jpeg" });

  it("foto escolhida no cabeçalho só é salva depois de confirmar", async () => {
    const user = userEvent.setup();
    authService.updateMe.mockResolvedValue({ ...TUTOR, foto_url: "data:image/jpeg;base64,FOTO_NOVA" });
    renderizar();

    await user.upload(await screen.findByTestId("foto-cabecalho-input"), imagem());

    const previa = await screen.findByRole("dialog", { name: /Nova foto de perfil/i });
    // (o <img> do Avatar só aparece depois que a imagem carrega, o que não acontece no jsdom)
    expect(within(previa).getByText("Veja como ela vai aparecer no seu perfil.")).toBeInTheDocument();
    expect(authService.updateMe).not.toHaveBeenCalled();

    await user.click(within(previa).getByRole("button", { name: /Salvar foto/i }));

    expect(authService.updateMe).toHaveBeenCalledWith({ foto_url: "data:image/jpeg;base64,FOTO_NOVA" });
    expect(toast.success).toHaveBeenCalledWith("Foto de perfil atualizada!");
    expect(screen.queryByRole("dialog", { name: /Nova foto de perfil/i })).not.toBeInTheDocument();
  });

  it("cancelar a prévia do cabeçalho não salva a foto", async () => {
    const user = userEvent.setup();
    renderizar();

    await user.upload(await screen.findByTestId("foto-cabecalho-input"), imagem());
    const previa = await screen.findByRole("dialog", { name: /Nova foto de perfil/i });
    await user.click(within(previa).getByRole("button", { name: /^Cancelar$/i }));

    expect(screen.queryByRole("dialog", { name: /Nova foto de perfil/i })).not.toBeInTheDocument();
    expect(authService.updateMe).not.toHaveBeenCalled();
  });

  it("recusa imagem acima de 5 MB e arquivo que não é imagem", async () => {
    const user = userEvent.setup({ applyAccept: false });
    renderizar();
    const input = await screen.findByTestId("foto-cabecalho-input");

    await user.upload(input, imagem("grande.jpg", 6 * 1024 * 1024));
    expect(toast.error).toHaveBeenCalledWith("A imagem tem 6,0 MB.", expect.anything());

    await user.upload(input, new File(["oi"], "nota.txt", { type: "text/plain" }));
    expect(toast.error).toHaveBeenCalledWith("Esse arquivo não é uma imagem.", expect.anything());

    expect(screen.queryByRole("dialog", { name: /Nova foto de perfil/i })).not.toBeInTheDocument();
    expect(authService.updateMe).not.toHaveBeenCalled();
  });

  it("foto escolhida no modal só é salva com Salvar Alterações", async () => {
    const user = userEvent.setup();
    authService.updateMe.mockResolvedValue({ ...TUTOR, foto_url: "data:image/jpeg;base64,FOTO_NOVA" });
    renderizar();

    await user.click(await screen.findByRole("button", { name: /Editar meus dados/i }));
    await user.upload(await screen.findByTestId("foto-modal-input"), imagem());

    expect(await screen.findByText("A foto nova será salva ao confirmar as alterações.")).toBeInTheDocument();
    expect(authService.updateMe).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: /Salvar Alterações/i }));
    expect(authService.updateMe).toHaveBeenCalledTimes(1);
    expect(authService.updateMe).toHaveBeenCalledWith(
      expect.objectContaining({ nome: "Yasmim Souza", foto_url: "data:image/jpeg;base64,FOTO_NOVA" }),
    );
  });

  it("foto escolhida no modal é descartada ao cancelar", async () => {
    const user = userEvent.setup();
    renderizar();

    await user.click(await screen.findByRole("button", { name: /Editar meus dados/i }));
    await user.upload(await screen.findByTestId("foto-modal-input"), imagem());
    await screen.findByText("A foto nova será salva ao confirmar as alterações.");
    await user.click(screen.getByRole("button", { name: /^Cancelar$/i }));

    expect(authService.updateMe).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: /Editar meus dados/i }));
    await screen.findByLabelText(/Nome Completo/i);
    expect(screen.queryByText("A foto nova será salva ao confirmar as alterações.")).not.toBeInTheDocument();
  });
  const abrirSeguranca = async (user) => {
    await user.click(await screen.findByRole("button", { name: "Alterar senha" }));
    return {
      senhaAtual: await screen.findByLabelText(/^Senha atual$/i),
      senha: screen.getByLabelText(/^Nova senha$/i),
      confirmacao: screen.getByLabelText(/Confirmar nova senha/i),
      botao: screen.getByRole("button", { name: /Salvar nova senha/i }),
    };
  };

  it("segurança: avisa senha fraca e não envia", async () => {
    const user = userEvent.setup();
    renderizar();
    const { senha, confirmacao, botao } = await abrirSeguranca(user);

    await user.type(senha, "abc");
    expect(await screen.findByText("A senha precisa ter pelo menos 6 caracteres")).toBeInTheDocument();

    await user.clear(senha);
    await user.type(senha, "somenteletras");
    await user.type(confirmacao, "somenteletras");
    expect(await screen.findByText("Use pelo menos uma letra e um número")).toBeInTheDocument();
    expect(botao).toBeDisabled();
    expect(authService.updateMe).not.toHaveBeenCalled();
  });

  it("segurança: avisa quando as senhas não conferem", async () => {
    const user = userEvent.setup();
    renderizar();
    const { senha, confirmacao, botao } = await abrirSeguranca(user);

    await user.type(senha, "livepet1");
    await user.type(confirmacao, "livepet2");

    expect(await screen.findByText("As senhas não conferem")).toBeInTheDocument();
    expect(botao).toBeDisabled();
  });

  it("segurança: com a senha atual certa, troca a senha, avisa e limpa os campos", async () => {
    const user = userEvent.setup();
    const logs = vi.spyOn(console, "log");
    authService.verifyPassword.mockResolvedValue(true);
    authService.updateMe.mockResolvedValue(TUTOR);
    renderizar();
    const { senhaAtual, senha, confirmacao, botao } = await abrirSeguranca(user);

    expect(senhaAtual).toHaveAttribute("type", "password");
    expect(senha).toHaveAttribute("type", "password");
    await user.click(screen.getByRole("button", { name: /Mostrar senha/i }));
    expect(senhaAtual).toHaveAttribute("type", "text");
    expect(senha).toHaveAttribute("type", "text");
    expect(confirmacao).toHaveAttribute("type", "text");

    await user.type(senhaAtual, "antiga1");
    await user.type(senha, "livepet1");
    await user.type(confirmacao, "livepet1");
    await user.click(botao);

    await waitFor(() =>
      expect(authService.updateMe).toHaveBeenCalledWith({ senha: "livepet1", senha_atual: "antiga1" })
    );
    expect(authService.verifyPassword).toHaveBeenCalledWith({ email: TUTOR.email, senha: "antiga1" });
    expect(toast.success).toHaveBeenCalledWith("Senha alterada com sucesso!");
    expect(senhaAtual).toHaveValue("");
    expect(senha).toHaveValue("");
    expect(confirmacao).toHaveValue("");
    expect(senha).toHaveAttribute("type", "password");
    expect(JSON.stringify(logs.mock.calls)).not.toContain("livepet1");
    expect(JSON.stringify(logs.mock.calls)).not.toContain("antiga1");
    const salvoNoNavegador = Object.keys(window.localStorage).map((k) => window.localStorage.getItem(k));
    expect(salvoNoNavegador.join(" ")).not.toContain("livepet1");
    expect(salvoNoNavegador.join(" ")).not.toContain("antiga1");
    expect(window.location.href).not.toContain("antiga1");
  });

  it("segurança: senha atual errada avisa no campo e não salva nada", async () => {
    const user = userEvent.setup();
    authService.verifyPassword.mockResolvedValue(false);
    renderizar();
    const { senhaAtual, senha, confirmacao, botao } = await abrirSeguranca(user);

    await user.type(senhaAtual, "errada1");
    await user.type(senha, "livepet1");
    await user.type(confirmacao, "livepet1");
    await user.click(botao);

    expect(await screen.findByText("Senha atual incorreta")).toBeInTheDocument();
    expect(authService.updateMe).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    // Os campos continuam preenchidos para a tutora corrigir só a senha atual
    expect(senha).toHaveValue("livepet1");
  });

  it("segurança: nova senha igual à atual mostra aviso e não envia", async () => {
    const user = userEvent.setup();
    renderizar();
    const { senhaAtual, senha, confirmacao, botao } = await abrirSeguranca(user);

    await user.type(senhaAtual, "livepet1");
    await user.type(senha, "livepet1");
    await user.type(confirmacao, "livepet1");

    expect(await screen.findByText("A nova senha precisa ser diferente da atual")).toBeInTheDocument();
    expect(botao).toBeDisabled();
    expect(authService.verifyPassword).not.toHaveBeenCalled();
    expect(authService.updateMe).not.toHaveBeenCalled();
  });

  it("segurança: sem a senha atual o botão fica desabilitado", async () => {
    const user = userEvent.setup();
    renderizar();
    const { senha, confirmacao, botao } = await abrirSeguranca(user);

    await user.type(senha, "livepet1");
    await user.type(confirmacao, "livepet1");

    expect(botao).toBeDisabled();
    expect(authService.updateMe).not.toHaveBeenCalled();
  });
  it("acessibilidade: a foto do cabeçalho é um botão com rótulo e abre o seletor de arquivo", async () => {
    const user = userEvent.setup();
    renderizar();

    const botaoFoto = await screen.findByRole("button", { name: "Adicionar foto de perfil" });
    expect(botaoFoto.tagName).toBe("BUTTON");
    const clique = vi.spyOn(screen.getByTestId("foto-cabecalho-input"), "click");

    botaoFoto.focus();
    await user.keyboard("{Enter}");
    expect(clique).toHaveBeenCalled();
  });

  it("acessibilidade: os botões de cada pet têm nome próprio e são alcançáveis pelo Tab", async () => {
    const user = userEvent.setup();
    renderizar();

    const cartao = await screen.findByRole("link", { name: "Cartão QR de Thor" });
    expect(cartao).toHaveAttribute("href", "/cartao?id=10");
    expect(screen.getByRole("link", { name: "Vacinas de Mia" })).toHaveAttribute("href", "/saude?petId=11");

    expect(screen.getByRole("link", { name: "Editar de Mia" })).toHaveAttribute("href", "/pets/11/editar");

    // Tab percorre a tela até chegar no link do primeiro pet
    for (let i = 0; i < 30 && document.activeElement !== cartao; i++) await user.tab();
    expect(cartao).toHaveFocus();
  });
  it("com telefone não há aviso, e nada de porcentagem", async () => {
    renderizar();

    await screen.findByText("Yasmim Souza");
    expect(screen.queryByText("Falta o seu telefone")).not.toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(screen.queryByText(/% completo/)).not.toBeInTheDocument();
  });

  it("sem telefone mostra o aviso e abre a edição no campo telefone", async () => {
    const user = userEvent.setup();
    authService.getMe.mockResolvedValue({ ...TUTOR, telefone: "" });
    renderizar();

    expect(await screen.findByText("Falta o seu telefone")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Adicionar telefone" }));
    const campoTel = await screen.findByLabelText(/Telefone/i);
    await waitFor(() => expect(campoTel).toHaveFocus());
  });

  it("sem cidade oferece adicionar e abre a edição nesse campo", async () => {
    const user = userEvent.setup();
    authService.getMe.mockResolvedValue({ ...TUTOR, cidade: "", estado: "" });
    renderizar();

    await user.click(await screen.findByRole("button", { name: "Adicionar cidade" }));
    const campoCidade = await screen.findByLabelText(/Cidade/i);
    await waitFor(() => expect(campoCidade).toHaveFocus());
  });

  it("Sair da conta encerra a sessão e leva para a tela de entrar", async () => {
    const user = userEvent.setup();
    renderizar();

    await user.click(await screen.findByRole("button", { name: "Sair da conta" }));

    expect(authService.logout).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledWith("Sessão encerrada");
    expect(screen.getByText("Tela de entrar")).toBeInTheDocument();
  });
});
