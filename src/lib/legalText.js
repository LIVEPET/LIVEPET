// Texto das páginas legais: preenche os dados do responsável e transforma o
// texto em blocos simples (títulos, parágrafos, listas e tabelas).

const ABRE = "⟦";
const FECHA = "⟧";
const CAMPO = /\{([A-Z_]+)\}/g;

/** Troca `{CAMPO}` pelo dado. O que falta vira uma marca visível de pendência. */
export function preencher(texto, dados = {}, descricoes = {}) {
  return String(texto).replace(CAMPO, (_, campo) => {
    const valor = String(dados[campo] ?? "").trim();
    return valor || `${ABRE}PREENCHER: ${descricoes[campo] || campo}${FECHA}`;
  });
}

/** Lista as pendências que ainda aparecem no texto. */
export function pendencias(texto) {
  return [...new Set(String(texto).match(/⟦[^⟧]*⟧/g) || [])];
}

/** Campos `{...}` usados no texto. */
export function camposUsados(texto) {
  return [...new Set([...String(texto).matchAll(CAMPO)].map((m) => m[1]))];
}

/** Marcas de trabalho interno que não podem aparecer para quem lê. */
export function marcasInternas(texto) {
  return [
    ...new Set(
      String(texto).match(/\[(?:CONFIRMAR|VALIDAR|SEM FONTE|PREENCHER|PENDENTE|REVISAR)[^\]]*\]/gi) || [],
    ),
  ];
}

/** Quebra uma linha em pedaços: texto, negrito, código, pendência, endereço e seção citada. */
export function pedacos(linha) {
  const partes = [];
  const padrao = /\*\*([^*]+)\*\*|`([^`]+)`|(⟦[^⟧]*⟧)|(https?:\/\/[^\s|<>"]+)|([Ss]eção (\d+))/g;
  let ultimo = 0;
  let achado;
  while ((achado = padrao.exec(linha))) {
    if (achado.index > ultimo) partes.push({ tipo: "texto", texto: linha.slice(ultimo, achado.index) });
    if (achado[1] !== undefined) {
      partes.push({ tipo: "forte", partes: pedacos(achado[1]) });
    } else if (achado[2] !== undefined) {
      partes.push({ tipo: "codigo", texto: achado[2] });
    } else if (achado[3] !== undefined) {
      partes.push({ tipo: "pendente", texto: achado[3] });
    } else if (achado[4] !== undefined) {
      // A pontuação que fecha a frase fica fora do endereço.
      const endereco = achado[4].replace(/[.,;:!?)]+$/, "");
      partes.push({ tipo: "endereco", texto: endereco });
      padrao.lastIndex = achado.index + endereco.length;
    } else {
      partes.push({ tipo: "secao", texto: achado[5], numero: achado[6] });
    }
    ultimo = padrao.lastIndex;
  }
  if (ultimo < linha.length) partes.push({ tipo: "texto", texto: linha.slice(ultimo) });
  return partes;
}

const celulas = (linha) =>
  linha.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());

/** Transforma o texto em blocos para a tela desenhar. */
export function blocos(texto) {
  const linhas = String(texto).split(/\r?\n/);
  const saida = [];
  let i = 0;
  const junta = (teste, limpa) => {
    const itens = [];
    while (i < linhas.length && teste(linhas[i])) itens.push(limpa(linhas[i++]));
    return itens;
  };
  while (i < linhas.length) {
    const linha = linhas[i];
    const titulo = linha.match(/^(#{1,3})\s+(.*)$/);
    if (!linha.trim()) {
      i += 1;
    } else if (titulo) {
      saida.push({ tipo: "titulo", nivel: titulo[1].length, texto: titulo[2].trim() });
      i += 1;
    } else if (/^- /.test(linha)) {
      saida.push({ tipo: "lista", itens: junta((l) => /^- /.test(l), (l) => l.slice(2).trim()) });
    } else if (/^\|/.test(linha)) {
      const tabela = junta((l) => /^\|/.test(l), celulas);
      const corpo = tabela.filter((cols) => !cols.every((c) => /^:?-+:?$/.test(c)));
      saida.push({ tipo: "tabela", cabecalho: corpo[0] || [], linhas: corpo.slice(1) });
    } else {
      saida.push({
        tipo: "paragrafo",
        linhas: junta((l) => l.trim() && !/^(#{1,3}\s|- |\|)/.test(l), (l) => l.trim()),
      });
    }
  }
  return saida;
}

/** Endereço da seção dentro da página: "3. Dados" vira "secao-3"; sem número, usa o título. */
export function ancora(titulo) {
  const numero = String(titulo).match(/^(\d+)\./);
  if (numero) return `secao-${numero[1]}`;
  return String(titulo)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Separa o texto em abertura (até a primeira seção) e seções, cada uma com seus blocos. */
export function secoes(texto) {
  const abertura = [];
  const lista = [];
  for (const bloco of blocos(texto)) {
    if (bloco.tipo === "titulo" && bloco.nivel === 2) {
      const [, numero = "", nome = bloco.texto] = bloco.texto.match(/^(\d+)\.\s+(.*)$/) || [];
      lista.push({ id: ancora(bloco.texto), titulo: bloco.texto, numero, nome, blocos: [] });
    } else if (lista.length) {
      lista[lista.length - 1].blocos.push(bloco);
    } else {
      abertura.push(bloco);
    }
  }
  return { abertura, secoes: lista };
}
