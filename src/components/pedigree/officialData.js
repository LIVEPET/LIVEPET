// Preços, regras e links dos órgãos. Tudo aqui foi lido nas páginas de SOURCES em READ_ON.
// Ao mudar um valor, releia a fonte e atualize a data. Sem fonte, não entra.
export const READ_ON = "14/12/2026";

export const SOURCES = {
  cbkcTabela: ["Tabela de serviços 2025 (Kennel Clube de BH, CBKC)", "https://kennelbh.agenciatei.com.br/tabela-de-precos/"],
  cbkcFaq: ["Perguntas sobre pedigree (CBKC)", "https://cbkc.org/faqs"],
  cbkcSemDoc: ["Cão de raça sem pedigree (CBKC)", "https://cbkc.org/noticias/ler/tenho_um_cao_de_raca_e_ele_nao_tem_pedigree_o_que_fazer"],
  cbkcNinhada: ["Ficha oficial da ninhada (CBKC)", "https://cbkc.org/application/views/docs/forms/forms-mapa_ninhadas.pdf"],
  cbkcDigital: ["Pedigree digital com QR Code (CBKC)", "https://cbkc.org/cbkc/pedigreedigital"],
  cbkcClubes: ["Achar um Kennel Club (CBKC)", "https://cbkc.org/clubes"],
  sobraci: ["Tabela de preços (SOBRACI)", "https://www.sobraci.com.br/precos.php"],
  cgrm: ["Tabela de serviços (Clube do Gato)", "https://clubedogato.org/"],
  cbg: ["Registro de ninhada (Clube Brasileiro do Gato)", "https://www.clubebrasileirodogato.com.br/registro-de-ninhada"],
  fifeClubes: ["Clubes filiados (Federação Felina Brasileira)", "https://www.fifebrasil.com.br/clubes-afiliados"],
  fifeRegras: ["Regras de criação e registro (FIFe)", "https://www.fifebrasil.com.br/regras-fife"],
};

export const ENTITIES = {
  dog: [
    {
      id: "cbkc",
      name: "CBKC",
      hint: "Filiada à FCI, a federação internacional",
      table: "Tabela 2025 dos clubes de SP, RS, RJ e MG. Em outros estados, confirme.",
      deadline: "O clube tem até 40 dias para enviar e a CBKC até 30 dias para devolver.",
      sources: ["cbkcTabela", "cbkcFaq", "cbkcClubes"],
      site: ["Achar um Kennel Club", "https://cbkc.org/clubes"],
    },
    {
      id: "sobraci",
      name: "SOBRACI",
      hint: "Registro próprio, diferente do da CBKC",
      table: "Tabela válida desde 01/02/2026.",
      sources: ["sobraci"],
      site: ["Abrir o site da SOBRACI", "https://www.sobraci.com.br/precos.php"],
    },
  ],
  cat: [
    {
      id: "cgrm",
      name: "Clube do Gato",
      hint: "Filiado à FIFe",
      table: "A página não informa a data da tabela. Confirme com o clube.",
      sources: ["cgrm", "fifeClubes", "fifeRegras"],
      site: ["Abrir o site do clube", "https://clubedogato.org/"],
    },
    {
      id: "cbg",
      name: "Clube Brasileiro do Gato",
      hint: "Filiado à FIFe",
      table: "A página não informa a data da tabela. Confirme com o clube.",
      sources: ["cbg", "fifeClubes", "fifeRegras"],
      site: ["Abrir o site do clube", "https://www.clubebrasileirodogato.com.br/registro-de-ninhada"],
    },
  ],
};

export const SITUATIONS = {
  dog: [
    { id: "ninhada", title: "Filhote de pais com pedigree", detail: "Pai e mãe já registrados" },
    { id: "inicial", title: "De raça, sem documento", detail: "Passa por avaliação" },
    { id: "outro", title: "Documento de outra entidade", detail: "Pedir análise" },
  ],
  cat: [
    { id: "ninhada", title: "Filhote de pais com pedigree", detail: "Pelo clube, sendo sócio" },
    { id: "inicial", title: "Gato sem pedigree", detail: "O clube precisa autorizar" },
    { id: "outro", title: "Pedigree de outra federação", detail: "Pedir homologação" },
  ],
};

export const speciesOf = (pet) => {
  const text = pet?.especie || "";
  if (/gat|felin/i.test(text)) return "cat";
  if (/cach|c[aã]o|canin/i.test(text)) return "dog";
  return null;
};

export const isMixedBreed = (breed) => /srd|sem ra[cç]a|vira|indefinid/i.test(breed || "");

const DAY = 86400000;
const parseDate = (value) => {
  const [y, m, d] = String(value || "").split("T")[0].split("-").map(Number);
  return y && m && d ? Date.UTC(y, m - 1, d) : null;
};
const todayUtc = (now) => Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());

export const ageInDays = (birth, now = new Date()) => {
  const start = parseDate(birth);
  if (start === null) return null;
  const days = Math.floor((todayUtc(now) - start) / DAY);
  return days >= 0 ? days : null;
};

// Verdadeiro enquanto o animal não passou do dia em que completa "months" meses.
const withinMonths = (birth, months, now) => {
  const limit = new Date(parseDate(birth));
  limit.setUTCMonth(limit.getUTCMonth() + months);
  return todayUtc(now) <= limit.getTime();
};

const money = (value) => `R$ ${value.toFixed(2).replace(".", ",")}`;
const one = (value, label = "Valor") => [[label, money(value)]];
const pair = (a, b, first = "Sócio do clube", second = "Não sócio") => [[first, money(a)], [second, money(b)]];

const FIXED = {
  cbkc: {
    inicial: { rows: pair(243, 486) },
    outro: { rows: pair(104, 208), note: "A CBKC chama de Registro Secundário." },
    via: { rows: pair(70, 140) },
    transferencia: { rows: pair(90, 180) },
  },
  sobraci: {
    inicial: { rows: one(180), note: "A tabela também lista Laudo de Avaliação (R$ 400,00). Confirme se vale para o seu caso." },
    outro: { rows: one(60), note: "A SOBRACI chama de Transferência de sistema." },
    via: { rows: one(50) },
    transferencia: { rows: pair(68, 80, "Filiado", "Não filiado") },
  },
  cgrm: {
    outro: { rows: [["Federação brasileira", money(80)], ["Federação estrangeira", money(100)]] },
    via: { rows: one(30) },
    transferencia: { rows: one(30) },
  },
  cbg: {},
};

const DOG_LITTER = {
  cbkc: [[90, 70, 140], [120, 81, 162], [150, 93, 186], [180, 104, 208]],
  sobraci: [[90, 49], [150, 65], [210, 70], [Infinity, 79]],
};

// Devolve { rows, note }. rows vazio quer dizer que a tabela não publica o valor.
export const priceFor = (entity, service, birth, now = new Date()) => {
  if (service !== "ninhada") return { rows: [], ...FIXED[entity]?.[service] };
  const days = ageInDays(birth, now);
  if (days === null) return { rows: [], note: "Informe o nascimento para calcular: o preço muda com a idade." };

  if (entity === "cgrm") {
    return withinMonths(birth, 3, now)
      ? { rows: one(30, "Até 3 meses") }
      : { rows: one(45, "Registro tardio, depois de 3 meses") };
  }
  if (entity === "cbg") {
    const young = !withinMonths(birth, 4, new Date(now.getTime() + DAY));
    return {
      rows: young ? one(84, "A partir de 4 meses") : one(42, "Antes de 4 meses"),
      note: "Só sócio com gatil registrado na FIFe registra ninhada. Depois de 10 meses há multa.",
    };
  }

  const tier = DOG_LITTER[entity].find(([limit]) => days <= limit);
  if (!tier) return { rows: [], note: `Com ${days} dias, a idade passa da tabela (180 dias). Consulte o clube.` };
  const [, member, other] = tier;
  return { rows: other ? pair(member, other) : one(member), note: `Calculado pela idade: ${days} dias.` };
};
