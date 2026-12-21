import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cadastrar, consultarSituacao, corrigirCadastro, entrar, LIMITE_DE_ESPERA_MS } from "./clinicEntrada";
import { setStoredClinicAuth } from "@/services/api";
import { ENTRAR, ERROS } from "@/content/clinicaEntrada";
import { criarServidor, fichaDeAcesso, resposta, SENHA } from "@/test/servidorDaClinica";

const CADASTRO = {
  nome: " Clínica Patinhas ", semCnpj: false, cnpj: "12.ABC.345/01DE-35", cidade: " Campinas ", uf: "SP",
  telefone: "(19) 98765-4321", responsavel: " Ana Exemplo ", crmvUf: "SP", crmvNumero: "12345",
  email: " Nova@Clinica.Exemplo ", senha: SENHA,
};

const guardado = () => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage });
const falhaDe = async (promessa) => promessa.then(() => { throw new Error("deveria falhar"); }, (falha) => falha);

let servidor;
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  servidor = criarServidor();
  vi.stubGlobal("fetch", servidor.fetch);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("entrar", () => {
  it("envia e-mail limpo e senha, guarda a sessão e nunca guarda a senha", async () => {
    const clinica = servidor.criar({ email: "aprovada@clinica.exemplo" }, { situacao: "aprovada" });
    const recebida = await entrar({ email: "  Aprovada@Clinica.Exemplo ", senha: SENHA });
    expect(servidor.pedidos[0]).toMatchObject({
      caminho: "/api/clinicas/login", metodo: "POST", corpo: { email: "aprovada@clinica.exemplo", senha: SENHA },
    });
    expect(recebida).toEqual(clinica);
    expect(localStorage.getItem("livepet_clinic_access_token")).toBe(servidor.fichaDe(clinica));
    expect(JSON.parse(localStorage.getItem("livepet_current_clinic")).id).toBe(clinica.id);
    expect(guardado()).not.toContain(SENHA);
  });

  it("e-mail ou senha errados: avisa sem guardar nada", async () => {
    const falha = await falhaDe(entrar({ email: "ninguem@clinica.exemplo", senha: "Errada123" }));
    expect(falha).toMatchObject({ tipo: "acesso", message: ENTRAR.erroDeAcesso });
    expect(localStorage.getItem("livepet_clinic_access_token")).toBeNull();
  });

  it("resposta sem ficha de acesso válida não vira sessão", async () => {
    servidor.umaVez("/api/clinicas/login", () => resposta({ access_token: "qualquer", clinica: { id: 1 } }));
    expect(await falhaDe(entrar({ email: "a@b.co", senha: SENHA }))).toMatchObject({ tipo: "resposta", message: ERROS.respostaInvalida });
    servidor.umaVez("/api/clinicas/login", () => resposta({ access_token: fichaDeAcesso({ exp: 1 }), clinica: { id: 1 } }));
    expect(await falhaDe(entrar({ email: "a@b.co", senha: SENHA }))).toMatchObject({ tipo: "resposta" });
    expect(localStorage.getItem("livepet_clinic_access_token")).toBeNull();
  });

  it("429: pede calma e lê o tempo de espera do servidor", async () => {
    servidor.umaVez("/api/clinicas/login", () => resposta({ detail: "Too Many Requests" }, 429, { "Retry-After": "120" }));
    expect(await falhaDe(entrar({ email: "a@b.co", senha: SENHA }))).toMatchObject({
      tipo: "limite", message: ERROS.muitasTentativas, esperar: 120,
    });
    servidor.umaVez("/api/clinicas/login", () => resposta({ detail: "Too Many Requests" }, 429));
    expect((await falhaDe(entrar({ email: "a@b.co", senha: SENHA }))).esperar).toBeNull();
  });

  it("sem internet: nem chama o servidor", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    expect(await falhaDe(entrar({ email: "a@b.co", senha: SENHA }))).toMatchObject({ tipo: "internet", message: ERROS.semInternet });
    expect(servidor.fetch).not.toHaveBeenCalled();
  });

  it("servidor fora do ar ou dormindo: mesma mensagem, sem promessa de prazo", async () => {
    servidor.umaVez("/api/clinicas/login", () => { throw new TypeError("Failed to fetch"); });
    expect(await falhaDe(entrar({ email: "a@b.co", senha: SENHA }))).toMatchObject({ tipo: "servidor", message: ERROS.servidor });
    servidor.umaVez("/api/clinicas/login", () => resposta({ detail: "Service Unavailable" }, 503));
    expect(await falhaDe(entrar({ email: "a@b.co", senha: SENHA }))).toMatchObject({ tipo: "servidor", message: ERROS.servidor });
  });

  it("desiste de esperar depois do limite e avisa", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn((url, { signal }) => new Promise((_, recusar) => {
      signal.addEventListener("abort", () => recusar(new DOMException("Aborted", "AbortError")));
    })));
    const pedido = falhaDe(entrar({ email: "a@b.co", senha: SENHA }));
    await vi.advanceTimersByTimeAsync(LIMITE_DE_ESPERA_MS - 1);
    await vi.advanceTimersByTimeAsync(1);
    expect(await pedido).toMatchObject({ tipo: "servidor" });
  });
});

describe("cadastrar", () => {
  it("envia os campos com os nomes combinados e já entra", async () => {
    const clinica = await cadastrar(CADASTRO);
    expect(servidor.pedidos[0]).toMatchObject({ caminho: "/api/clinicas/register", metodo: "POST" });
    expect(servidor.pedidos[0].corpo).toEqual({
      nome: "Clínica Patinhas", sem_cnpj: false, cnpj: "12ABC34501DE35", cidade: "Campinas", uf: "SP",
      responsavel_nome: "Ana Exemplo", crmv: "CRMV-SP 12345", telefone: "(19) 98765-4321",
      email: "nova@clinica.exemplo", senha: SENHA,
    });
    expect(servidor.pedidos[1]).toMatchObject({ caminho: "/api/clinicas/login", corpo: { email: "nova@clinica.exemplo", senha: SENHA } });
    expect(clinica.conferencia.situacao).toBe("aguardando");
    expect(localStorage.getItem("livepet_clinic_access_token")).toBeTruthy();
    expect(guardado()).not.toContain(SENHA);
  });

  it("pessoa física: manda sem_cnpj verdadeiro e CNPJ vazio", async () => {
    await cadastrar({ ...CADASTRO, semCnpj: true, cnpj: "" });
    expect(servidor.pedidos[0].corpo).toMatchObject({ sem_cnpj: true, cnpj: null });
  });

  it("422: aponta o campo recusado e mostra o texto que o servidor escreveu", async () => {
    servidor.umaVez("/api/clinicas/register", () => resposta({
      detail: [
        { loc: ["body", "crmv"], msg: "Value error, Informe o CRMV com estado e número.", type: "value_error" },
        { loc: ["body", "cnpj"], msg: "String should have at most 14 characters", type: "string_too_long" },
        { loc: ["body", "email"], msg: "value is not a valid email address", type: "value_error" },
        { loc: ["body", "outro"], msg: "Field required", type: "missing" },
      ],
    }, 422));
    const falha = await falhaDe(cadastrar(CADASTRO));
    expect(falha).toMatchObject({ tipo: "campos", message: ERROS.camposRecusados });
    expect(falha.campos).toEqual({
      crmvNumero: "Informe o CRMV com estado e número.",
      cnpj: ERROS.cnpj,
      email: ERROS.confira,
    });
    expect(servidor.pedidosPara("/api/clinicas/login")).toHaveLength(0);
  });

  it("recusa clara do servidor (e-mail já cadastrado) aparece como veio", async () => {
    servidor.criar({ email: "nova@clinica.exemplo" });
    const falha = await falhaDe(cadastrar(CADASTRO));
    expect(falha).toMatchObject({ tipo: "recusado", message: "E-mail já cadastrado.", status: 400 });
    expect(servidor.pedidosPara("/api/clinicas/login")).toHaveLength(0);
  });

  it("tentativa anterior sem resposta: se o cadastro já existe, entra com a senha digitada", async () => {
    servidor.criar({ email: "nova@clinica.exemplo" });
    const clinica = await cadastrar(CADASTRO, { podeJaExistir: true });
    expect(clinica.email).toBe("nova@clinica.exemplo");
    expect(localStorage.getItem("livepet_clinic_access_token")).toBeTruthy();
  });

  it("tentativa anterior sem resposta, mas a senha não é a do cadastro: mostra a recusa do servidor", async () => {
    servidor.criar({ email: "nova@clinica.exemplo" }, { senha: "Outra1234" });
    expect(await falhaDe(cadastrar(CADASTRO, { podeJaExistir: true }))).toMatchObject({ tipo: "recusado", message: "E-mail já cadastrado." });
    expect(localStorage.getItem("livepet_clinic_access_token")).toBeNull();
  });
});

describe("corrigir o cadastro e ver a situação", () => {
  const comSessao = (opcoes) => {
    const clinica = servidor.criar({ email: "recusada@clinica.exemplo" }, opcoes);
    setStoredClinicAuth(servidor.fichaDe(clinica), clinica);
    return clinica;
  };

  it("corrige com a sessão da clínica, sem e-mail nem senha, e volta para a conferência", async () => {
    const clinica = comSessao({ situacao: "recusada", motivo: "CRMV não confere." });
    const nova = await corrigirCadastro({ ...CADASTRO, crmvNumero: "54321" });
    const [pedido] = servidor.pedidosPara("/api/clinicas/cadastro", "PUT");
    expect(pedido.cabecalhos.Authorization).toBe(`Bearer ${servidor.fichaDe(clinica)}`);
    expect(pedido.corpo).toEqual({
      nome: "Clínica Patinhas", sem_cnpj: false, cnpj: "12ABC34501DE35", cidade: "Campinas", uf: "SP",
      responsavel_nome: "Ana Exemplo", crmv: "CRMV-SP 54321", telefone: "(19) 98765-4321",
    });
    expect(nova.conferencia).toMatchObject({ situacao: "aguardando", motivo: null });
  });

  it("sem sessão guardada não chama o servidor", async () => {
    expect(await falhaDe(corrigirCadastro(CADASTRO))).toMatchObject({ tipo: "sessao" });
    expect(await falhaDe(consultarSituacao())).toMatchObject({ tipo: "sessao" });
    expect(servidor.fetch).not.toHaveBeenCalled();
  });

  it("lê a situação pelo perfil da clínica", async () => {
    const clinica = comSessao({ situacao: "aguardando", avisa: true });
    const lida = await consultarSituacao();
    const [pedido] = servidor.pedidosPara("/api/clinicas/perfil");
    expect(pedido.metodo).toBe("GET");
    expect(pedido.cabecalhos.Authorization).toBe(`Bearer ${servidor.fichaDe(clinica)}`);
    expect(lida.conferencia).toMatchObject({ situacao: "aguardando", avisa_por_email: true });
  });

  it.each([401, 403])("sessão recusada pelo servidor (%s) pede para entrar de novo", async (status) => {
    comSessao();
    servidor.umaVez("/api/clinicas/perfil", () => resposta({ detail: "Sessão inválida." }, status));
    expect(await falhaDe(consultarSituacao())).toMatchObject({ tipo: "sessao" });
    servidor.umaVez("/api/clinicas/cadastro", () => resposta({ detail: "Sessão inválida." }, 401));
    expect(await falhaDe(corrigirCadastro(CADASTRO))).toMatchObject({ tipo: "sessao" });
  });

  it("falha passageira ao ver a situação não derruba a sessão", async () => {
    comSessao();
    servidor.umaVez("/api/clinicas/perfil", () => resposta({ detail: "erro" }, 500));
    expect(await falhaDe(consultarSituacao())).toMatchObject({ tipo: "servidor" });
    servidor.umaVez("/api/clinicas/perfil", () => resposta({ detail: "calma" }, 429, { "retry-after": "30" }));
    expect(await falhaDe(consultarSituacao())).toMatchObject({ tipo: "limite", esperar: 30 });
    expect(localStorage.getItem("livepet_clinic_access_token")).toBeTruthy();
  });
});
