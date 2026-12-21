import { describe, expect, it } from "vitest";
import {
  CADASTRO_VAZIO, cadastroDaClinica, clinicaAprovada, cnpjValido, corpoDoCadastro, errosDoPasso,
  formatarCnpj, limparCnpj, montarCrmv, regrasDaSenha, senhaValida, separarCrmv, situacaoDaClinica,
} from "./clinicaCadastro";

const completo = {
  ...CADASTRO_VAZIO,
  nome: " Clínica Exemplo ", semCnpj: false, cnpj: "12.ABC.345/01DE-35", cidade: " Curitiba ", uf: "PR",
  telefone: "(41) 99999-0000", responsavel: " Pessoa Exemplo ", crmvUf: "PR", crmvNumero: "12345",
  email: " Clinica@Exemplo.com ", senha: "Senha123",
};

describe("CNPJ com letras e números", () => {
  it("aceita o exemplo oficial com letras", () => {
    expect(cnpjValido("12.ABC.345/01DE-35")).toBe(true);
    expect(cnpjValido("12abc34501de35")).toBe(true);
  });
  it("aceita um CNPJ só de números", () => {
    expect(cnpjValido("11.222.333/0001-81")).toBe(true);
  });
  it("recusa dígito verificador errado, tamanho errado e posições repetidas", () => {
    expect(cnpjValido("12.ABC.345/01DE-36")).toBe(false);
    expect(cnpjValido("11.222.333/0001-80")).toBe(false);
    expect(cnpjValido("12.ABC.345/01DE")).toBe(false);
    expect(cnpjValido("12.ABC.345/01DE-3A")).toBe(false);
    expect(cnpjValido("00.000.000/0000-00")).toBe(false);
    expect(cnpjValido("")).toBe(false);
  });
  it("põe a máscara e passa letras para maiúsculas, sem passar de 14 posições", () => {
    expect(formatarCnpj("12abc34501de35")).toBe("12.ABC.345/01DE-35");
    expect(formatarCnpj("12abc")).toBe("12.ABC");
    expect(limparCnpj("12.ABC.345/01DE-35999")).toBe("12ABC34501DE35");
  });
});

describe("CRMV separado em estado e número", () => {
  it("monta o formato combinado com o servidor", () => {
    expect(montarCrmv("SP", " 12345 ")).toBe("CRMV-SP 12345");
  });
  it("separa o que o servidor devolve", () => {
    expect(separarCrmv("CRMV-SP 12345")).toEqual({ uf: "SP", numero: "12345" });
    expect(separarCrmv("crmv/rj-678")).toEqual({ uf: "RJ", numero: "678" });
    expect(separarCrmv("12345")).toEqual({ uf: "", numero: "" });
    expect(separarCrmv("CRMV-XX 1")).toEqual({ uf: "", numero: "" });
  });
  it("aceita de 1 a 8 dígitos no número, como o servidor", () => {
    const passo2 = (crmvNumero) => errosDoPasso(2, { ...completo, crmvNumero });
    expect(passo2("1")).toEqual({});
    expect(passo2("12345678")).toEqual({});
    expect(passo2("123456789")).toEqual({ crmvNumero: "crmvNumero" });
    expect(passo2("12A45")).toEqual({ crmvNumero: "crmvNumero" });
    expect(passo2("")).toEqual({ crmvNumero: "crmvNumero" });
  });
});

describe("situação da conferência", () => {
  it("resposta sem conferência vale como aprovada (servidor antigo)", () => {
    expect(situacaoDaClinica({ id: 1 })).toBe("aprovada");
    expect(clinicaAprovada({ id: 1, conferencia: null })).toBe(true);
    expect(clinicaAprovada(undefined)).toBe(true);
  });
  it("lê as três situações", () => {
    expect(situacaoDaClinica({ conferencia: { situacao: "aguardando" } })).toBe("aguardando");
    expect(situacaoDaClinica({ conferencia: { situacao: "recusada" } })).toBe("recusada");
    expect(situacaoDaClinica({ conferencia: { situacao: "aprovada" } })).toBe("aprovada");
  });
  it("situação desconhecida não abre o painel", () => {
    expect(clinicaAprovada({ conferencia: { situacao: "outra" } })).toBe(false);
    expect(clinicaAprovada({ conferencia: {} })).toBe(false);
  });
});

describe("regras dos passos", () => {
  it("passo 1: nome, CNPJ, cidade, estado e telefone", () => {
    expect(errosDoPasso(1, CADASTRO_VAZIO)).toEqual({
      nome: "faltaCampo", cnpj: "faltaCnpj", cidade: "faltaCampo", uf: "faltaCampo", telefone: "faltaCampo",
    });
    expect(errosDoPasso(1, { ...completo, cnpj: "12.ABC.345/01DE-36" })).toEqual({ cnpj: "cnpj" });
    expect(errosDoPasso(1, { ...completo, telefone: "123" })).toEqual({ telefone: "confira" });
    expect(errosDoPasso(1, completo)).toEqual({});
  });
  it("passo 1: pessoa física não precisa de CNPJ", () => {
    expect(errosDoPasso(1, { ...completo, semCnpj: true, cnpj: "" })).toEqual({});
  });
  it("passo 2: responsável e CRMV com estado e só números", () => {
    expect(errosDoPasso(2, CADASTRO_VAZIO)).toEqual({ responsavel: "faltaCampo", crmvUf: "crmvUf", crmvNumero: "crmvNumero" });
    expect(errosDoPasso(2, { ...completo, crmvNumero: "12A" })).toEqual({ crmvNumero: "crmvNumero" });
    expect(errosDoPasso(2, completo)).toEqual({});
  });
  it("regras da senha: as mesmas do servidor, uma a uma", () => {
    // Servidor: 6 a 100 caracteres, uma letra de A a Z e um número.
    expect(regrasDaSenha("")).toEqual({ tamanho: false, letra: false, numero: false });
    expect(regrasDaSenha("abc")).toEqual({ tamanho: false, letra: true, numero: false });
    expect(regrasDaSenha("123456")).toEqual({ tamanho: true, letra: false, numero: true });
    expect(regrasDaSenha("abcdef")).toEqual({ tamanho: true, letra: true, numero: false });
    expect(regrasDaSenha("abc12")).toEqual({ tamanho: false, letra: true, numero: true });
    expect(regrasDaSenha("abc123")).toEqual({ tamanho: true, letra: true, numero: true });
    // Letra com acento não conta como letra para o servidor.
    expect(regrasDaSenha("ééééé1")).toEqual({ tamanho: true, letra: false, numero: true });
    // Um desenho (emoji) conta como um caractere só, como no servidor.
    expect(regrasDaSenha("a1😀😀😀")).toEqual({ tamanho: false, letra: true, numero: true });
    expect(regrasDaSenha("a1 !@#")).toEqual({ tamanho: true, letra: true, numero: true });
    expect(senhaValida("abc123")).toBe(true);
    expect(senhaValida("ééééé1")).toBe(false);
    expect(senhaValida("abcdef")).toBe(false);
  });
  it("senha: a tela aceita e recusa as mesmas senhas que o servidor", () => {
    // Resposta do validador do servidor para cada exemplo (conferida em 21/12/2026).
    const noServidor = [
      ["", false], ["abc", false], ["123456", false], ["abcdef", false], ["abc12", false], ["abcd1", false],
      ["abc123", true], ["a12345", true], ["12345a", true], ["ABCDE1", true], ["Senha123", true], ["a1 !@#", true],
      ["ééééé1", false], ["çã1234", false], ["ａｂｃ１２３", false], ["     1", false],
      ["a1😀😀😀", false], ["a1😀😀😀😀", true], ["abcde٣", true], ["aaaaa①", false],
      [`a1${"b".repeat(98)}`, true], [`a1${"b".repeat(99)}`, false],
    ];
    for (const [senha, aceita] of noServidor) expect([senha, senhaValida(senha)]).toEqual([senha, aceita]);
  });
  it("passo 3: e-mail e senha com letras e números", () => {
    expect(errosDoPasso(3, CADASTRO_VAZIO)).toEqual({ email: "faltaCampo", senha: "senha" });
    expect(errosDoPasso(3, { ...completo, email: "sem-arroba", senha: "abcdef" })).toEqual({ email: "confira", senha: "senha" });
    expect(errosDoPasso(3, completo)).toEqual({});
  });
});

describe("o que vai para o servidor", () => {
  it("usa os nomes combinados e o CRMV montado", () => {
    expect(corpoDoCadastro(completo)).toEqual({
      nome: "Clínica Exemplo", sem_cnpj: false, cnpj: "12ABC34501DE35", cidade: "Curitiba", uf: "PR",
      responsavel_nome: "Pessoa Exemplo", crmv: "CRMV-PR 12345", telefone: "(41) 99999-0000",
      email: "clinica@exemplo.com", senha: "Senha123",
    });
  });
  it("pessoa física vai sem CNPJ; a correção vai sem e-mail e senha", () => {
    const corpo = corpoDoCadastro({ ...completo, semCnpj: true }, { comAcesso: false });
    expect(corpo.sem_cnpj).toBe(true);
    expect(corpo.cnpj).toBeNull();
    expect(corpo).not.toHaveProperty("email");
    expect(corpo).not.toHaveProperty("senha");
  });
  it("preenche a correção com o que o servidor já tem, sem senha", () => {
    const dados = cadastroDaClinica({
      nome: "Clínica Exemplo", cnpj: "12ABC34501DE35", sem_cnpj: false, cidade: "Curitiba", uf: "PR",
      responsavel_nome: "Pessoa Exemplo", crmv: "CRMV-PR 12345", telefone: "(41) 99999-0000", email: "c@exemplo.com",
    });
    expect(dados).toMatchObject({
      nome: "Clínica Exemplo", semCnpj: false, cnpj: "12.ABC.345/01DE-35", cidade: "Curitiba", uf: "PR",
      responsavel: "Pessoa Exemplo", crmvUf: "PR", crmvNumero: "12345", senha: "",
    });
    expect(cadastroDaClinica({ nome: "Consultório", sem_cnpj: true }).semCnpj).toBe(true);
  });
});
