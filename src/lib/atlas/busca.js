// Busca da ajuda do tutor (Atlas, etapa A).
// Roda só no navegador, sobre a lista de respostas prontas: não chama servidor e não guarda o que foi digitado.

export const LIMITE_BUSCA = 200;
const MAX_RESULTADOS = 3;
const PONTOS_MINIMOS = 4;

const PARADAS = new Set(
  "a o as os um uma de da do das dos em no na nos nas para por com que e eu meu minha meus minhas como onde qual quais posso pode faco fazer ser tem ter".split(" "),
);
// Palavras que só dizem "é um animal": sozinhas não escolhem pergunta.
const GENERICAS = new Set(
  "cachorro cachorr gato gat pet pets animal animai bicho bichinho filhote filhot livepet cao cae cadela cadel canino felino".split(" "),
);

export const normalizar = (texto) =>
  String(texto)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const radical = (palavra) => (palavra.length > 4 ? palavra.replace(/(s|es)$/, "") : palavra);

const tokens = (texto) =>
  normalizar(texto)
    .split(" ")
    .filter((p) => p && !PARADAS.has(p))
    .map(radical);

// No máximo 1 letra de diferença (erro de digitação), só em palavras de 5 letras ou mais.
export function perto(a, b) {
  if (a === b) return true;
  if (a.length < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let erros = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++erros > 1) return false;
    if (a.length > b.length) i++;
    else if (a.length < b.length) j++;
    else {
      i++;
      j++;
    }
  }
  return erros + (a.length - i) + (b.length - j) <= 1;
}

// Começo de palavra, sem acento. Radical com 6 letras ou mais aceita 1 letra errada.
// Terminando em "$", a palavra tem de ser exatamente aquela.
function comeca(palavra, inicio) {
  if (inicio.endsWith("$")) return palavra === inicio.slice(0, -1);
  if (palavra.startsWith(inicio)) return true;
  if (inicio.length < 6) return false;
  return [inicio.length - 1, inicio.length, inicio.length + 1].some(
    (n) => palavra.length >= n && perto(palavra.slice(0, n), inicio),
  );
}

const algum = (palavras, lista) => palavras.some((p) => lista.some((inicio) => comeca(p, inicio)));

function casaFixa(fixa, texto, palavras) {
  // Dado de saúde junto de "onde fica", "onde coloco" ou "baixar", e mais nada de saúde: é dúvida de tela.
  if (fixa.consulta && algum(palavras, fixa.consulta.dado) && algum(palavras, fixa.consulta.intencao)) {
    const resto = palavras.filter((p) => !algum([p], fixa.consulta.dado));
    if (!casaFixa({ ...fixa, consulta: null }, ` ${resto.join(" ")} `, resto)) return false;
  }
  if ((fixa.gatilhos || []).some((g) => texto.includes(` ${normalizar(g)} `))) return true;
  if (fixa.radicais && algum(palavras, fixa.radicais)) return true;
  return (fixa.combinacoes || []).some(
    (c) => algum(palavras, c.a) && algum(palavras, c.b) && !(c.exceto && algum(palavras, c.exceto)),
  );
}

export function criarBusca(base) {
  const indice = base.perguntas.map((p) => ({
    id: p.id,
    titulo: [...new Set(tokens(p.pergunta))],
    palavras: p.palavras.map((frase) => ({ frase: normalizar(frase), tokens: tokens(frase) })),
    corpo: new Set(tokens([p.resposta, ...p.passos].join(" "))),
  }));
  const porId = new Map(base.perguntas.map((p) => [p.id, p]));
  const fixas = Object.entries(base.respostas_fixas).filter(([nome]) => nome !== "nao_encontrei");

  // Devolve { tipo: "vazio" | "fixa" | "achou" | "nao_encontrei" }.
  function buscar(consulta) {
    const entrada = String(consulta ?? "").slice(0, LIMITE_BUSCA);
    const limpo = normalizar(entrada);
    if (limpo.length < 2) return { tipo: "vazio" };
    const texto = ` ${limpo} `;
    const palavras = limpo.split(" ");

    // Respostas fixas vêm antes, na ordem da base: a de saúde é a primeira.
    for (const [nome, fixa] of fixas) {
      if (!casaFixa(fixa, texto, palavras)) continue;
      return { tipo: "fixa", nome, urgente: Boolean(fixa.urgencia && algum(palavras, fixa.urgencia.radicais)) };
    }

    const todos = tokens(entrada);
    const reais = todos.filter((t) => !GENERICAS.has(t));
    const achados = [];
    for (const item of indice) {
      const pontosDe = (t) => {
        let v = 0;
        if (item.titulo.some((x) => perto(t, x))) v += 3;
        if (item.palavras.some((f) => f.tokens.some((x) => perto(t, x)))) v += 2;
        if (item.corpo.has(t)) v += 1;
        return v;
      };
      let pontos = 0;
      for (const f of item.palavras) if (texto.includes(` ${f.frase} `)) pontos += 4 + f.tokens.length;
      for (const t of reais) pontos += pontosDe(t);
      if (pontos > 0 && reais.length) for (const t of todos) if (GENERICAS.has(t)) pontos += pontosDe(t);
      if (pontos >= PONTOS_MINIMOS) achados.push({ id: item.id, pontos });
    }
    if (!achados.length) return { tipo: "nao_encontrei" };
    achados.sort((a, b) => b.pontos - a.pontos);
    return { tipo: "achou", ids: achados.slice(0, MAX_RESULTADOS).map((a) => a.id) };
  }

  return {
    base,
    buscar,
    pergunta: (id) => porId.get(id) || null,
    daTela: (rota) => base.perguntas.filter((p) => p.rota === rota),
  };
}

// Parte o texto em pedaços e marca as palavras que a pessoa digitou (para o destaque na lista).
export function destacar(texto, consulta) {
  const buscadas = tokens(String(consulta ?? "").slice(0, LIMITE_BUSCA)).filter((t) => t.length >= 3);
  if (!buscadas.length) return [{ texto, marca: false }];
  const partes = [];
  for (const pedaco of String(texto).split(/([\p{L}\p{N}]+)/u)) {
    if (!pedaco) continue;
    const t = radical(normalizar(pedaco));
    const marca = Boolean(t) && buscadas.some((b) => perto(b, t));
    const ultimo = partes[partes.length - 1];
    if (ultimo && ultimo.marca === marca) ultimo.texto += pedaco;
    else partes.push({ texto: pedaco, marca });
  }
  return partes;
}
