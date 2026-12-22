import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import Profile from "./Profile";
import EditProfile from "./EditProfile";
import { authService, petsService, photosService } from "@/services/api";

vi.mock("@/services/api", () => ({
  authService: {
    getMe: vi.fn(),
    getCurrentUser: vi.fn(),
    updateMe: vi.fn(),
    verifyPassword: vi.fn(),
    logout: vi.fn(),
    deleteAccount: vi.fn(),
    loginRecente: vi.fn(),
    isAuthenticated: vi.fn(),
  },
  petsService: { list: vi.fn() },
  photosService: { list: vi.fn(), add: vi.fn(), remove: vi.fn() },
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

// A tela de entrar de verdade mostra a despedida quando chega com este aviso do perfil.
const TelaDeEntrar = () => {
  const { state } = useLocation();
  if (state?.voltarParaExcluir) return <p>Tela de entrar, para voltar a {state.from?.pathname} e excluir</p>;
  return <p>{state?.contaExcluida ? "Tela de entrar, com a despedida" : "Tela de entrar"}</p>;
};

const renderizar = (initialEntries = ["/perfil"]) =>
  render(
    <MemoryRouter initialEntries={initialEntries}>
      <Routes>
        <Route path="/perfil" element={<Profile />}>
          <Route path="editar" element={<EditProfile />} />
        </Route>
        <Route path="/login" element={<TelaDeEntrar />} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  authService.getMe.mockResolvedValue(TUTOR);
  authService.loginRecente.mockReturnValue(true);
  authService.isAuthenticated.mockReturnValue(true);
  petsService.list.mockResolvedValue(PETS);
  photosService.list.mockResolvedValue([]);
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

    await user.click(await screen.findByRole("button", { name: /Editar perfil/i }));
    const campoNome = await screen.findByLabelText("Nome");
    await user.clear(campoNome);
    await user.type(campoNome, "Yasmim Lima");
    await user.click(screen.getByRole("button", { name: "Salvar" }));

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
    expect(screen.getByText("Nenhuma vacina registrada")).toBeInTheDocument();
  });

  it("não inventa apelido nem texto sobre o tutor", async () => {
    renderizar();

    await screen.findByText("Yasmim Souza");
    expect(screen.queryByText(/@yasmim_souza/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Amor, cuidado e segurança/)).not.toBeInTheDocument();
    expect(screen.getByText("Goiânia, GO · No LivePet desde 2026")).toBeInTheDocument();
  });

  it("Fechar descarta o que foi digitado e reabre com os dados salvos", async () => {
    const user = userEvent.setup();
    renderizar();

    // Passo a passo do erro da #153: editar, trocar o nome, cancelar e abrir de novo
    await user.click(await screen.findByRole("button", { name: /Editar perfil/i }));
    const campoNome = await screen.findByLabelText("Nome");
    await user.clear(campoNome);
    await user.type(campoNome, "Nome que desisti");
    await user.click(screen.getByRole("button", { name: "Fechar" }));

    expect(screen.queryByLabelText("Nome")).not.toBeInTheDocument();
    expect(await screen.findByText("Yasmim Souza")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Editar perfil/i }));
    expect(await screen.findByLabelText("Nome")).toHaveValue("Yasmim Souza");
    expect(authService.updateMe).not.toHaveBeenCalled();
  });

  it("a edição abre em janela por cima do perfil e o Esc fecha sem salvar", async () => {
    const user = userEvent.setup();
    renderizar();

    await user.click(await screen.findByRole("button", { name: /Editar perfil/i }));
    expect(await screen.findByRole("dialog", { name: "Seus dados" })).toBeInTheDocument();
    expect(screen.queryByLabelText(/Bio/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/E-mail/i)).not.toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("Yasmim Souza")).toBeInTheDocument();
    expect(authService.updateMe).not.toHaveBeenCalled();
  });

  it("não salva com nome vazio: mostra o erro no campo e desabilita Salvar", async () => {
    const user = userEvent.setup();
    renderizar();

    await user.click(await screen.findByRole("button", { name: /Editar perfil/i }));
    const campoNome = await screen.findByLabelText("Nome");
    await user.clear(campoNome);
    await user.type(campoNome, "   ");

    expect(await screen.findByText("Informe seu nome completo.")).toBeInTheDocument();
    expect(campoNome).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: "Salvar" })).toBeDisabled();
    expect(authService.updateMe).not.toHaveBeenCalled();
  });

  it("aplica a máscara no telefone e avisa quando ele é inválido", async () => {
    const user = userEvent.setup();
    renderizar();

    await user.click(await screen.findByRole("button", { name: /Editar perfil/i }));
    const campoTel = await screen.findByLabelText("Telefone / WhatsApp");
    await user.clear(campoTel);
    await user.type(campoTel, "6399999");

    expect(campoTel).toHaveValue("(63) 9999-9");
    expect(await screen.findByText(/Telefone inválido/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Salvar" })).toBeDisabled();

    await user.type(campoTel, "0000");
    expect(campoTel).toHaveValue("(63) 99999-0000");
    expect(screen.queryByText(/Telefone inválido/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Salvar" })).toBeEnabled();
  });

  it("UF é escolhida numa lista com as 27 opções e é salva", async () => {
    const user = userEvent.setup();
    authService.updateMe.mockResolvedValue({ ...TUTOR, estado: "TO" });
    renderizar();

    await user.click(await screen.findByRole("button", { name: /Editar perfil/i }));
    const campoUf = await screen.findByLabelText("Estado");
    expect(campoUf.tagName).toBe("SELECT");
    expect(within(campoUf).getAllByRole("option")).toHaveLength(28); // "UF" + 27 UFs
    expect(within(campoUf).queryByRole("option", { name: "ZZ" })).not.toBeInTheDocument();

    await user.selectOptions(campoUf, "TO");
    await user.click(screen.getByRole("button", { name: "Salvar" }));

    expect(authService.updateMe).toHaveBeenCalledWith(
      expect.objectContaining({ estado: "TO", telefone: "(62) 99999-0000" }),
    );
  });

  it("UF antiga fora da lista aparece com erro até o tutor corrigir", async () => {
    const user = userEvent.setup();
    authService.getMe.mockResolvedValue({ ...TUTOR, estado: "Goiás" });
    renderizar();

    await user.click(await screen.findByRole("button", { name: /Editar perfil/i }));
    expect(await screen.findByText("Escolha uma UF da lista.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Salvar" })).toBeDisabled();

    await user.selectOptions(screen.getByLabelText("Estado"), "GO");
    expect(screen.queryByText("Escolha uma UF da lista.")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Salvar" })).toBeEnabled();
  });

  it("não pergunta a bio e salvar não apaga a que já existe", async () => {
    const user = userEvent.setup();
    const comBio = { ...TUTOR, bio: "Tutora do Thor" };
    authService.getMe.mockResolvedValue(comBio);
    authService.updateMe.mockResolvedValue(comBio);
    renderizar(["/perfil/editar"]);

    await screen.findByLabelText("Nome");
    await waitFor(() => expect(screen.getByRole("button", { name: "Salvar" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "Salvar" }));

    expect(authService.updateMe).toHaveBeenCalledTimes(1);
    expect(authService.updateMe.mock.calls[0][0]).not.toHaveProperty("bio");
  });

  it("o nome do canil só aparece para quem é criador", async () => {
    const user = userEvent.setup();
    renderizar(["/perfil/editar"]);

    await screen.findByLabelText("Nome");
    expect(screen.queryByLabelText("Nome do canil ou gatil")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "+ Sou criador (nome do canil)" }));
    expect(screen.getByLabelText("Nome do canil ou gatil")).toHaveValue("");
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

  it("foto escolhida na janela só é salva com Salvar", async () => {
    const user = userEvent.setup();
    authService.updateMe.mockResolvedValue({ ...TUTOR, foto_url: "data:image/jpeg;base64,FOTO_NOVA" });
    renderizar();

    await user.click(await screen.findByRole("button", { name: /Editar perfil/i }));
    await user.upload(await screen.findByTestId("foto-modal-input"), imagem());

    expect(await screen.findByText("A foto nova será salva ao salvar.")).toBeInTheDocument();
    expect(authService.updateMe).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Salvar" }));
    expect(authService.updateMe).toHaveBeenCalledTimes(1);
    expect(authService.updateMe).toHaveBeenCalledWith(
      expect.objectContaining({ nome: "Yasmim Souza", foto_url: "data:image/jpeg;base64,FOTO_NOVA" }),
    );
  });

  it("foto escolhida na janela é descartada ao fechar", async () => {
    const user = userEvent.setup();
    renderizar();

    await user.click(await screen.findByRole("button", { name: /Editar perfil/i }));
    await user.upload(await screen.findByTestId("foto-modal-input"), imagem());
    await screen.findByText("A foto nova será salva ao salvar.");
    await user.click(screen.getByRole("button", { name: "Fechar" }));

    expect(authService.updateMe).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: /Editar perfil/i }));
    await screen.findByLabelText("Nome");
    expect(screen.queryByText("A foto nova será salva ao salvar.")).not.toBeInTheDocument();
  });
  const abrirSeguranca = async (user) => {
    await user.click(await screen.findByRole("button", { name: "Alterar senha" }));
    const janela = await screen.findByRole("dialog", { name: "Nova senha" });
    return {
      senhaAtual: within(janela).getByLabelText("Senha atual"),
      senha: within(janela).getByLabelText("Senha nova"),
      botao: within(janela).getByRole("button", { name: "Trocar senha" }),
    };
  };

  it("segurança: avisa senha fraca e não envia", async () => {
    const user = userEvent.setup();
    renderizar();
    const { senhaAtual, senha, botao } = await abrirSeguranca(user);

    await user.type(senha, "abc");
    expect(await screen.findByText("A senha precisa ter pelo menos 6 caracteres")).toBeInTheDocument();

    await user.type(senhaAtual, "antiga1");
    await user.clear(senha);
    await user.type(senha, "somenteletras");
    expect(await screen.findByText("Use pelo menos uma letra e um número")).toBeInTheDocument();
    expect(botao).toBeDisabled();
    expect(authService.updateMe).not.toHaveBeenCalled();
  });

  it("segurança: com a senha atual certa, troca a senha, avisa e fecha a janela", async () => {
    const user = userEvent.setup();
    const logs = vi.spyOn(console, "log");
    authService.verifyPassword.mockResolvedValue(true);
    authService.updateMe.mockResolvedValue(TUTOR);
    renderizar();
    const { senhaAtual, senha, botao } = await abrirSeguranca(user);

    expect(senhaAtual).toHaveAttribute("type", "password");
    expect(senha).toHaveAttribute("type", "password");
    // Cada campo tem o seu "olhinho"
    const [olhoAtual, olhoNova] = screen.getAllByRole("button", { name: "Mostrar senha" });
    await user.click(olhoNova);
    expect(senha).toHaveAttribute("type", "text");
    expect(senhaAtual).toHaveAttribute("type", "password");
    await user.click(olhoAtual);
    expect(senhaAtual).toHaveAttribute("type", "text");

    await user.type(senhaAtual, "antiga1");
    await user.type(senha, "livepet1");
    await user.click(botao);

    await waitFor(() =>
      expect(authService.updateMe).toHaveBeenCalledWith({ senha: "livepet1", senha_atual: "antiga1" })
    );
    expect(authService.verifyPassword).toHaveBeenCalledWith({ email: TUTOR.email, senha: "antiga1" });
    expect(toast.success).toHaveBeenCalledWith("Senha alterada com sucesso!");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(JSON.stringify(logs.mock.calls)).not.toContain("livepet1");
    expect(JSON.stringify(logs.mock.calls)).not.toContain("antiga1");
    const salvoNoNavegador = Object.keys(window.localStorage).map((k) => window.localStorage.getItem(k));
    expect(salvoNoNavegador.join(" ")).not.toContain("livepet1");
    expect(salvoNoNavegador.join(" ")).not.toContain("antiga1");
    expect(window.location.href).not.toContain("antiga1");

    // Reabrir começa vazio e escondido
    const nova = await abrirSeguranca(user);
    expect(nova.senhaAtual).toHaveValue("");
    expect(nova.senha).toHaveValue("");
    expect(nova.senha).toHaveAttribute("type", "password");
  });

  it("segurança: senha atual errada avisa no campo e não salva nada", async () => {
    const user = userEvent.setup();
    authService.verifyPassword.mockResolvedValue(false);
    renderizar();
    const { senhaAtual, senha, botao } = await abrirSeguranca(user);

    await user.type(senhaAtual, "errada1");
    await user.type(senha, "livepet1");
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
    const { senhaAtual, senha, botao } = await abrirSeguranca(user);

    await user.type(senhaAtual, "livepet1");
    await user.type(senha, "livepet1");

    expect(await screen.findByText("A nova senha precisa ser diferente da atual")).toBeInTheDocument();
    expect(botao).toBeDisabled();
    expect(authService.verifyPassword).not.toHaveBeenCalled();
    expect(authService.updateMe).not.toHaveBeenCalled();
  });

  it("segurança: sem a senha atual o botão fica desabilitado", async () => {
    const user = userEvent.setup();
    renderizar();
    const { senha, botao } = await abrirSeguranca(user);

    await user.type(senha, "livepet1");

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
    const campoTel = await screen.findByLabelText("Telefone / WhatsApp");
    await waitFor(() => expect(campoTel).toHaveFocus());
  });

  it("sem cidade oferece adicionar e abre a edição nesse campo", async () => {
    const user = userEvent.setup();
    authService.getMe.mockResolvedValue({ ...TUTOR, cidade: "", estado: "" });
    renderizar();

    await user.click(await screen.findByRole("button", { name: "Adicionar cidade" }));
    const campoCidade = await screen.findByLabelText("Cidade");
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

  it("Excluir conta fica sozinho no fim da página, depois de Minha conta e fora dela", async () => {
    renderizar();

    const minhaConta = await screen.findByRole("heading", { name: "Minha conta" });
    const excluirConta = screen.getByRole("heading", { name: "Excluir conta" });
    expect(minhaConta.compareDocumentPosition(excluirConta) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    const botao = screen.getByRole("button", { name: "Excluir conta" });
    expect(minhaConta.closest("section")).not.toContainElement(botao);
    // É o último botão da página.
    expect(screen.getAllByRole("button").at(-1)).toBe(botao);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("Excluir conta: só depois dos três passos chama o servidor e leva para a despedida", async () => {
    const user = userEvent.setup();
    authService.deleteAccount.mockResolvedValue(undefined);
    renderizar();

    await user.click(await screen.findByRole("button", { name: "Excluir conta" }));
    const janela = screen.getByRole("dialog", { name: "Excluir sua conta?" });
    await user.type(within(janela).getByLabelText(/Para continuar, digite/), "EXCLUIR");
    await user.click(within(janela).getByRole("button", { name: "Continuar" }));

    // No passo 2 aparece o nome de quem está logado.
    expect(within(janela).getByText("Yasmim Souza")).toBeInTheDocument();
    await user.click(within(janela).getByRole("button", { name: "Confirmar" }));
    expect(authService.deleteAccount).not.toHaveBeenCalled();

    await user.click(within(janela).getByRole("button", { name: "Excluir minha conta para sempre" }));

    expect(await screen.findByText("Tela de entrar, com a despedida")).toBeInTheDocument();
    expect(authService.deleteAccount).toHaveBeenCalledTimes(1);
    expect(authService.logout).not.toHaveBeenCalled();
  });

  it("Excluir conta: desistir no último passo mantém o perfil e não chama o servidor", async () => {
    const user = userEvent.setup();
    renderizar();

    await user.click(await screen.findByRole("button", { name: "Excluir conta" }));
    const janela = screen.getByRole("dialog");
    await user.type(within(janela).getByLabelText(/Para continuar, digite/), "EXCLUIR");
    await user.click(within(janela).getByRole("button", { name: "Continuar" }));
    await user.click(within(janela).getByRole("button", { name: "Confirmar" }));
    await user.click(within(janela).getByRole("button", { name: "Não excluir" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("Yasmim Souza")).toBeInTheDocument();
    expect(authService.deleteAccount).not.toHaveBeenCalled();
  });

  it("Excluir conta: com a sessão vencida, avisa e leva para a tela de entrar, sem despedida", async () => {
    const user = userEvent.setup();
    authService.deleteAccount.mockRejectedValue(Object.assign(new Error("Sessão expirada."), { status: 401 }));
    renderizar();

    await user.click(await screen.findByRole("button", { name: "Excluir conta" }));
    const janela = screen.getByRole("dialog");
    await user.type(within(janela).getByLabelText(/Para continuar, digite/), "EXCLUIR");
    await user.click(within(janela).getByRole("button", { name: "Continuar" }));
    await user.click(within(janela).getByRole("button", { name: "Confirmar" }));
    await user.click(within(janela).getByRole("button", { name: "Excluir minha conta para sempre" }));

    expect(await screen.findByText("Tela de entrar")).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith("Sua sessão terminou. Entre de novo para continuar.");
  });

  it("Excluir conta: quem entrou há mais de 10 minutos é levado a entrar de novo e depois volta ao perfil", async () => {
    const user = userEvent.setup();
    authService.loginRecente.mockReturnValue(false);
    renderizar();

    await user.click(await screen.findByRole("button", { name: "Excluir conta" }));
    const janela = screen.getByRole("dialog", { name: "Entre de novo" });
    expect(within(janela).getByText("Por segurança, entre de novo para excluir a conta.")).toBeInTheDocument();
    await user.click(within(janela).getByRole("button", { name: "Entrar de novo" }));

    expect(await screen.findByText("Tela de entrar, para voltar a /perfil e excluir")).toBeInTheDocument();
    expect(authService.logout).toHaveBeenCalledTimes(1);
    expect(authService.deleteAccount).not.toHaveBeenCalled();
  });

  it("Excluir conta: se o prazo vence no último passo, leva a entrar de novo para voltar à exclusão", async () => {
    const user = userEvent.setup();
    authService.deleteAccount.mockRejectedValue(
      Object.assign(new Error("Por segurança, entre de novo para excluir a conta."), {
        status: 401,
        codigo: "login_recente_obrigatorio",
      }),
    );
    renderizar();

    await user.click(await screen.findByRole("button", { name: "Excluir conta" }));
    const janela = screen.getByRole("dialog");
    await user.type(within(janela).getByLabelText(/Para continuar, digite/), "EXCLUIR");
    await user.click(within(janela).getByRole("button", { name: "Continuar" }));
    await user.click(within(janela).getByRole("button", { name: "Confirmar" }));
    await user.click(within(janela).getByRole("button", { name: "Excluir minha conta para sempre" }));

    expect(await screen.findByText("Tela de entrar, para voltar a /perfil e excluir")).toBeInTheDocument();
  });

  it("Excluir conta: quem volta depois de entrar de novo encontra a janela aberta no passo 1", async () => {
    renderizar([{ pathname: "/perfil", state: { excluirConta: true } }]);

    const janela = await screen.findByRole("dialog", { name: "Excluir sua conta?" });
    expect(within(janela).getByRole("img", { name: "Passo 1 de 3" })).toBeInTheDocument();
    expect(authService.deleteAccount).not.toHaveBeenCalled();
  });

  it("sem esse aviso, o perfil abre sem nenhuma janela", async () => {
    renderizar();

    expect(await screen.findByRole("button", { name: "Excluir conta" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("conta excluída ou sessão encerrada em outra aba: o perfil dá lugar à tela de entrar, sem despedida", async () => {
    renderizar();
    await screen.findByRole("button", { name: "Excluir conta" });

    // Outra coisa mudou no navegador, mas a sessão continua: o perfil fica.
    fireEvent(window, new StorageEvent("storage", { key: "livepet_tema" }));
    expect(screen.getByRole("button", { name: "Excluir conta" })).toBeInTheDocument();

    authService.isAuthenticated.mockReturnValue(false);
    fireEvent(window, new StorageEvent("storage", { key: "livepet_access_token" }));

    expect(await screen.findByText("Tela de entrar")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Excluir conta" })).not.toBeInTheDocument();
  });

  it("conta criada só pelo Google não mostra Alterar senha; as outras mostram", async () => {
    authService.getMe.mockResolvedValue({ ...TUTOR, tem_senha: false });
    const { unmount } = renderizar();

    expect(await screen.findByText("Quem entra só com o Google não usa senha do LivePet.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Alterar senha" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sair da conta" })).toBeInTheDocument();
    unmount();

    // Servidor antigo, que ainda não manda o campo: a troca de senha continua lá.
    authService.getMe.mockResolvedValue(TUTOR);
    renderizar();
    expect(await screen.findByRole("button", { name: "Alterar senha" })).toBeInTheDocument();
    expect(screen.queryByText("Quem entra só com o Google não usa senha do LivePet.")).not.toBeInTheDocument();
  });

  const ALBUM = [
    { id: 1, foto: "data:image/jpeg;base64,UM" },
    { id: 2, foto: "data:image/jpeg;base64,DOIS" },
    { id: 3, foto: "data:image/jpeg;base64,TRES" },
  ];

  it("álbum vazio convida a adicionar e conta zero fotos", async () => {
    renderizar();

    expect(await screen.findByText("0 de 6")).toBeInTheDocument();
    expect(screen.getByText(/Só você vê este álbum/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Adicionar fotos ao álbum" })).toBeEnabled();
    expect(screen.getByRole("link", { name: /^0\s*fotos$/ })).toHaveAttribute("href", "#minhas-fotos");
  });

  it("adiciona fotos ao álbum e atualiza a contagem", async () => {
    const user = userEvent.setup();
    let id = 0;
    photosService.add.mockImplementation(async (foto) => ({ id: ++id, foto }));
    renderizar();
    await screen.findByText("0 de 6");

    await user.upload(screen.getByTestId("foto-album-input"), [imagem("a.jpg"), imagem("b.jpg")]);

    expect(await screen.findByText("2 de 6")).toBeInTheDocument();
    expect(photosService.add).toHaveBeenCalledTimes(2);
    expect(photosService.add).toHaveBeenCalledWith("data:image/jpeg;base64,FOTO_NOVA");
    expect(screen.getByRole("link", { name: /^2\s*fotos$/ })).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith("2 fotos adicionadas!");
    expect(authService.updateMe).not.toHaveBeenCalled();
  });

  it("não passa de 6 fotos: envia só o que cabe e avisa", async () => {
    const user = userEvent.setup();
    photosService.list.mockResolvedValue([1, 2, 3, 4, 5].map((n) => ({ id: n, foto: `data:image/jpeg;base64,${n}` })));
    photosService.add.mockResolvedValue({ id: 6, foto: "data:image/jpeg;base64,6" });
    renderizar();
    await screen.findByText("5 de 6");

    await user.upload(screen.getByTestId("foto-album-input"), [imagem("a.jpg"), imagem("b.jpg")]);

    expect(await screen.findByText("6 de 6")).toBeInTheDocument();
    expect(photosService.add).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith("Cabem só mais 1 no álbum.", expect.anything());
    expect(screen.queryByRole("button", { name: "Adicionar fotos ao álbum" })).not.toBeInTheDocument();
  });

  it("falha ao salvar uma foto avisa e não finge que entrou", async () => {
    const user = userEvent.setup();
    vi.spyOn(console, "error").mockImplementation(() => {});
    photosService.add.mockRejectedValue(new Error("Falha na rede"));
    renderizar();
    await screen.findByText("0 de 6");

    await user.upload(screen.getByTestId("foto-album-input"), imagem());

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Não foi possível salvar a foto.", expect.anything()),
    );
    expect(screen.getByText("0 de 6")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Adicionar fotos ao álbum" })).toBeEnabled();
  });

  it("abre em tela cheia e passa com as setas, o teclado e o dedo", async () => {
    const user = userEvent.setup();
    photosService.list.mockResolvedValue(ALBUM);
    renderizar();

    await user.click(await screen.findByRole("button", { name: "Abrir foto 2 de 3" }));
    const visor = await screen.findByRole("dialog", { name: "Foto 2 de 3" });

    await user.click(within(visor).getByRole("button", { name: "Próxima foto" }));
    expect(within(visor).getByRole("img", { name: "Foto 3 do álbum" })).toHaveAttribute("src", ALBUM[2].foto);
    await user.keyboard("{ArrowRight}");
    expect(within(visor).getByRole("img", { name: "Foto 1 do álbum" })).toBeInTheDocument();
    await user.keyboard("{ArrowLeft}");
    expect(within(visor).getByRole("img", { name: "Foto 3 do álbum" })).toBeInTheDocument();

    const area = within(visor).getByTestId("foto-em-tela-cheia");
    fireEvent.touchStart(area, { touches: [{ clientX: 40 }], changedTouches: [{ clientX: 40 }] });
    fireEvent.touchEnd(area, { changedTouches: [{ clientX: 220 }] });
    expect(within(visor).getByRole("img", { name: "Foto 2 do álbum" })).toBeInTheDocument();
    fireEvent.touchStart(area, { touches: [{ clientX: 200 }], changedTouches: [{ clientX: 200 }] });
    fireEvent.touchEnd(area, { changedTouches: [{ clientX: 180 }] }); // arrasto curto não passa
    expect(within(visor).getByRole("img", { name: "Foto 2 do álbum" })).toBeInTheDocument();
  });

  it("só apaga a foto depois de confirmar", async () => {
    const user = userEvent.setup();
    photosService.list.mockResolvedValue(ALBUM);
    photosService.remove.mockResolvedValue(null);
    renderizar();

    await user.click(await screen.findByRole("button", { name: "Abrir foto 3 de 3" }));
    await user.click(await screen.findByRole("button", { name: "Apagar foto" }));
    await user.click(screen.getByRole("button", { name: /^Cancelar$/ }));
    expect(photosService.remove).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Apagar foto" }));
    await user.click(screen.getByRole("button", { name: "Sim, apagar" }));

    expect(photosService.remove).toHaveBeenCalledWith(3);
    // Era a última da fila: mostra a anterior
    expect(await screen.findByRole("dialog", { name: "Foto 2 de 2" })).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith("Foto apagada.");
  });

  it("álbum que não carrega não derruba o perfil e deixa tentar de novo", async () => {
    const user = userEvent.setup();
    vi.spyOn(console, "error").mockImplementation(() => {});
    photosService.list.mockRejectedValueOnce(new Error("Falha na rede"));
    renderizar();

    expect(await screen.findByText("Não foi possível carregar suas fotos.")).toBeInTheDocument();
    expect(screen.getByText("Yasmim Souza")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Adicionar fotos ao álbum" })).not.toBeInTheDocument();

    photosService.list.mockResolvedValue(ALBUM);
    await user.click(screen.getByRole("button", { name: "Carregar fotos de novo" }));

    expect(await screen.findByText("3 de 6")).toBeInTheDocument();
  });
});
