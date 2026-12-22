/**
 * LIVEPET - Cliente de Integração com a API Back-end (FastAPI / Neon)
 * Gerencia autenticação JWT, persistência de sessão e chamadas REST.
 */

export const API_BASE_URL =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? "http://localhost:8000" : "https://livepet.onrender.com");

import { handleBackendDeployId } from "./versionChecker";
import { clinicTokenExpiry } from "@/lib/clinicSession";

const TOKEN_KEY = "livepet_access_token";
const USER_KEY = "livepet_current_user";
const AUTH_EVENT = "livepet-auth-change";

const CLINIC_TOKEN_KEY = "livepet_clinic_access_token";
const CLINIC_KEY = "livepet_current_clinic";
const CLINIC_AUTH_EVENT = "livepet-clinic-auth-change";

// Acesso ao localStorage que nunca lança erro. Em aba anônima, com cookies
// bloqueados ou cota cheia, o navegador pode recusar o acesso; nesse caso a
// sessão segue funcionando, apenas sem persistir entre recarregamentos.
const storage = {
  get: (key) => {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key, value) => {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      /* armazenamento indisponível */
    }
  },
  remove: (key) => {
    try {
      window.localStorage.removeItem(key);
    } catch {
      /* armazenamento indisponível */
    }
  },
  keys: () => {
    try {
      return Object.keys(window.localStorage);
    } catch {
      return [];
    }
  },
};

// Cache em memória para /me com stale time de 5 minutos para evitar requisições redundantes a cada rota
let meCache = null;
let meCacheTimestamp = 0;
const ME_CACHE_TTL_MS = 5 * 60 * 1000;

export const getAuthToken = () => {
  if (typeof window === "undefined") return null;
  return storage.get(TOKEN_KEY);
};

// Lê do token do tutor a hora em que a pessoa entrou ("iat", em segundos). Sem token ou sem hora: null.
const horaDaEntrada = () => {
  try {
    const meio = String(getAuthToken() || "").split(".")[1];
    if (!meio) return null;
    const base64 = meio.replace(/-/g, "+").replace(/_/g, "/");
    const { iat } = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "=")));
    return typeof iat === "number" && Number.isFinite(iat) ? iat : null;
  } catch {
    return null;
  }
};

export const getStoredUser = () => {
  if (typeof window === "undefined") return null;
  try {
    const raw = storage.get(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const setStoredAuth = (token, user) => {
  if (typeof window === "undefined") return;
  if (token) {
    storage.set(TOKEN_KEY, token);
  } else {
    storage.remove(TOKEN_KEY);
  }

  if (user) {
    storage.set(USER_KEY, JSON.stringify(user));
  } else {
    storage.remove(USER_KEY);
  }

  window.dispatchEvent(
    new CustomEvent(AUTH_EVENT, { detail: { token, user } })
  );
};

export const clearStoredAuth = () => {
  if (typeof window === "undefined") return;
  meCache = null;
  meCacheTimestamp = 0;
  storage.remove(TOKEN_KEY);
  storage.remove(USER_KEY);
  window.dispatchEvent(
    new CustomEvent(AUTH_EVENT, { detail: { token: null, user: null } })
  );
};

export const getClinicAuthToken = () => {
  if (typeof window === "undefined") return null;
  return storage.get(CLINIC_TOKEN_KEY);
};

export const getStoredClinic = () => {
  if (typeof window === "undefined") return null;
  try {
    const raw = storage.get(CLINIC_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const setStoredClinicAuth = (token, clinic) => {
  if (typeof window === "undefined") return;
  if (token) {
    storage.set(CLINIC_TOKEN_KEY, token);
  } else {
    storage.remove(CLINIC_TOKEN_KEY);
  }

  if (clinic) {
    storage.set(CLINIC_KEY, JSON.stringify(clinic));
  } else {
    storage.remove(CLINIC_KEY);
  }

  window.dispatchEvent(
    new CustomEvent(CLINIC_AUTH_EVENT, { detail: { token, clinic } })
  );
};

export const clearStoredClinicAuth = () => {
  if (typeof window === "undefined") return;
  storage.remove(CLINIC_TOKEN_KEY);
  storage.remove(CLINIC_KEY);
  storage.remove("livepet_clinic_data");
  try {
    storage.keys().forEach((key) => {
      if (key.startsWith("livepet_clinic_data")) {
        storage.remove(key);
      }
    });
  } catch {}
  window.dispatchEvent(
    new CustomEvent(CLINIC_AUTH_EVENT, { detail: { token: null, clinic: null } })
  );
};

/**
 * Função utilitária para chamadas HTTP tipadas à API
 */
async function apiFetch(endpoint, options = {}) {
  const url = `${API_BASE_URL.replace(/\/$/, "")}${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`;

  const headers = {
    Accept: "application/json",
    ...(options.headers || {}),
  };

  const isClinicEndpoint = endpoint.includes("/clinicas");
  const clinicToken = getClinicAuthToken();
  const tutorToken = getAuthToken();
  // Isola estritamente o token de clínica do token de tutor para evitar contaminação cruzada de contas
  const token = isClinicEndpoint ? clinicToken : tutorToken;

  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  if (options.body && typeof options.body === "object" && !(options.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(options.body);
  }

  let response;
  try {
    response = await fetch(url, { ...options, headers });
  } catch (networkError) {
    if (import.meta.env.DEV && url.startsWith("http://localhost:8000")) {
      const fallbackUrl = `https://livepet.onrender.com${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`;
      response = await fetch(fallbackUrl, { ...options, headers });
    } else {
      throw networkError;
    }
  }

  // Verifica se o cabeçalho X-Deploy-Id do Render indica nova versão do backend
  try {
    const deployId = response.headers?.get("x-deploy-id");
    if (deployId) {
      handleBackendDeployId(deployId);
    }
  } catch (e) {
    // Ignora
  }

  if (!response.ok) {
    let errorDetail = "Ocorreu um erro na requisição.";
    let errorCode;
    try {
      const errJson = await response.json();
      if (typeof errJson.codigo === "string") errorCode = errJson.codigo;
      if (errJson.detail) {
        if (typeof errJson.detail === "string") {
          errorDetail = errJson.detail;
        } else if (Array.isArray(errJson.detail)) {
          errorDetail = errJson.detail.map((d) => d.msg || d.message).join(", ");
        }
      } else if (errJson.message) {
        errorDetail = errJson.message;
      }
    } catch {
      // Ignora erro de parsing JSON
    }

    // Senha errada no login não é sessão expirada: não derruba quem já está logado (#176).
    // O mesmo vale para a entrada com Google recusada.
    const isLoginEndpoint = endpoint.endsWith("/auth/login") || endpoint.endsWith("/auth/google");
    if (response.status === 401 && !isLoginEndpoint) {
      if (isClinicEndpoint) {
        if (getClinicAuthToken() === clinicToken) clearStoredClinicAuth();
      } else if (getAuthToken() === tutorToken) clearStoredAuth();
    }

    throw Object.assign(new Error(errorDetail), {
      status: response.status,
      ...(errorCode && { codigo: errorCode }),
    });
  }

  // 204 No Content
  if (response.status === 204) {
    return null;
  }

  return response.json();
}

/**
 * Serviço de Autenticação integrado ao FastAPI / PostgreSQL Neon
 */
export const authService = {
  /**
   * Cadastra um novo tutor no banco Neon
   * O aceite dos Termos só vai quando há versão final (ver content/legal).
   * @param {{ nome: string, email: string, senha: string, telefone?: string,
   *   aceita_termos?: boolean, versao_termos?: string }} data
   */
  async register({ nome, email, senha, telefone = null, aceita_termos, versao_termos }) {
    const user = await apiFetch("/api/v1/auth/register", {
      method: "POST",
      body: {
        nome: nome.trim(),
        email: email.trim().toLowerCase(),
        senha,
        telefone: telefone ? telefone.trim() : null,
        ...(versao_termos && { aceita_termos, versao_termos }),
      },
    });

    // Realiza login automático após o cadastro para experiência fluida
    try {
      const loginRes = await this.login({ email, senha });
      return loginRes;
    } catch {
      return { user };
    }
  },

  /**
   * Autentica o tutor com e-mail e senha cadastrados no Neon
   * @param {{ email: string, senha: string }} credentials
   */
  async login({ email, senha }) {
    const data = await apiFetch("/api/v1/auth/login", {
      method: "POST",
      body: {
        email: email.trim().toLowerCase(),
        senha,
      },
    });

    setStoredAuth(data.access_token, data.user);
    return data;
  },

  /**
   * Entra ou cria a conta com o Google. `credential` é o que o botão oficial do Google entrega.
   * O aceite só é enviado quando a pessoa marcou a caixa dos Termos e da Política.
   * Conta nova sem aceite: o servidor recusa e o erro sai com `precisaAceite`, para a tela pedir o aceite.
   * @param {{ credential: string, aceita_termos?: boolean, versao_termos?: string }} data
   */
  async google({ credential, aceita_termos, versao_termos }) {
    let data;
    try {
      data = await apiFetch("/api/v1/auth/google", {
        method: "POST",
        body: {
          credential,
          ...(aceita_termos === true && {
            aceita_termos: true,
            ...(versao_termos && { versao_termos }),
          }),
        },
      });
    } catch (err) {
      if (
        err?.status === 422 &&
        (err.codigo === "aceite_termos_obrigatorio" || /termos|política de privacidade/i.test(err.message))
      ) {
        err.precisaAceite = true;
      }
      throw err;
    }
    if (!data?.access_token) {
      throw new Error("Não foi possível entrar com o Google. Tente de novo.");
    }

    setStoredAuth(data.access_token, data.user);
    return data;
  },

  /**
   * Exclui a conta do tutor logado. Só é chamado no último passo da tela, depois da palavra EXCLUIR.
   * Com a conta excluída, sai da sessão e apaga o que este navegador guardava dela.
   */
  async deleteAccount() {
    const user = getStoredUser();
    // POST, e não DELETE: um DELETE pode perder o corpo no caminho, e a confirmação vai no corpo.
    await apiFetch("/api/v1/auth/me/excluir", {
      method: "POST",
      body: { confirmacao: "EXCLUIR" },
    });

    // Listas guardadas por usuário (tarefas, favoritos): chaves "<base>__u<id>".
    if (user?.id != null) {
      const sufixo = `__u${user.id}`;
      storage.keys().forEach((key) => {
        if (key.endsWith(sufixo)) storage.remove(key);
      });
    }
    clearStoredAuth();
  },

  /**
   * Confere se a senha informada é a senha atual do tutor (#176).
   * Usa o login só para validar: não grava token nem mexe na sessão.
   * @param {{ email: string, senha: string }} credentials
   * @returns {Promise<boolean>} true se a senha confere, false se estiver errada
   */
  async verifyPassword({ email, senha }) {
    try {
      await apiFetch("/api/v1/auth/login", {
        method: "POST",
        body: { email: email.trim().toLowerCase(), senha },
      });
      return true;
    } catch (err) {
      if (err?.status === 401) return false;
      throw err;
    }
  },

  /**
   * Encerra a sessão local
   */
  logout() {
    clearStoredAuth();
  },

  /**
   * Retorna os dados do usuário atualmente autenticado
   */
  getCurrentUser() {
    return getStoredUser();
  },

  /**
   * Verifica se há um token de autenticação ativo
   */
  isAuthenticated() {
    return Boolean(getAuthToken());
  },

  /**
   * Diz se a pessoa entrou há pouco tempo. O servidor só exclui a conta de quem entrou há até
   * 10 minutos; a tela confere antes para ninguém passar pelos 3 passos à toa. Quem decide é o servidor.
   * Token sem a hora da entrada conta como antigo.
   */
  loginRecente(limiteSegundos = 600) {
    const entrouEm = horaDaEntrada();
    return entrouEm !== null && Date.now() / 1000 - entrouEm <= limiteSegundos;
  },

  /**
   * Consulta os dados atualizados do tutor autenticado no back-end com staleTime de 5 minutos
   * @param {boolean} forceRefresh Se true, ignora o cache e bate na rede
   */
  async getMe(forceRefresh = false) {
    const now = Date.now();
    const stored = getStoredUser();

    // Retorna do cache em memória se ainda estiver dentro do TTL de 5 minutos
    if (!forceRefresh && meCache && now - meCacheTimestamp < ME_CACHE_TTL_MS) {
      return meCache;
    }

    // Se já tiver usuário persistido no localStorage e primeira chamada da sessão, usa e revalida
    if (!forceRefresh && stored && meCacheTimestamp === 0) {
      meCache = stored;
      meCacheTimestamp = now;
      return stored;
    }

    const user = await apiFetch("/api/v1/auth/me");
    const currentToken = getAuthToken();
    meCache = user;
    meCacheTimestamp = now;
    setStoredAuth(currentToken, user);
    return user;
  },

  /**
   * Atualiza dados cadastrais do perfil do tutor
   */
  async updateMe(userData) {
    const updatedUser = await apiFetch("/api/v1/auth/me", {
      method: "PUT",
      body: userData,
    });
    const currentToken = getAuthToken();
    meCache = updatedUser;
    meCacheTimestamp = Date.now();
    setStoredAuth(currentToken, updatedUser);
    return updatedUser;
  },

  /**
   * Inscreve um listener para mudanças de estado de autenticação
   */
  onAuthStateChange(callback) {
    const handleAuth = (e) => {
      callback(e.detail?.user ?? null);
    };

    const handleStorage = (e) => {
      if (e.key === USER_KEY || e.key === TOKEN_KEY) {
        callback(getStoredUser());
      }
    };

    window.addEventListener(AUTH_EVENT, handleAuth);
    window.addEventListener("storage", handleStorage);

    return () => {
      window.removeEventListener(AUTH_EVENT, handleAuth);
      window.removeEventListener("storage", handleStorage);
    };
  },
};

/**
 * Álbum de fotos do tutor. As fotos não entram no /me nem ficam guardadas no navegador.
 */
export const photosService = {
  async list() {
    return apiFetch("/api/v1/auth/me/fotos");
  },

  async add(foto) {
    return apiFetch("/api/v1/auth/me/fotos", { method: "POST", body: { foto } });
  },

  async remove(id) {
    return apiFetch(`/api/v1/auth/me/fotos/${id}`, { method: "DELETE" });
  },
};

/**
 * Serviço de Pets integrado ao FastAPI / PostgreSQL Neon
 */
export const petsService = {
  /**
   * Lista todos os pets do tutor logado
   */
  async list(params = {}) {
    const query = new URLSearchParams();
    if (params.limit) query.append("limit", params.limit);
    if (params.offset) query.append("offset", params.offset);
    const qs = query.toString();
    return apiFetch(`/api/v1/pets${qs ? `?${qs}` : ""}`);
  },

  /**
   * Lista pets da comunidade disponíveis para descoberta/match (excluindo os pets do tutor logado)
   */
  async listExplore(params = {}) {
    const query = new URLSearchParams();
    if (params.limit) query.append("limit", params.limit);
    if (params.offset) query.append("offset", params.offset);
    const qs = query.toString();
    return apiFetch(`/api/v1/pets/explore${qs ? `?${qs}` : ""}`);
  },

  /**
   * Detalhes de um pet específico
   */
  async get(id) {
    return apiFetch(`/api/v1/pets/${id}`);
  },

  /**
   * Cadastra um novo animal vinculado ao tutor logado no Neon
   * @param {Object} petData
   */
  async create(petData) {
    return apiFetch("/api/v1/pets", {
      method: "POST",
      body: petData,
    });
  },

  /**
   * Atualiza dados de um animal
   */
  async update(id, petData) {
    return apiFetch(`/api/v1/pets/${id}`, {
      method: "PUT",
      body: petData,
    });
  },

  /**
   * Lista espécies de pets disponíveis sincronizadas do banco de dados
   */
  async getSpecies() {
    try {
      return await apiFetch("/api/v1/pets/especies");
    } catch {
      return ["Cão", "Gato", "Ave", "Roedor", "Réptil", "Outro"];
    }
  },

  /**
   * Remove um pet do banco
   */
  async delete(id) {
    return apiFetch(`/api/v1/pets/${id}`, {
      method: "DELETE",
    });
  },

  /**
   * Lista vacinas de um pet
   */
  async getVaccines(petId) {
    return apiFetch(`/api/v1/pets/${petId}/vaccines`);
  },

  /**
   * Lista prontuário médico de um pet
   */
  async getMedicalRecords(petId) {
    return apiFetch(`/api/v1/pets/${petId}/medical-records`);
  },

  /**
   * Consulta pública de emergência via token do QR Code (sem necessidade de login)
   */
  async getPublicEmergency(token) {
    return apiFetch(`/api/v1/public/pet/${token}`);
  },

  /**
   * Lista contatos da rede de cuidados / emergência de um pet
   */
  async getCareContacts(petId) {
    return apiFetch(`/api/v1/pets/${petId}/care-contacts`);
  },

  /**
   * Cadastra contato de emergência ou cuidador para um pet
   */
  async addCareContact(petId, contactData) {
    return apiFetch(`/api/v1/pets/${petId}/care-contacts`, {
      method: "POST",
      body: contactData,
    });
  },

  /**
   * Remove contato de cuidados ou emergência de um pet
   */
  async deleteCareContact(petId, contactId) {
    return apiFetch(`/api/v1/pets/${petId}/care-contacts/${contactId}`, {
      method: "DELETE",
    });
  },

  /**
   * Lista os pedidos de vínculo das clínicas para os pets do tutor, em qualquer situação
   * (pendente, aprovado, recusado, desfeito ou cancelado)
   */
  async listClinicLinkRequests() {
    return apiFetch("/api/v1/pets/solicitacoes-clinica");
  },

  /**
   * Aprova ou recusa uma solicitação de vínculo de clínica
   */
  async respondClinicLinkRequest(requestId, action) {
    return apiFetch(`/api/v1/pets/solicitacoes-clinica/${requestId}/responder`, {
      method: "POST",
      body: { acao: action },
    });
  },

  /**
   * O tutor desfaz um vínculo aprovado: a clínica deixa de ver os dados do pet
   */
  async undoClinicLink(requestId) {
    return apiFetch(`/api/v1/pets/solicitacoes-clinica/${requestId}/desfazer`, {
      method: "POST",
    });
  },
};

export const lineageService = {
  /**
   * Busca pet por token público oficial
   */
  async searchByToken(token) {
    return apiFetch(`/api/v1/lineages/search-by-token/${encodeURIComponent(token)}`);
  },

  /**
   * Cria uma solicitação de autorização de paternidade/maternidade
   */
  async createRequest(data) {
    return apiFetch("/api/v1/lineages/requests", {
      method: "POST",
      body: data,
    });
  },

  /**
   * Lista solicitações recebidas pelo tutor atual
   */
  async getReceivedRequests() {
    return apiFetch("/api/v1/lineages/requests/received");
  },

  /**
   * Lista solicitações enviadas pelo tutor atual
   */
  async getSentRequests() {
    return apiFetch("/api/v1/lineages/requests/sent");
  },

  /**
   * Aprova solicitação de paternidade/maternidade
   */
  async approveRequest(requestId) {
    return apiFetch(`/api/v1/lineages/requests/${requestId}/approve`, {
      method: "POST",
    });
  },

  /**
   * Recusa solicitação de paternidade/maternidade
   */
  async rejectRequest(requestId) {
    return apiFetch(`/api/v1/lineages/requests/${requestId}/reject`, {
      method: "POST",
    });
  },

  /**
   * Consulta dados de linhagem e pedigree de um pet
   */
  async getLineage(petId) {
    return apiFetch(`/api/v1/lineages/pets/${petId}`);
  },

  /**
   * Salva ou atualiza os dados manuais de pedigree de um pet
   */
  async updateLineage(petId, lineageData) {
    return apiFetch(`/api/v1/lineages/pets/${petId}`, {
      method: "PUT",
      body: lineageData,
    });
  },
};

/**
 * Serviço de Marketplace de Filhotes e Ninhadas integrado ao FastAPI / PostgreSQL Neon
 */
export const marketplaceService = {
  /**
   * Lista anúncios reais do catálogo público no banco de dados
   */
  async list(filters = {}) {
    const params = new URLSearchParams();
    if (filters.q) params.set("q", filters.q);
    if (filters.especie && filters.especie !== "Todas") params.set("especie", filters.especie);
    if (filters.tipo && filters.tipo !== "todos") params.set("tipo", filters.tipo);
    if (filters.pedigree) params.set("pedigree", "true");

    const queryStr = params.toString() ? `?${params.toString()}` : "";
    return apiFetch(`/api/v1/marketplace/listings${queryStr}`);
  },

  /**
   * Lista anúncios criados pelo usuário autenticado
   */
  async myListings() {
    return apiFetch("/api/v1/marketplace/my-listings");
  },

  /**
   * Cria um novo anúncio de filhote ou ninhada no banco de dados
   */
  async create(listingData) {
    return apiFetch("/api/v1/marketplace/listings", {
      method: "POST",
      body: listingData,
    });
  },

  /**
   * Exclui um anúncio do banco de dados
   */
  async delete(listingId) {
    return apiFetch(`/api/v1/marketplace/listings/${listingId}`, {
      method: "DELETE",
    });
  },

  /**
   * Responde à confirmação pré-definida de 30 dias: 'renovar' ou 'encerrar'
   */
  async confirm(listingId, acao) {
    return apiFetch(`/api/v1/marketplace/listings/${listingId}/confirm`, {
      method: "POST",
      body: { acao },
    });
  },
};

export const clinicService = {
  /**
   * Autentica a clínica veterinária parceira com e-mail e senha
   */
  async login({ email, senha }) {
    const data = await apiFetch("/api/clinicas/login", {
      method: "POST",
      body: {
        email: email.trim().toLowerCase(),
        senha,
      },
    });

    if (!data.clinica?.id || clinicTokenExpiry(data.access_token) <= Date.now()) {
      throw new Error("Resposta de autenticação da clínica inválida.");
    }
    setStoredClinicAuth(data.access_token, data.clinica);
    return data;
  },

  /**
   * Cadastra uma nova clínica veterinária parceira
   */
  async register(clinicData) {
    const data = await apiFetch("/api/clinicas/register", {
      method: "POST",
      body: {
        ...clinicData,
        email: clinicData.email ? clinicData.email.trim().toLowerCase() : "",
      },
    });
    return data;
  },

  /**
   * Encerra a sessão da clínica
   */
  logout() {
    clearStoredClinicAuth();
  },

  /**
   * Retorna os dados da clínica autenticada salvos localmente
   */
  getCurrentClinic() {
    return getStoredClinic();
  },

  /**
   * Verifica se há um token de clínica ativo
   */
  isAuthenticated() {
    return clinicTokenExpiry(getClinicAuthToken()) > Date.now();
  },

  /**
   * Consulta os dados cadastrais atualizados da clínica autenticada no backend
   */
  async getProfile() {
    const token = getClinicAuthToken();
    const clinic = await apiFetch("/api/clinicas/perfil");
    if (clinic && typeof window !== "undefined" && token === getClinicAuthToken()) {
      try {
        storage.set(CLINIC_KEY, JSON.stringify(clinic));
      } catch {}
    }
    return clinic;
  },

  /**
   * Atualiza dados cadastrais e perfil da clínica
   */
  async updateProfile(fields) {
    const clinic = await apiFetch("/api/clinicas/perfil", {
      method: "PUT",
      body: fields,
    });
    if (clinic && typeof window !== "undefined") {
      try {
        storage.set(CLINIC_KEY, JSON.stringify(clinic));
      } catch {}
    }
    return clinic;
  },

  /**
   * Obtém as espécies sincronizadas com o banco de dados
   */
  async getSpecies() {
    try {
      return await apiFetch("/api/clinicas/especies");
    } catch {
      return ["Cão", "Gato", "Ave", "Roedor", "Réptil", "Outro"];
    }
  },

  /**
   * Lista atendimentos da clínica com filtros opcionais
   */
  async listAppointments(params = {}) {
    const query = new URLSearchParams();
    if (params.data) query.set("data", params.data);
    if (params.status && params.status !== "Todos") query.set("status", params.status);
    const qs = query.toString() ? `?${query.toString()}` : "";
    return apiFetch(`/api/clinicas/atendimentos${qs}`);
  },

  /**
   * Cria um novo agendamento / atendimento clínico no banco de dados
   */
  async createAppointment(data) {
    return apiFetch("/api/clinicas/atendimentos", {
      method: "POST",
      body: data,
    });
  },

  /**
   * Atualiza o status do atendimento
   */
  /**
   * Edita os dados de um atendimento (data, horário, tutor, serviço etc.). #62
   */
  async updateAppointment(id, data) {
    return apiFetch(`/api/clinicas/atendimentos/${id}`, {
      method: "PUT",
      body: data,
    });
  },

  async updateAppointmentStatus(id, status) {
    return apiFetch(`/api/clinicas/atendimentos/${id}/status`, {
      method: "PATCH",
      body: { status },
    });
  },

  /**
   * Arquiva um atendimento: ele sai da agenda e das listas e continua guardado
   */
  async deleteAppointment(id) {
    return apiFetch(`/api/clinicas/atendimentos/${id}`, {
      method: "DELETE",
    });
  },

  /**
   * Lista os atendimentos arquivados da clínica
   */
  async listArchivedAppointments() {
    return apiFetch("/api/clinicas/agendamentos/arquivados");
  },

  /**
   * Restaura um atendimento arquivado. Com paciente: true, pede ao servidor
   * os outros atendimentos da mesma ficha arquivados na mesma hora.
   */
  async restoreAppointment(id, { paciente = false } = {}) {
    return apiFetch(`/api/clinicas/agendamentos/${id}/restaurar${paciente ? "?paciente=true" : ""}`, {
      method: "POST",
    });
  },

  /**
   * Lista os pacientes únicos da clínica com base no banco de dados
   */
  async listPatients() {
    return apiFetch("/api/clinicas/pacientes");
  },

  /**
   * Atualiza dados de identificação do paciente e tutor
   */
  async updatePatient(id, data) {
    return apiFetch(`/api/clinicas/pacientes/${id}`, {
      method: "PUT",
      body: data,
    });
  },

  /**
   * Arquiva o paciente: os atendimentos dele saem das listas e continuam guardados.
   * O número é o de um atendimento da ficha; com { pet: true } é o do pet cadastrado, com vínculo aprovado.
   */
  async deletePatient(id, { pet = false } = {}) {
    return apiFetch(`/api/clinicas/pacientes/${id}${pet ? "?pet=true" : ""}`, {
      method: "DELETE",
    });
  },

  /**
   * Conclui atendimento registrando anamnese, sinais vitais e desfecho
   */
  async concludeAppointment(id, data) {
    return apiFetch(`/api/clinicas/atendimentos/${id}/concluir`, {
      method: "POST",
      body: data,
    });
  },

  /**
   * Solicita vínculo de paciente local a um pet oficial na LivePet
   */
  async requestPetLink(data) {
    return apiFetch("/api/clinicas/solicitar-vinculo", {
      method: "POST",
      body: data,
    });
  },

  /**
   * Lista o histórico de solicitações de vínculo enviadas pela clínica
   */
  async listLinkRequests() {
    return apiFetch("/api/clinicas/solicitacoes-vinculo");
  },

  /**
   * Consulta pública de clínicas veterinárias parceiras cadastradas com busca opcional
   */
  async listPublicClinics(query = "") {
    try {
      const q = query && query.trim() ? `?q=${encodeURIComponent(query.trim())}` : "";
      const res = await apiFetch(`/api/clinicas/publicas${q}`);
      return Array.isArray(res) ? res : [];
    } catch {
      return [];
    }
  },

  /**
   * Detalhes públicos de uma clínica parceira específica
   */
  async getPublicClinic(id) {
    return apiFetch(`/api/clinicas/publicas/${id}`);
  },

  /**
   * Lista todos os médicos veterinários da clínica autenticada
   */
  async listVeterinarians(apenasAtivos = true) {
    try {
      const q = apenasAtivos ? "?apenas_ativos=true" : "?apenas_ativos=false";
      const res = await apiFetch(`/api/clinicas/veterinarios${q}`);
      return Array.isArray(res) ? res : [];
    } catch (err) {
      console.error("Erro ao listar veterinários:", err);
      return [];
    }
  },

  /**
   * Cadastra um novo veterinário na clínica autenticada
   */
  async createVeterinarian(data) {
    return apiFetch("/api/clinicas/veterinarios", {
      method: "POST",
      body: data,
    });
  },

  /**
   * Atualiza os dados de um veterinário da clínica autenticada
   */
  async updateVeterinarian(id, data) {
    return apiFetch(`/api/clinicas/veterinarios/${id}`, {
      method: "PUT",
      body: data,
    });
  },

  /**
   * Remove o registro de um veterinário da clínica autenticada
   */
  async deleteVeterinarian(id) {
    return apiFetch(`/api/clinicas/veterinarios/${id}`, {
      method: "DELETE",
    });
  },
};

/**
 * Estatísticas públicas da plataforma.
 */
export const statsService = {
  async get() {
    return apiFetch("/api/v1/stats");
  },
};

/**
 * Serviço de depoimentos públicos da landing page.
 */
export const testimonialsService = {
  async list() {
    return apiFetch("/api/v1/depoimentos");
  },
};

export default {
  auth: authService,
  pets: petsService,
  lineages: lineageService,
  marketplace: marketplaceService,
  clinic: clinicService,
  stats: statsService,
  testimonials: testimonialsService,
};