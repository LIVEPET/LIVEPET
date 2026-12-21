import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { setStoredAuth } from "@/services/api";
import { ABAS, AVISO_DE_DADOS, CADASTRO, ENTRAR, ERROS, ESPERA, FOTO, RECUSA, SENHA as CAMPO_DE_SENHA } from "@/content/clinicaEntrada";
import { criarServidor, resposta, SENHA } from "@/test/servidorDaClinica";
import { escrever, montarEntrada, tocar } from "@/test/entradaDaClinica";

vi.mock("sonner", () => {
  const aviso = vi.fn();
  return { toast: Object.assign(aviso, { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() }) };
});

const RASCUNHO = "livepet_clinica_cadastro_rascunho";
const guardado = () => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage });

const entrarCom = (email, senha = SENHA) => {
  escrever(ENTRAR.email, email);
  escrever(ENTRAR.senha, senha);
  tocar(ENTRAR.botao);
};

const passo1 = ({ cnpj = "12.abc.345/01de-35" } = {}) => {
  escrever("Nome da clínica ou consultório", "Clínica Patinhas");
  if (cnpj === null) fireEvent.click(screen.getByLabelText("Sou pessoa física, sem CNPJ"));
  else escrever("CNPJ", cnpj);
  escrever("Cidade", "Campinas");
  escrever("Estado", "SP");
  escrever("Telefone / WhatsApp", "19987654321");
};
const passo2 = () => {
  escrever("Nome do(a) responsável técnico(a)", "Ana Exemplo");
  escrever("Estado do CRMV", "SP");
  escrever("Número do CRMV", "12345");
};
const passo3 = (email = "nova@clinica.exemplo") => {
  escrever("E-mail da clínica", email);
  escrever("Crie uma senha", SENHA);
};
const ateOPasso3 = async (opcoes) => {
  passo1(opcoes);
  tocar(CADASTRO.continuar);
  await screen.findByRole("heading", { name: "Responsável técnico" });
  passo2();
  tocar(CADASTRO.continuar);
  await screen.findByRole("heading", { name: "Seu acesso" });
  passo3();
};

let servidor;
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.clearAllMocks();
  servidor = criarServidor();
  vi.stubGlobal("fetch", servidor.fetch);
  vi.stubEnv("VITE_CLINICA_CONFERENCIA", "sim");
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("Entrar na área da clínica", () => {
  it("mostra a identidade, a foto e a volta para o tutor sempre no topo", async () => {
    montarEntrada();
    expect(screen.getByRole("heading", { level: 1, name: ENTRAR.titulo })).toBeInTheDocument();
    expect(screen.getByAltText(FOTO.alt)).toBeInTheDocument();
    expect(document.title).toBe(ENTRAR.tituloDaPagina);
    const chave = screen.getByRole("navigation", { name: "Escolha a sua área" });
    expect(chave).toContainElement(screen.getByRole("link", { name: "Sou tutor" }));
    expect(screen.getByRole("link", { name: "Sou tutor" })).toHaveAttribute("href", "/login");
    expect(screen.getByRole("link", { name: "Sou tutor" })).toHaveAccessibleDescription("Cuida de um pet em casa? Entre como tutor.");
    expect(screen.getByRole("link", { name: "Sou clínica" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Voltar ao site" })).toHaveAttribute("href", "/");
    // Palavras que o parecer proíbe nesta tela.
    expect(document.body.textContent).not.toMatch(/parceir|verificad|certificad|conferida pelo/i);
    fireEvent.click(screen.getByRole("link", { name: "Sou tutor" }));
    expect(await screen.findByText("Tela do tutor")).toBeInTheDocument();
  });

  it("clínica aprovada entra no painel", async () => {
    servidor.criar({ email: "aprovada@clinica.exemplo", nome: "Clínica Aprovada" }, { situacao: "aprovada" });
    montarEntrada();
    entrarCom("Aprovada@Clinica.Exemplo");
    expect(await screen.findByText("Painel aberto")).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith("Painel da Clínica Aprovada liberado.");
    expect(guardado()).not.toContain(SENHA);
  });

  it("servidor antigo, sem a conferência na resposta, vale como aprovada", async () => {
    servidor = criarServidor({ antigo: true });
    vi.stubGlobal("fetch", servidor.fetch);
    servidor.criar({ email: "antiga@clinica.exemplo" });
    montarEntrada();
    entrarCom("antiga@clinica.exemplo");
    expect(await screen.findByText("Painel aberto")).toBeInTheDocument();
  });

  it("volta para a tela do painel que a pessoa tentou abrir", async () => {
    servidor.criar({ email: "aprovada@clinica.exemplo" }, { situacao: "aprovada" });
    montarEntrada("/clinica/agenda");
    await screen.findByRole("heading", { name: ENTRAR.titulo });
    entrarCom("aprovada@clinica.exemplo");
    expect(await screen.findByText("Agenda aberta")).toBeInTheDocument();
  });

  it("clínica aguardando vai para a sala de espera e não vê o painel nem o aviso de liberado", async () => {
    servidor.criar({ email: "aguardando@clinica.exemplo" });
    montarEntrada();
    entrarCom("aguardando@clinica.exemplo");
    expect(await screen.findByRole("heading", { name: ESPERA.titulo })).toBeInTheDocument();
    expect(screen.queryByText("Painel aberto")).not.toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("clínica recusada vê o motivo e o caminho para corrigir", async () => {
    servidor.criar({ email: "recusada@clinica.exemplo" }, { situacao: "recusada", motivo: "O CRMV informado não foi encontrado." });
    montarEntrada();
    entrarCom("recusada@clinica.exemplo");
    expect(await screen.findByRole("heading", { name: RECUSA.titulo })).toBeInTheDocument();
    expect(screen.getByText("O CRMV informado não foi encontrado.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: RECUSA.botao })).toBeInTheDocument();
  });

  it("campo vazio: avisa no campo e não chama o servidor", async () => {
    montarEntrada();
    tocar(ENTRAR.botao);
    const email = screen.getByLabelText(ENTRAR.email);
    expect(email).toHaveAttribute("aria-invalid", "true");
    expect(email).toHaveAccessibleDescription(ERROS.faltaCampo);
    expect(email).toHaveFocus();
    expect(servidor.pedidosPara("/api/clinicas/login")).toHaveLength(0);
  });

  it.each([
    ["e-mail ou senha errados", () => {}, ENTRAR.erroDeAcesso],
    ["muitas tentativas (429)", (s) => s.umaVez("/api/clinicas/login", () => resposta({ detail: "Too Many Requests" }, 429, { "Retry-After": "60" })), ERROS.muitasTentativas],
    ["dado recusado pelo servidor (422)", (s) => s.umaVez("/api/clinicas/login", () => resposta({ detail: [{ loc: ["body", "email"], msg: "value is not a valid email address" }] }, 422)), ENTRAR.erroDeAcesso],
    ["servidor dormindo ou fora do ar", (s) => s.umaVez("/api/clinicas/login", () => resposta({ detail: "Service Unavailable" }, 503)), ERROS.servidor],
    ["falha de rede", (s) => s.umaVez("/api/clinicas/login", () => { throw new TypeError("Failed to fetch"); }), ERROS.servidor],
    ["sem internet", () => vi.spyOn(navigator, "onLine", "get").mockReturnValue(false), ERROS.semInternet],
  ])("%s: mostra o aviso e mantém o que foi digitado", async (_, preparar, texto) => {
    setStoredAuth("ficha-do-tutor", { id: 1 });
    preparar(servidor);
    montarEntrada();
    entrarCom("clinica@clinica.exemplo", "Digitada123");
    expect(await screen.findByRole("alert")).toHaveTextContent(texto);
    expect(screen.getByLabelText(ENTRAR.email)).toHaveValue("clinica@clinica.exemplo");
    expect(screen.getByLabelText(ENTRAR.senha)).toHaveValue("Digitada123");
    expect(screen.getByRole("button", { name: ENTRAR.botao })).toBeEnabled();
    expect(localStorage.getItem("livepet_access_token")).toBe("ficha-do-tutor");
    expect(guardado()).not.toContain("Digitada123");
  });

  it("senha: começa escondida; o olho mostra e esconde sem tirar o foco nem o cursor do lugar", () => {
    montarEntrada();
    const senha = screen.getByLabelText(ENTRAR.senha);
    expect(senha).toHaveAttribute("type", "password");
    expect(senha).toHaveAttribute("autocomplete", "current-password");
    escrever(ENTRAR.senha, "Ficticia123");
    senha.focus();
    senha.setSelectionRange(3, 5);

    const olho = screen.getByRole("button", { name: CAMPO_DE_SENHA.mostrar });
    expect(olho).toHaveAttribute("aria-controls", senha.id);
    expect(olho).toHaveAttribute("type", "button");
    // Com o ponteiro, o foco continua na caixa de digitar.
    expect(fireEvent.mouseDown(olho)).toBe(false);
    fireEvent.click(olho);
    expect(senha).toHaveAttribute("type", "text");
    expect(senha).toHaveValue("Ficticia123");
    expect(senha).toHaveFocus();
    expect([senha.selectionStart, senha.selectionEnd]).toEqual([3, 5]);
    expect(screen.getByText(CAMPO_DE_SENHA.ficouVisivel)).toBeInTheDocument();
    expect(senha).toHaveAttribute("autocapitalize", "none");
    expect(senha).toHaveAttribute("spellcheck", "false");

    tocar(CAMPO_DE_SENHA.esconder);
    expect(senha).toHaveAttribute("type", "password");
    expect(senha).toHaveValue("Ficticia123");
    expect([senha.selectionStart, senha.selectionEnd]).toEqual([3, 5]);
    expect(screen.getByText(CAMPO_DE_SENHA.ficouEscondida)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: CAMPO_DE_SENHA.mostrar })).toBeInTheDocument();
    expect(servidor.pedidosPara("/api/clinicas/login")).toHaveLength(0);
    expect(guardado()).not.toContain("Ficticia123");
  });

  it("senha visível volta a ficar escondida ao enviar e ao trocar de tela, com o mesmo aviso de erro", async () => {
    montarEntrada();
    escrever(ENTRAR.email, "ninguem@clinica.exemplo");
    escrever(ENTRAR.senha, "Ficticia123");
    tocar(CAMPO_DE_SENHA.mostrar);
    expect(screen.getByLabelText(ENTRAR.senha)).toHaveAttribute("type", "text");
    tocar(ENTRAR.botao);
    expect(await screen.findByRole("alert")).toHaveTextContent(ENTRAR.erroDeAcesso);
    expect(screen.getByLabelText(ENTRAR.senha)).toHaveAttribute("type", "password");
    expect(screen.getByLabelText(ENTRAR.senha)).toHaveValue("Ficticia123");

    tocar(CAMPO_DE_SENHA.mostrar);
    expect(screen.getByLabelText(ENTRAR.senha)).toHaveAttribute("type", "text");
    tocar(ABAS.cadastrar);
    await screen.findByRole("heading", { name: CADASTRO.titulo });
    tocar(CADASTRO.voltar);
    await screen.findByRole("heading", { name: ENTRAR.titulo });
    expect(screen.getByLabelText(ENTRAR.senha)).toHaveAttribute("type", "password");
  });

  it("avisa quando o Caps Lock está ligado, sem dizer nada sobre a senha estar certa", () => {
    montarEntrada();
    const senha = screen.getByLabelText(ENTRAR.senha);
    expect(screen.queryByText(CAMPO_DE_SENHA.capsLock)).not.toBeInTheDocument();
    fireEvent.keyDown(senha, { key: "A", modifierCapsLock: true });
    expect(screen.getByText(CAMPO_DE_SENHA.capsLock)).toBeInTheDocument();
    fireEvent.keyUp(senha, { key: "CapsLock", modifierCapsLock: false });
    expect(screen.queryByText(CAMPO_DE_SENHA.capsLock)).not.toBeInTheDocument();
    fireEvent.keyDown(senha, { key: "B", modifierCapsLock: true });
    expect(screen.getByText(CAMPO_DE_SENHA.capsLock)).toBeInTheDocument();
    fireEvent.blur(senha);
    expect(screen.queryByText(CAMPO_DE_SENHA.capsLock)).not.toBeInTheDocument();
    // O campo do e-mail não ganha esse aviso.
    fireEvent.keyDown(screen.getByLabelText(ENTRAR.email), { key: "A", modifierCapsLock: true });
    expect(screen.queryByText(CAMPO_DE_SENHA.capsLock)).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(servidor.pedidosPara("/api/clinicas/login")).toHaveLength(0);
  });

  it("servidor demorando: avisa que pode esperar e não deixa enviar duas vezes", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    servidor.criar({ email: "aprovada@clinica.exemplo" }, { situacao: "aprovada" });
    let soltar;
    servidor.umaVez("/api/clinicas/login", () => new Promise((feito) => {
      soltar = () => feito(resposta({ detail: "Service Unavailable" }, 503));
    }));
    montarEntrada();
    entrarCom("aprovada@clinica.exemplo");
    expect(screen.getByRole("button", { name: ENTRAR.enviando })).toBeDisabled();
    expect(screen.queryByText(ERROS.demora)).not.toBeInTheDocument();
    await act(async () => { await vi.advanceTimersByTimeAsync(8000); });
    expect(screen.getByRole("status")).toHaveTextContent(ERROS.demora);
    await act(async () => { soltar(); });
    expect(await screen.findByRole("alert")).toHaveTextContent(ERROS.servidor);
    expect(screen.queryByText(ERROS.demora)).not.toBeInTheDocument();
    expect(servidor.pedidosPara("/api/clinicas/login")).toHaveLength(1);
  });
});

describe("Cadastro da clínica em três passos", () => {
  it("abre pelo botão, mostra os passos e volta para o entrar", async () => {
    montarEntrada();
    tocar(ENTRAR.cadastrar);
    expect(await screen.findByRole("heading", { level: 1, name: CADASTRO.titulo })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Passo 1 de 3: Sua clínica" })).toBeInTheDocument();
    expect(screen.getByText("São três passos curtos. Antes de abrir o painel, uma pessoa confere o cadastro.")).toBeInTheDocument();
    expect(document.title).toBe(CADASTRO.tituloDaPagina);
    expect(screen.getByRole("link", { name: "Sou tutor" })).toHaveAttribute("href", "/login");
    tocar(CADASTRO.voltar);
    expect(await screen.findByRole("heading", { name: ENTRAR.titulo })).toBeInTheDocument();
  });

  it("envia o cadastro com o CNPJ de letras do exemplo oficial e leva para a sala de espera", async () => {
    montarEntrada("/clinica/entrar#cadastro");
    passo1();
    // No celular o teclado do CNPJ precisa ter letras, e o telefone fica no passo da clínica.
    expect(screen.getByLabelText("CNPJ")).toHaveValue("12.ABC.345/01DE-35");
    expect(screen.getByLabelText("CNPJ")).toHaveAttribute("inputmode", "text");
    expect(screen.getByLabelText("Telefone / WhatsApp")).toHaveValue("(19) 98765-4321");
    expect(screen.queryByLabelText(/CPF|RG|documento/i)).not.toBeInTheDocument();
    tocar(CADASTRO.continuar);

    const titulo2 = await screen.findByRole("heading", { level: 1, name: "Responsável técnico" });
    await waitFor(() => expect(titulo2).toHaveFocus());
    expect(screen.getByRole("list", { name: "Passo 2 de 3: Responsável técnico" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Telefone / WhatsApp")).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/CPF|RG|documento/i)).not.toBeInTheDocument();
    passo2();
    tocar(CADASTRO.continuar);

    await screen.findByRole("heading", { level: 1, name: "Seu acesso" });
    expect(screen.queryByLabelText(/CPF|RG|documento/i)).not.toBeInTheDocument();
    expect(screen.getByText(AVISO_DE_DADOS.texto({ conferencia: true, consulta: false }))).toBeInTheDocument();
    expect(screen.getByText(/^Usamos estes dados para conferir o cadastro, criar o acesso e mostrar a clínica aos tutores\./)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Política de Privacidade" })).not.toBeInTheDocument();
    // Sem quem responde pelos dados e sem contato, o bloco não aparece e nada fala de consulta externa.
    expect(screen.queryByRole("button", { name: "Como usamos seus dados" })).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/Política de Privacidade|em breve|OpenCNPJ|CONFIRMAR COM|PREENCHER/i);
    passo3("Nova@Clinica.Exemplo");
    tocar("Enviar para conferência");

    expect(await screen.findByRole("heading", { name: ESPERA.titulo })).toBeInTheDocument();
    expect(servidor.pedidosPara("/api/clinicas/register")[0].corpo).toEqual({
      nome: "Clínica Patinhas", sem_cnpj: false, cnpj: "12ABC34501DE35", cidade: "Campinas", uf: "SP",
      responsavel_nome: "Ana Exemplo", crmv: "CRMV-SP 12345", telefone: "(19) 98765-4321",
      email: "nova@clinica.exemplo", senha: SENHA,
    });
    expect(toast.success).toHaveBeenCalledWith(CADASTRO.enviado);
    expect(screen.queryByText("Painel aberto")).not.toBeInTheDocument();
    expect(guardado()).not.toContain(SENHA);
    expect(sessionStorage.getItem(RASCUNHO)).toBeNull();
  });

  it("aceita CNPJ só de números", async () => {
    montarEntrada("/clinica/entrar#cadastro");
    await ateOPasso3({ cnpj: "11222333000181" });
    tocar("Enviar para conferência");
    await screen.findByRole("heading", { name: ESPERA.titulo });
    expect(servidor.pedidosPara("/api/clinicas/register")[0].corpo).toMatchObject({ sem_cnpj: false, cnpj: "11222333000181" });
  });

  it("pessoa física: o CNPJ some e o cadastro segue sem ele", async () => {
    montarEntrada("/clinica/entrar#cadastro");
    await ateOPasso3({ cnpj: null });
    tocar("Enviar para conferência");
    await screen.findByRole("heading", { name: ESPERA.titulo });
    expect(servidor.pedidosPara("/api/clinicas/register")[0].corpo).toMatchObject({ sem_cnpj: true, cnpj: null });
  });

  it("CNPJ que não fecha: explica no campo, leva o foco para ele e não avança", async () => {
    montarEntrada("/clinica/entrar#cadastro");
    passo1({ cnpj: "12.ABC.345/01DE-36" });
    tocar(CADASTRO.continuar);
    const cnpj = screen.getByLabelText("CNPJ");
    await waitFor(() => expect(cnpj).toHaveFocus());
    expect(cnpj).toHaveAttribute("aria-invalid", "true");
    expect(cnpj).toHaveAccessibleDescription(expect.stringContaining(ERROS.cnpj));
    expect(screen.getByRole("list", { name: "Passo 1 de 3: Sua clínica" })).toBeInTheDocument();
    // Ao escolher pessoa física, o campo e o erro saem.
    fireEvent.click(screen.getByLabelText("Sou pessoa física, sem CNPJ"));
    expect(screen.queryByLabelText("CNPJ")).not.toBeInTheDocument();
    expect(screen.queryByText(ERROS.cnpj)).not.toBeInTheDocument();
  });

  it("cada passo aponta o que falta antes de seguir", async () => {
    montarEntrada("/clinica/entrar#cadastro");
    tocar(CADASTRO.continuar);
    expect(screen.getAllByText(ERROS.faltaCampo).length).toBeGreaterThanOrEqual(3);
    expect(screen.getByText(ERROS.faltaCnpj)).toBeInTheDocument();
    passo1();
    tocar(CADASTRO.continuar);
    await screen.findByRole("heading", { name: "Responsável técnico" });
    tocar(CADASTRO.continuar);
    expect(screen.getByText(ERROS.crmvUf)).toBeInTheDocument();
    expect(screen.getByText(ERROS.crmvNumero)).toBeInTheDocument();
    passo2();
    expect(screen.getByLabelText("Número do CRMV")).toHaveAttribute("inputmode", "numeric");
    tocar(CADASTRO.continuar);
    await screen.findByRole("heading", { name: "Seu acesso" });
    escrever("E-mail da clínica", "sem-arroba");
    escrever("Crie uma senha", "curta");
    tocar("Enviar para conferência");
    expect(screen.getByText(ERROS.confira)).toBeInTheDocument();
    expect(screen.getByText(ERROS.senha)).toBeInTheDocument();
    expect(servidor.pedidosPara("/api/clinicas/register")).toHaveLength(0);
  });

  it("voltar um passo mantém o que já foi preenchido", async () => {
    montarEntrada("/clinica/entrar#cadastro");
    passo1();
    tocar(CADASTRO.continuar);
    await screen.findByRole("heading", { name: "Responsável técnico" });
    passo2();
    tocar(CADASTRO.voltar);
    expect(await screen.findByLabelText("Nome da clínica ou consultório")).toHaveValue("Clínica Patinhas");
    expect(screen.getByLabelText("Estado")).toHaveValue("SP");
    tocar(CADASTRO.continuar);
    expect(await screen.findByLabelText("Número do CRMV")).toHaveValue("12345");
  });

  it("campo recusado pelo servidor (422): volta ao passo dele sem perder o resto", async () => {
    servidor.umaVez("/api/clinicas/register", () => resposta({
      detail: [{ loc: ["body", "crmv"], msg: "Value error, Informe o CRMV com estado e número.", type: "value_error" }],
    }, 422));
    montarEntrada("/clinica/entrar#cadastro");
    await ateOPasso3();
    tocar("Enviar para conferência");

    const numero = await screen.findByLabelText("Número do CRMV");
    await waitFor(() => expect(numero).toHaveFocus());
    expect(numero).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Informe o CRMV com estado e número.")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(ERROS.camposRecusados);
    expect(numero).toHaveValue("12345");
    tocar(CADASTRO.continuar);
    expect(await screen.findByLabelText("E-mail da clínica")).toHaveValue("nova@clinica.exemplo");
    expect(screen.getByLabelText("Crie uma senha")).toHaveValue(SENHA);
    tocar("Enviar para conferência");
    expect(await screen.findByRole("heading", { name: ESPERA.titulo })).toBeInTheDocument();
  });

  it("o aviso de um envio que falhou some quando a pessoa muda algo ou volta um passo", async () => {
    servidor.umaVez("/api/clinicas/register", () => resposta({ detail: "Service Unavailable" }, 503));
    montarEntrada("/clinica/entrar#cadastro");
    await ateOPasso3();
    tocar("Enviar para conferência");
    expect(await screen.findByRole("alert")).toHaveTextContent(ERROS.servidor);
    escrever("E-mail da clínica", "outra@clinica.exemplo");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    servidor.umaVez("/api/clinicas/register", () => resposta({ detail: "Service Unavailable" }, 503));
    tocar("Enviar para conferência");
    expect(await screen.findByRole("alert")).toHaveTextContent(ERROS.servidor);
    tocar(CADASTRO.voltar);
    await screen.findByRole("heading", { name: "Responsável técnico" });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("o número do CRMV não passa de 8 dígitos e a senha não passa do limite do servidor", async () => {
    montarEntrada("/clinica/entrar#cadastro");
    passo1();
    tocar(CADASTRO.continuar);
    await screen.findByRole("heading", { name: "Responsável técnico" });
    const numero = screen.getByLabelText("Número do CRMV");
    expect(numero).toHaveAttribute("maxlength", "8");
    escrever("Número do CRMV", "12.345-6789 0");
    expect(numero).toHaveValue("12345678");
    escrever("Nome do(a) responsável técnico(a)", "Ana Exemplo");
    escrever("Estado do CRMV", "SP");
    tocar(CADASTRO.continuar);
    await screen.findByRole("heading", { name: "Seu acesso" });
    expect(screen.getByLabelText("Crie uma senha")).toHaveAttribute("maxlength", "100");
  });

  it("em cidade e estado, o erro vem depois da explicação do campo, como nos outros", async () => {
    montarEntrada("/clinica/entrar#cadastro");
    tocar(CADASTRO.continuar);
    const grupo = screen.getByRole("group", { name: "Cidade e estado" });
    const ajuda = grupo.querySelector("#ec-onde-ajuda");
    const erro = grupo.querySelector("#ec-cidade-erro");
    expect(erro).toHaveTextContent(ERROS.faltaCampo);
    expect(ajuda.compareDocumentPosition(erro) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByLabelText("Cidade")).toHaveAttribute("aria-describedby", "ec-cidade-erro");
  });

  it("e-mail já cadastrado: mostra a resposta do servidor e mantém os dados", async () => {
    servidor.criar({ email: "nova@clinica.exemplo" }, { senha: "Outra1234" });
    montarEntrada("/clinica/entrar#cadastro");
    await ateOPasso3();
    tocar("Enviar para conferência");
    expect(await screen.findByRole("alert")).toHaveTextContent("E-mail já cadastrado.");
    expect(screen.getByLabelText("E-mail da clínica")).toHaveValue("nova@clinica.exemplo");
    expect(screen.getByLabelText("Crie uma senha")).toHaveValue(SENHA);
  });

  it("servidor caiu no meio do envio: mantém tudo e, ao tentar de novo, não duplica o cadastro", async () => {
    // O cadastro foi criado, mas a resposta se perdeu no caminho.
    servidor.umaVez("/api/clinicas/register", () => {
      servidor.criar({ email: "nova@clinica.exemplo", nome: "Clínica Patinhas" });
      throw new TypeError("Failed to fetch");
    });
    montarEntrada("/clinica/entrar#cadastro");
    await ateOPasso3();
    tocar("Enviar para conferência");
    expect(await screen.findByRole("alert")).toHaveTextContent(ERROS.servidor);
    expect(screen.getByLabelText("E-mail da clínica")).toHaveValue("nova@clinica.exemplo");
    expect(screen.getByLabelText("Crie uma senha")).toHaveValue(SENHA);
    expect(JSON.parse(sessionStorage.getItem(RASCUNHO)).nome).toBe("Clínica Patinhas");

    tocar("Enviar para conferência");
    expect(await screen.findByRole("heading", { name: ESPERA.titulo })).toBeInTheDocument();
    expect(servidor.pedidosPara("/api/clinicas/register")).toHaveLength(2);
  });

  it("guarda um rascunho nesta aba, sem a senha, e traz de volta ao reabrir", async () => {
    const primeira = montarEntrada("/clinica/entrar#cadastro");
    await ateOPasso3();
    const rascunho = JSON.parse(sessionStorage.getItem(RASCUNHO));
    expect(rascunho).toMatchObject({ nome: "Clínica Patinhas", cnpj: "12.ABC.345/01DE-35", crmvNumero: "12345", email: "nova@clinica.exemplo" });
    expect(rascunho).not.toHaveProperty("senha");
    expect(guardado()).not.toContain(SENHA);
    primeira.unmount();

    montarEntrada("/clinica/entrar#cadastro");
    expect(screen.getByLabelText("Nome da clínica ou consultório")).toHaveValue("Clínica Patinhas");
    expect(screen.getByLabelText("CNPJ")).toHaveValue("12.ABC.345/01DE-35");
  });

  it("senha do cadastro: as regras são marcadas enquanto a pessoa digita", async () => {
    montarEntrada("/clinica/entrar#cadastro");
    await ateOPasso3();
    const senha = screen.getByLabelText("Crie uma senha");
    const marcadas = () => CAMPO_DE_SENHA.regras.map(({ texto }) => screen.getByText(texto).closest("li").dataset.ok);
    expect(senha).toHaveAttribute("autocomplete", "new-password");

    escrever("Crie uma senha", "");
    expect(marcadas()).toEqual(["false", "false", "false"]);
    expect(screen.queryByText(CAMPO_DE_SENHA.contagem(0, 3))).not.toBeInTheDocument();
    expect(senha).toHaveAccessibleDescription(
      "A senha precisa ter: Pelo menos 6 caracteres (falta) Pelo menos uma letra (sem acento) (falta) Pelo menos um número (falta)",
    );

    escrever("Crie uma senha", "abc");
    expect(marcadas()).toEqual(["false", "true", "false"]);
    expect(screen.getByText(CAMPO_DE_SENHA.contagem(1, 3))).toBeInTheDocument();
    escrever("Crie uma senha", "abcdef");
    expect(marcadas()).toEqual(["true", "true", "false"]);
    escrever("Crie uma senha", "ééééé1");
    expect(marcadas()).toEqual(["true", "false", "true"]);
    escrever("Crie uma senha", "abcde1");
    expect(marcadas()).toEqual(["true", "true", "true"]);
    expect(screen.getByText(CAMPO_DE_SENHA.contagem(3, 3))).toBeInTheDocument();
    expect(senha).toHaveAccessibleDescription(expect.stringContaining("Pelo menos um número (cumprida)"));
    // As regras não dependem só da cor: cada linha diz se foi cumprida.
    expect(screen.getAllByText(CAMPO_DE_SENHA.cumprida, { exact: false })).toHaveLength(3);
    expect(guardado()).not.toContain("abcde1");
  });

  it("senha do cadastro: o olho mostra a senha e ela se esconde de novo ao enviar", async () => {
    montarEntrada("/clinica/entrar#cadastro");
    await ateOPasso3();
    escrever("Crie uma senha", "curta");
    tocar(CAMPO_DE_SENHA.mostrar);
    expect(screen.getByLabelText("Crie uma senha")).toHaveAttribute("type", "text");
    tocar("Enviar para conferência");
    expect(screen.getByText(ERROS.senha)).toBeInTheDocument();
    expect(screen.getByLabelText("Crie uma senha")).toHaveAttribute("type", "password");
    expect(screen.getByLabelText("Crie uma senha")).toHaveValue("curta");
    expect(screen.queryByText(CAMPO_DE_SENHA.capsLock)).not.toBeInTheDocument();
    expect(servidor.pedidosPara("/api/clinicas/register")).toHaveLength(0);

    // Trocar de passo e voltar: a senha continua escondida.
    tocar(CAMPO_DE_SENHA.mostrar);
    tocar(CADASTRO.voltar);
    await screen.findByRole("heading", { name: "Responsável técnico" });
    tocar(CADASTRO.continuar);
    await screen.findByRole("heading", { name: "Seu acesso" });
    expect(screen.getByLabelText("Crie uma senha")).toHaveAttribute("type", "password");
  });

  it("entrar em uma conta apaga o rascunho do cadastro deixado nesta aba", async () => {
    sessionStorage.setItem(RASCUNHO, JSON.stringify({ nome: "Clínica Patinhas", email: "nova@clinica.exemplo" }));
    servidor.criar({ email: "aprovada@clinica.exemplo" }, { situacao: "aprovada" });
    const primeira = montarEntrada();
    entrarCom("aprovada@clinica.exemplo");
    expect(await screen.findByText("Painel aberto")).toBeInTheDocument();
    expect(sessionStorage.getItem(RASCUNHO)).toBeNull();
    primeira.unmount();

    montarEntrada("/clinica/entrar#cadastro");
    expect(screen.getByLabelText("Nome da clínica ou consultório")).toHaveValue("");
  });

  it("entrada que falha (senha errada) mantém o rascunho do cadastro", async () => {
    sessionStorage.setItem(RASCUNHO, JSON.stringify({ nome: "Clínica Patinhas", email: "nova@clinica.exemplo" }));
    servidor.criar({ email: "aprovada@clinica.exemplo" }, { situacao: "aprovada" });
    const primeira = montarEntrada();
    entrarCom("aprovada@clinica.exemplo", "SenhaErrada123");
    expect(await screen.findByRole("alert")).toHaveTextContent(ENTRAR.erroDeAcesso);
    expect(JSON.parse(sessionStorage.getItem(RASCUNHO)).nome).toBe("Clínica Patinhas");
    primeira.unmount();

    montarEntrada("/clinica/entrar#cadastro");
    expect(screen.getByLabelText("Nome da clínica ou consultório")).toHaveValue("Clínica Patinhas");
  });

  it("sem a conferência ligada no servidor, os textos não falam dela", async () => {
    vi.stubEnv("VITE_CLINICA_CONFERENCIA", "nao");
    montarEntrada("/clinica/entrar#cadastro");
    expect(screen.getByText("São três passos curtos.")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/confere o cadastro/);
    await ateOPasso3();
    expect(screen.queryByRole("button", { name: "Enviar para conferência" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Criar cadastro" })).toBeInTheDocument();
    expect(screen.getByText(/^Usamos estes dados para criar o acesso e mostrar a clínica aos tutores\./)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/conferir o cadastro/);
  });
});
