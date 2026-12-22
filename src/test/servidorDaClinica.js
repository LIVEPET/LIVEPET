// Servidor simulado da entrada da clínica, só para os testes.
// Guarda contas em memória e responde como o combinado: cadastro, entrar, perfil, correção
// e a recusa (403) das rotas do painel para quem ainda não foi aprovado.
import { vi } from "vitest";

export const fichaDeAcesso = (dados = {}) =>
  `header.${btoa(JSON.stringify({ role: "clinic", exp: Math.floor(Date.now() / 1000) + 3600, ...dados }))}.signature`;

export const resposta = (corpo, status = 200, cabecalhos = {}) => ({
  ok: status < 400,
  status,
  headers: new Headers(cabecalhos),
  json: async () => corpo,
});

export const SENHA = "Senha123";

export const criarServidor = ({ antigo = false } = {}) => {
  const contas = new Map();
  const pedidos = [];
  const desvios = [];
  let proximoId = 1;

  // Servidor antigo: não conhece a conferência e responde sem esse campo.
  const comoResponde = (clinica) => {
    if (!antigo) return clinica;
    const { conferencia, ...resto } = clinica;
    return resto;
  };

  const criar = (dados = {}, { situacao = "aguardando", motivo = null, avisa = false, senha = SENHA } = {}) => {
    const clinica = {
      id: proximoId,
      nome: "Clínica Teste",
      sem_cnpj: false,
      cnpj: "11222333000181",
      cidade: "Campinas",
      uf: "SP",
      responsavel_nome: "Ana Exemplo",
      crmv: "CRMV-SP 12345",
      telefone: "(19) 98765-4321",
      email: `clinica${proximoId}@clinica.exemplo`,
      ...dados,
      conferencia: { situacao, enviado_em: "2026-12-21T10:00:00Z", motivo, avisa_por_email: avisa },
    };
    proximoId += 1;
    contas.set(clinica.email, { senha, clinica });
    return clinica;
  };

  const mudar = (email, situacao, { motivo = null, avisa } = {}) => {
    const conta = contas.get(email);
    conta.clinica = {
      ...conta.clinica,
      conferencia: {
        ...conta.clinica.conferencia,
        situacao,
        motivo,
        ...(avisa === undefined ? {} : { avisa_por_email: avisa }),
      },
    };
    return conta.clinica;
  };

  const fichaDe = (clinica) => fichaDeAcesso({ sub: String(clinica.id) });

  const contaDaFicha = (cabecalhos = {}) => {
    try {
      const ficha = String(cabecalhos.Authorization || "").replace(/^Bearer /, "");
      const id = Number(JSON.parse(atob(ficha.split(".")[1])).sub);
      return [...contas.values()].find((conta) => conta.clinica.id === id) || null;
    } catch {
      return null;
    }
  };

  const fetch = vi.fn(async (url, opcoes = {}) => {
    const caminho = new URL(url, "http://servidor.teste").pathname;
    const metodo = opcoes.method || "GET";
    const corpo = opcoes.body ? JSON.parse(opcoes.body) : undefined;
    const cabecalhos = opcoes.headers || {};
    pedidos.push({ caminho, metodo, corpo, cabecalhos });

    const desvio = desvios.findIndex((item) => item.caminho === caminho);
    if (desvio >= 0) return desvios.splice(desvio, 1)[0].responder();

    if (!caminho.startsWith("/api/clinicas/")) return resposta([]);

    if (caminho === "/api/clinicas/register" && metodo === "POST") {
      if (contas.has(corpo.email)) return resposta({ detail: "E-mail já cadastrado." }, 400);
      const { senha, ...dados } = corpo;
      return resposta(comoResponde(criar(dados, { senha })), 201);
    }

    if (caminho === "/api/clinicas/login" && metodo === "POST") {
      const conta = contas.get(corpo.email);
      if (!conta || conta.senha !== corpo.senha) return resposta({ detail: "E-mail ou senha incorretos." }, 401);
      return resposta({ access_token: fichaDe(conta.clinica), token_type: "bearer", clinica: comoResponde(conta.clinica) });
    }

    const conta = contaDaFicha(cabecalhos);
    if (!conta) return resposta({ detail: "Sessão inválida." }, 401);

    if (caminho === "/api/clinicas/perfil" || caminho === "/api/clinicas/me") {
      return resposta(comoResponde(conta.clinica));
    }

    if (caminho === "/api/clinicas/cadastro" && metodo === "PUT") {
      conta.clinica = {
        ...conta.clinica,
        ...corpo,
        conferencia: { ...conta.clinica.conferencia, situacao: "aguardando", motivo: null },
      };
      return resposta(conta.clinica);
    }

    // Rotas do painel: fechadas para quem ainda não foi aprovado.
    if (!antigo && conta.clinica.conferencia.situacao !== "aprovada") {
      return resposta({ detail: "Cadastro em conferência." }, 403);
    }
    return resposta([]);
  });

  return {
    fetch,
    pedidos,
    criar,
    mudar,
    fichaDe,
    conta: (email) => contas.get(email),
    /** Na próxima chamada a esse caminho, responde com o que `responder` devolver (ou lançar). */
    umaVez: (caminho, responder) => desvios.push({ caminho, responder }),
    pedidosPara: (caminho, metodo) => pedidos.filter((p) => p.caminho === caminho && (!metodo || p.metodo === metodo)),
  };
};
