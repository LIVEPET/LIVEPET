import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { setStoredAuth, setStoredClinicAuth } from "@/services/api";
import { CADASTRO, ENTRAR, ERROS, ESPERA, RECUSA } from "@/content/clinicaEntrada";
import { criarServidor, resposta, SENHA } from "@/test/servidorDaClinica";
import { escrever, montarEntrada, tocar } from "@/test/entradaDaClinica";

vi.mock("sonner", () => {
  const aviso = vi.fn();
  return { toast: Object.assign(aviso, { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() }) };
});

const EMAIL = "espera@clinica.exemplo";
const passar = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

let servidor;
// Abre a tela com a sessão de uma clínica já guardada no navegador.
const abrirComo = (opcoes = {}, caminho = "/clinica/aguardando", dados = {}) => {
  const clinica = servidor.criar({ email: EMAIL, nome: "Clínica Patinhas", ...dados }, opcoes);
  setStoredClinicAuth(servidor.fichaDe(clinica), clinica);
  return { clinica, tela: montarEntrada(caminho) };
};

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

describe("Sala de espera da clínica", () => {
  it("mostra a situação, o texto sem e-mail e a volta para o tutor no topo", async () => {
    abrirComo();
    expect(await screen.findByRole("heading", { level: 1, name: ESPERA.titulo })).toBeInTheDocument();
    expect(screen.getByText(/Este aviso não chega por e-mail\./)).toBeInTheDocument();
    expect(screen.queryByText(/O resultado vai para o e-mail do cadastro/)).not.toBeInTheDocument();
    expect(document.title).toBe(ESPERA.tituloDaPagina);
    expect(screen.getByRole("link", { name: "Sou tutor" })).toHaveAttribute("href", "/login");
    expect(screen.getByRole("link", { name: "Voltar ao site" })).toHaveAttribute("href", "/");
    // Nada de prazo, selo ou promessa.
    expect(document.body.textContent).not.toMatch(/parceir|verificad|certificad|horas|dias úteis/i);
    const botoes = screen.getAllByRole("button").map((botao) => botao.textContent);
    expect(botoes).toEqual([ESPERA.verDados, ESPERA.verDeNovo, ESPERA.sair]);
  });

  it("só fala de e-mail quando o servidor diz que avisa por e-mail", async () => {
    abrirComo({ avisa: true });
    expect(await screen.findByText(/O resultado vai para o e-mail do cadastro\./)).toBeInTheDocument();
    expect(screen.queryByText(/Este aviso não chega por e-mail/)).not.toBeInTheDocument();
  });

  it.each(["/clinica", "/clinica/agenda"])("endereço direto %s não abre o painel de quem está aguardando", async (caminho) => {
    abrirComo({}, caminho);
    expect(await screen.findByRole("heading", { name: ESPERA.titulo })).toBeInTheDocument();
    expect(screen.queryByText("Painel aberto")).not.toBeInTheDocument();
    expect(screen.queryByText("Agenda aberta")).not.toBeInTheDocument();
  });

  it("não cai em laço de login: as recusas (403) do painel não encerram a sessão", async () => {
    abrirComo({}, "/clinica");
    const ficha = localStorage.getItem("livepet_clinic_access_token");
    await screen.findByRole("heading", { name: ESPERA.titulo });
    await waitFor(() => expect(servidor.pedidos.some((p) => p.caminho !== "/api/clinicas/perfil" && p.caminho.startsWith("/api/clinicas/"))).toBe(true));
    await act(async () => {});
    expect(screen.getByRole("heading", { name: ESPERA.titulo })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: ENTRAR.titulo })).not.toBeInTheDocument();
    expect(localStorage.getItem("livepet_clinic_access_token")).toBe(ficha);
  });

  it("sem sessão, a sala de espera leva para o entrar", async () => {
    montarEntrada("/clinica/aguardando");
    expect(await screen.findByRole("heading", { name: ENTRAR.titulo })).toBeInTheDocument();
  });

  it("clínica já aprovada (ou de servidor antigo) vai direto para o painel", async () => {
    abrirComo({ situacao: "aprovada" });
    expect(await screen.findByText("Painel aberto")).toBeInTheDocument();
    cleanup();
    localStorage.clear();
    servidor = criarServidor({ antigo: true });
    vi.stubGlobal("fetch", servidor.fetch);
    abrirComo();
    expect(await screen.findByText("Painel aberto")).toBeInTheDocument();
  });

  it("ver meus dados mostra o que foi enviado, sem senha", async () => {
    abrirComo({}, "/clinica/aguardando", { cnpj: "12ABC34501DE35" });
    await screen.findByRole("heading", { name: ESPERA.titulo });
    const botao = screen.getByRole("button", { name: ESPERA.verDados });
    expect(botao).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(botao);
    const dados = within(screen.getByRole("region", { name: "Dados enviados" }));
    ["Clínica Patinhas", "12.ABC.345/01DE-35", "Campinas / SP", "Ana Exemplo", "CRMV-SP 12345", "(19) 98765-4321", EMAIL]
      .forEach((valor) => expect(dados.getByText(valor)).toBeInTheDocument());
    expect(document.body.textContent).not.toContain(SENHA);
    expect(screen.getByRole("region", { name: "Dados enviados" }).textContent).not.toMatch(/senha/i);
    tocar(ESPERA.esconderDados);
    expect(screen.queryByRole("region", { name: "Dados enviados" })).not.toBeInTheDocument();
  });

  it("ver a situação de novo consulta na hora e diz o que veio", async () => {
    abrirComo();
    await screen.findByRole("heading", { name: ESPERA.titulo });
    const antes = servidor.pedidosPara("/api/clinicas/perfil").length;
    tocar(ESPERA.verDeNovo);
    expect(await screen.findByText(ESPERA.continua)).toBeInTheDocument();
    expect(servidor.pedidosPara("/api/clinicas/perfil").length).toBe(antes + 1);

    servidor.umaVez("/api/clinicas/perfil", () => resposta({ detail: "Too Many Requests" }, 429, { "Retry-After": "60" }));
    tocar(ESPERA.verDeNovo);
    expect(await screen.findByText(ERROS.muitasTentativas)).toBeInTheDocument();

    servidor.umaVez("/api/clinicas/perfil", () => { throw new TypeError("Failed to fetch"); });
    tocar(ESPERA.verDeNovo);
    expect(await screen.findByText(ESPERA.semResposta)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: ESPERA.titulo })).toBeInTheDocument();
  });

  it("aprovada com a tela aberta: avisa e entra sozinha no painel", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    abrirComo();
    await screen.findByRole("heading", { name: ESPERA.titulo });
    await passar(10000);
    expect(screen.getByRole("heading", { name: ESPERA.titulo })).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();

    servidor.mudar(EMAIL, "aprovada");
    await passar(20000);
    expect(await screen.findByRole("heading", { name: "Painel da Clínica Patinhas liberado." })).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith("Painel da Clínica Patinhas liberado.");
    expect(screen.queryByRole("button", { name: ESPERA.verDeNovo })).not.toBeInTheDocument();
    await passar(900);
    expect(await screen.findByText("Painel aberto")).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledTimes(1);
  });

  it("aprovada ao tocar em ver de novo também entra no painel", async () => {
    abrirComo();
    await screen.findByRole("heading", { name: ESPERA.titulo });
    servidor.mudar(EMAIL, "aprovada");
    tocar(ESPERA.verDeNovo);
    expect(await screen.findByText("Painel aberto")).toBeInTheDocument();
  });

  it("recusada com a tela aberta: troca para o motivo e para de consultar", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    abrirComo();
    await screen.findByRole("heading", { name: ESPERA.titulo });
    servidor.mudar(EMAIL, "recusada", { motivo: "O CRMV informado não foi encontrado." });
    await passar(10000);
    expect(await screen.findByRole("heading", { name: RECUSA.titulo })).toBeInTheDocument();
    expect(screen.getByText("O CRMV informado não foi encontrado.")).toBeInTheDocument();
    const consultas = servidor.pedidosPara("/api/clinicas/perfil").length;
    await passar(600000);
    expect(servidor.pedidosPara("/api/clinicas/perfil").length).toBe(consultas);
  });

  it("sessão encerrada pelo servidor: avisa e volta para o entrar", async () => {
    abrirComo();
    await screen.findByRole("heading", { name: ESPERA.titulo });
    servidor.umaVez("/api/clinicas/perfil", () => resposta({ detail: "Sessão inválida." }, 401));
    tocar(ESPERA.verDeNovo);
    expect(await screen.findByRole("heading", { name: ENTRAR.titulo })).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith(ERROS.sessaoAcabou);
    expect(localStorage.getItem("livepet_clinic_access_token")).toBeNull();
  });

  it("sair encerra só a sessão da clínica e apaga o rascunho", async () => {
    setStoredAuth("ficha-do-tutor", { id: 1 });
    sessionStorage.setItem("livepet_clinica_cadastro_rascunho", JSON.stringify({ nome: "Rascunho" }));
    abrirComo();
    await screen.findByRole("heading", { name: ESPERA.titulo });
    tocar(ESPERA.sair);
    expect(await screen.findByRole("heading", { name: ENTRAR.titulo })).toBeInTheDocument();
    expect(localStorage.getItem("livepet_clinic_access_token")).toBeNull();
    expect(localStorage.getItem("livepet_current_clinic")).toBeNull();
    expect(sessionStorage.getItem("livepet_clinica_cadastro_rascunho")).toBeNull();
    expect(localStorage.getItem("livepet_access_token")).toBe("ficha-do-tutor");
  });
});

describe("Cadastro recusado", () => {
  const MOTIVO = "O CRMV informado não foi encontrado.";

  it("mostra o motivo e as duas saídas, sem consultar sozinha", async () => {
    abrirComo({ situacao: "recusada", motivo: MOTIVO }, "/clinica");
    expect(await screen.findByRole("heading", { level: 1, name: RECUSA.titulo })).toBeInTheDocument();
    expect(screen.getByText(MOTIVO)).toBeInTheDocument();
    expect(screen.getByText(RECUSA.texto)).toBeInTheDocument();
    expect(document.title).toBe(RECUSA.tituloDaPagina);
    expect(screen.getAllByRole("button").map((botao) => botao.textContent)).toEqual([RECUSA.botao, ESPERA.sair]);
    expect(screen.getByRole("link", { name: "Sou tutor" })).toHaveAttribute("href", "/login");
    expect(screen.queryByText("Painel aberto")).not.toBeInTheDocument();
  });

  it("corrige em dois passos, envia de novo e volta para a sala de espera", async () => {
    abrirComo({ situacao: "recusada", motivo: MOTIVO });
    await screen.findByRole("heading", { name: RECUSA.titulo });
    tocar(RECUSA.botao);

    expect(await screen.findByRole("list", { name: "Passo 1 de 2: Sua clínica" })).toBeInTheDocument();
    expect(screen.getByText(MOTIVO)).toBeInTheDocument();
    expect(screen.getByLabelText("Nome da clínica ou consultório")).toHaveValue("Clínica Patinhas");
    expect(screen.getByLabelText("CNPJ")).toHaveValue("11.222.333/0001-81");
    expect(screen.getByLabelText("Estado")).toHaveValue("SP");
    escrever("Nome da clínica ou consultório", "Clínica Patinhas Felizes");
    tocar(CADASTRO.continuar);

    expect(await screen.findByRole("list", { name: "Passo 2 de 2: Responsável técnico" })).toBeInTheDocument();
    expect(screen.getByLabelText("Estado do CRMV")).toHaveValue("SP");
    expect(screen.getByLabelText("Número do CRMV")).toHaveValue("12345");
    expect(screen.queryByLabelText("Crie uma senha")).not.toBeInTheDocument();
    escrever("Número do CRMV", "54321");
    tocar(RECUSA.enviar);

    expect(await screen.findByRole("heading", { name: ESPERA.titulo })).toBeInTheDocument();
    const [pedido] = servidor.pedidosPara("/api/clinicas/cadastro", "PUT");
    expect(pedido.corpo).toEqual({
      nome: "Clínica Patinhas Felizes", sem_cnpj: false, cnpj: "11222333000181", cidade: "Campinas", uf: "SP",
      responsavel_nome: "Ana Exemplo", crmv: "CRMV-SP 54321", telefone: "(19) 98765-4321",
    });
    expect(toast.success).toHaveBeenCalledWith(CADASTRO.enviado);
    expect(screen.queryByText(MOTIVO)).not.toBeInTheDocument();
  });

  it("voltar no primeiro passo fecha a correção sem enviar nada", async () => {
    abrirComo({ situacao: "recusada", motivo: MOTIVO });
    await screen.findByRole("heading", { name: RECUSA.titulo });
    tocar(RECUSA.botao);
    await screen.findByRole("list", { name: "Passo 1 de 2: Sua clínica" });
    tocar(CADASTRO.voltar);
    expect(await screen.findByRole("button", { name: RECUSA.botao })).toBeInTheDocument();
    expect(servidor.pedidosPara("/api/clinicas/cadastro")).toHaveLength(0);
  });

  it("falha ao enviar a correção: avisa e mantém o que foi corrigido", async () => {
    abrirComo({ situacao: "recusada", motivo: MOTIVO });
    await screen.findByRole("heading", { name: RECUSA.titulo });
    tocar(RECUSA.botao);
    await screen.findByRole("list", { name: "Passo 1 de 2: Sua clínica" });
    tocar(CADASTRO.continuar);
    await screen.findByRole("list", { name: "Passo 2 de 2: Responsável técnico" });
    escrever("Número do CRMV", "54321");

    servidor.umaVez("/api/clinicas/cadastro", () => resposta({ detail: "Service Unavailable" }, 503));
    tocar(RECUSA.enviar);
    expect(await screen.findByRole("alert")).toHaveTextContent(ERROS.servidor);
    expect(screen.getByLabelText("Número do CRMV")).toHaveValue("54321");

    servidor.umaVez("/api/clinicas/cadastro", () => resposta({
      detail: [{ loc: ["body", "telefone"], msg: "Value error, Informe o telefone com DDD.", type: "value_error" }],
    }, 422));
    tocar(RECUSA.enviar);
    const telefone = await screen.findByLabelText("Telefone / WhatsApp");
    await waitFor(() => expect(telefone).toHaveFocus());
    expect(screen.getByText("Informe o telefone com DDD.")).toBeInTheDocument();
  });

  const abrirPasso2DaCorrecao = async () => {
    abrirComo({ situacao: "recusada", motivo: MOTIVO });
    await screen.findByRole("heading", { name: RECUSA.titulo });
    tocar(RECUSA.botao);
    await screen.findByRole("list", { name: "Passo 1 de 2: Sua clínica" });
    tocar(CADASTRO.continuar);
    await screen.findByRole("list", { name: "Passo 2 de 2: Responsável técnico" });
  };

  it("o servidor diz que o cadastro já foi aprovado (409): lê a situação de novo e abre o painel", async () => {
    await abrirPasso2DaCorrecao();
    servidor.umaVez("/api/clinicas/cadastro", () => {
      servidor.mudar(EMAIL, "aprovada");
      return resposta({ detail: "Este cadastro já foi aprovado. Use o perfil para mudar os dados." }, 409);
    });
    const consultas = servidor.pedidosPara("/api/clinicas/perfil").length;
    tocar(RECUSA.enviar);
    expect(await screen.findByText("Painel aberto")).toBeInTheDocument();
    expect(servidor.pedidosPara("/api/clinicas/perfil").length).toBeGreaterThan(consultas);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalledWith(CADASTRO.enviado);
  });

  it("409 sem conseguir ler a situação: mostra o que o servidor disse e mantém a correção", async () => {
    await abrirPasso2DaCorrecao();
    escrever("Número do CRMV", "54321");
    servidor.umaVez("/api/clinicas/cadastro", () => resposta({ detail: "Este cadastro já foi aprovado. Use o perfil para mudar os dados." }, 409));
    servidor.umaVez("/api/clinicas/perfil", () => { throw new TypeError("Failed to fetch"); });
    tocar(RECUSA.enviar);
    expect(await screen.findByRole("alert")).toHaveTextContent("Este cadastro já foi aprovado.");
    expect(screen.getByLabelText("Número do CRMV")).toHaveValue("54321");
  });

  it("muitos envios em pouco tempo (429): avisa com o texto combinado e mantém a correção", async () => {
    await abrirPasso2DaCorrecao();
    escrever("Número do CRMV", "54321");
    servidor.umaVez("/api/clinicas/cadastro", () => resposta(
      { detail: "Muitas tentativas seguidas. Espere um pouco e tente de novo." }, 429, { "Retry-After": "3600" },
    ));
    tocar(RECUSA.enviar);
    expect(await screen.findByRole("alert")).toHaveTextContent("Muitas tentativas seguidas. Espere um pouco e tente de novo.");
    expect(screen.getByLabelText("Número do CRMV")).toHaveValue("54321");
    expect(screen.getByRole("button", { name: RECUSA.enviar })).toBeEnabled();
  });
});
