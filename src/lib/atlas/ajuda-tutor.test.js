import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import base from "./ajuda-tutor.json";
import casos from "./consultas-teste.json";
import { criarBusca, destacar, LIMITE_BUSCA } from "./busca";
import { caminhoLimpo, destinoSeguro, DESTINOS, ehClinica, telaAtual } from "./telas";
import { ATLAS_ATIVO, contaVeAtlas } from "@/lib/navigation";

// Código e textos do site, como texto puro (os testes ficam de fora).
const arquivos = import.meta.glob(["/src/**/*.{js,jsx,md,css}", "!/src/**/*.test.*"], {
  query: "?raw",
  import: "default",
  eager: true,
});
const ler = (caminho) => arquivos[`/${caminho}`];
const app = ler("src/App.jsx");

// Rotas do App.jsx: as que começam com "/" e as filhas conhecidas.
const FILHAS = ["/pets/novo", "/pets/:id/editar", "/tasks/nova", "/perfil/editar"];
const rotasDoApp = [
  ...[...app.matchAll(/path="([^"]+)"/g)].map((m) => m[1]).filter((r) => r.startsWith("/") || r === "*"),
  ...FILHAS,
];
const existeNoApp = (rota) => {
  const limpa = rota.split("#")[0].split("?")[0] || "/";
  if (limpa === "*") return rotasDoApp.includes("*");
  return rotasDoApp.some(
    (r) => r !== "*" && new RegExp(`^${r.replace(/:[^/]+/g, "[^/]+")}$`).test(limpa),
  );
};

const fixas = Object.entries(base.respostas_fixas);
const itens = [...base.perguntas.map((p) => [p.id, p]), ...fixas];

// Textos que a pessoa vê.
const vistos = (item, nome) => {
  const lista = [];
  const junta = (texto, onde) => typeof texto === "string" && lista.push([`${nome} ${onde}`, texto]);
  junta(item.resposta, "resposta");
  (item.passos || []).forEach((p, i) => junta(p, `passo ${i + 1}`));
  junta(item.complemento, "complemento");
  junta(item.linha_saude, "linha_saude");
  junta(item.nao_cobre, "nao_cobre");
  if (item.urgencia) junta(item.urgencia.resposta, "urgencia");
  if (item.ir_para) junta(item.ir_para.rotulo, "rotulo");
  (item.atalhos || []).forEach((a) => junta(a.rotulo, "atalho"));
  return lista;
};
const textos = [
  ...itens.flatMap(([nome, item]) => vistos(item, nome)),
  ...Object.entries(base.avisos)
    .filter(([, v]) => typeof v === "string")
    .map(([k, v]) => [`avisos ${k}`, v]),
];
const destinos = [
  ...itens.filter(([, item]) => item.ir_para).map(([nome, item]) => [nome, item.ir_para.rota]),
  ...fixas.flatMap(([nome, item]) => (item.atalhos || []).map((a) => [nome, a.rota])),
];

const ajuda = criarBusca(base);
const confere = (resultado, espera) => {
  const [tipo, valor] = espera.split(":");
  if (tipo === "nao_encontrei") return resultado.tipo === "nao_encontrei";
  if (tipo === "fixa") return resultado.tipo === "fixa" && resultado.nome === valor;
  if (tipo === "urgente") return resultado.tipo === "fixa" && resultado.nome === "saude_do_pet" && resultado.urgente;
  if (tipo === "id") return resultado.tipo === "achou" && valor.split("|").includes(resultado.ids[0]);
  if (tipo === "ids") return resultado.tipo === "achou" && valor.split("|").some((id) => resultado.ids.includes(id));
  return false;
};
const mostra = (r) => (r.tipo === "achou" ? r.ids.join(",") : `${r.tipo}${r.nome ? `:${r.nome}` : ""}${r.urgente ? " (urgente)" : ""}`);

describe("Atlas: base da ajuda do tutor", () => {
  it("a chave geral está ligada e, sem conta da lista, ninguém vê a ajuda", () => {
    expect(ATLAS_ATIVO).toBe(true);
    expect(contaVeAtlas(null)).toBe(false);
    expect(contaVeAtlas({})).toBe(false);
  });

  it("1. toda tela do tutor tem dúvida ou está na lista das que ficam de fora", () => {
    const cobertas = new Set(base.perguntas.map((p) => p.rota));
    const fora = new Set(base.rotas_fora_da_base.map((r) => r.rota));
    const semAjuda = rotasDoApp
      .filter((r) => !r.startsWith("/clinica"))
      .filter((r) => {
        if (r === "*") return !cobertas.has("*");
        if (fora.has(r)) return false;
        return ![...cobertas].some((c) => c === r || r.startsWith(`${c}/`) || c.startsWith(`${r}/`));
      });
    expect(semAjuda).toEqual([]);
    expect(fora.has("/clinica/*")).toBe(true);
  });

  it("2. toda rota citada existe no site", () => {
    const citadas = [...base.perguntas.filter((p) => p.rota !== "*").map((p) => [p.id, p.rota]), ...destinos];
    expect(citadas.filter(([, rota]) => !existeNoApp(rota))).toEqual([]);
    expect(base.rotas_fora_da_base.filter((r) => !r.rota.endsWith("/*") && !existeNoApp(r.rota))).toEqual([]);
  });

  it("3. toda fonte existe e contém o trecho citado", () => {
    const fontes = [
      ...itens.flatMap(([nome, item]) => (item.fontes || []).map((f) => [nome, f])),
      ...base.rotas_fora_da_base.map((r) => [`fora ${r.rota}`, r.fonte]),
    ];
    expect(fontes.length).toBeGreaterThan(base.perguntas.length);
    const falhas = fontes.filter(([, f]) => {
      const conteudo = ler(f.arquivo);
      return !conteudo || !f.trecho || f.trecho.includes("<") || !conteudo.includes(f.trecho);
    });
    expect(falhas.map(([nome, f]) => `${nome}: ${f.arquivo}: ${f.trecho}`)).toEqual([]);
    expect(base.perguntas.filter((p) => !p.fontes?.length).map((p) => p.id)).toEqual([]);
  });

  it("4. respostas curtas, até 5 passos e ids únicos", () => {
    const longas = base.perguntas.filter(
      (p) => [p.pergunta, p.resposta, ...p.passos].join(" ").split(/\s+/).length > 80 || p.passos.length > 5,
    );
    expect(longas.map((p) => p.id)).toEqual([]);
    const ids = base.perguntas.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(base.perguntas.filter((p) => !p.pergunta || !p.resposta || !p.tela || !p.rota).map((p) => p.id)).toEqual([]);
  });

  it("5. nenhuma resposta manda o tutor registrar dado veterinário", () => {
    const VERBO =
      "(?:registr(?:e|a|ar|o|em|ando)|anot(?:e|a|ar|o|em)|cadastr(?:e|a|ar|o|em)|lanç(?:e|a|ar|o|em)|adicion(?:e|a|ar|o|em)|marque|marca|marcar|inseri\\p{L}*|inclu(?:a|i|ir|o|am)|edit(?:e|a|ar|o|em)|preench\\p{L}*)";
    const NOME =
      "(?:vacinas?|doses?|exames?|diagnósticos?|medicações?|medicamentos?|remédios?|alergias?|laudos?|atestados?|consultas?)";
    const E = "(?<![\\p{L}])";
    const D = "(?![\\p{L}])";
    const verboAntes = new RegExp(`${E}${VERBO}${D}[^.]{0,40}?${E}${NOME}${D}`, "iu");
    const verboDepois = new RegExp(`${E}${NOME}${D}[^.]{0,40}?${E}${VERBO}${D}`, "iu");
    const nega = new Set(base.perguntas.filter((p) => p.tipo === "nega_registro").map((p) => p.id));
    const falhas = textos.filter(([onde, texto]) => {
      if (nega.has(onde.split(" ")[0])) return false;
      const achado = texto.match(verboAntes) || texto.match(verboDepois);
      if (!achado) return false;
      // Frase que conta o que a clínica registra é consulta, não instrução.
      const perto = texto.slice(Math.max(0, achado.index - 40), achado.index + achado[0].length + 40);
      return !/cl[ií]nica|veterin[aá]ri/i.test(perto);
    });
    expect(falhas).toEqual([]);
    // Quem nega o registro precisa mesmo negar.
    for (const id of nega) expect(ajuda.pergunta(id).resposta).toMatch(/(?<![\p{L}])não(?![\p{L}])|veterinári|clínica/iu);
    // Nenhum destino leva à área da clínica nem a tela antiga de registro.
    expect(destinos.filter(([, rota]) => /clinica|vacinas\/nova|historico-medico/.test(rota))).toEqual([]);
    // Preço: sem promessa de gratuidade.
    expect(textos.filter(([, t]) => /gr[aá]tis|gratuit|sem custo|n[aã]o cobra/i.test(t))).toEqual([]);
  });

  it("6. as 8 respostas fixas existem e a de saúde manda procurar um veterinário", () => {
    expect(Object.keys(base.respostas_fixas)).toEqual([
      "saude_do_pet",
      "senha_ou_acesso_de_outra_pessoa",
      "direitos_e_denuncia",
      "juridico",
      "preco",
      "sobre_a_ajuda",
      "vitrine_pet_fora_do_ar",
      "nao_encontrei",
    ]);
    const { saude_do_pet: saude, nao_encontrei: nada } = base.respostas_fixas;
    expect(saude.resposta).toMatch(/procure um veterinário/i);
    expect(saude.urgencia.resposta).toMatch(/procure um veterinário agora/i);
    expect(nada.linha_saude).toMatch(/veterinário/i);
    expect(nada.atalhos.length).toBeGreaterThan(0);
    for (const [nome, fixa] of fixas) expect(fixa.resposta, nome).toBeTruthy();
  });

  it("7. o arquivo não leva anotação de trabalho", () => {
    const chaves = [];
    const varre = (valor, caminho) => {
      if (Array.isArray(valor)) return valor.forEach((v, i) => varre(v, `${caminho}[${i}]`));
      if (valor && typeof valor === "object") {
        for (const [k, v] of Object.entries(valor)) {
          if (k.startsWith("_") || k.startsWith("confirmar") || k === "base_em" || k === "revisado_por") chaves.push(`${caminho}.${k}`);
          varre(v, `${caminho}.${k}`);
        }
      }
    };
    varre(base, "base");
    varre(casos, "consultas");
    expect(chaves).toEqual([]);
    // Marcas de rascunho e caminhos de pasta do computador de quem escreveu.
    const MARCAS = /CONFIRMAR COM|SEM FONTE|VALIDAR COM|[A-Z]:[\\/]+Users|\bTODO\b/i;
    expect(JSON.stringify(base)).not.toMatch(MARCAS);
    expect(JSON.stringify(casos)).not.toMatch(MARCAS);
    // Só quem lê é o tutor.
    expect(base.publico).toBe("tutor");
  });

  it("8. sem e-mail, telefone ou CPF", () => {
    const tudo = JSON.stringify(base) + JSON.stringify(casos);
    expect(tudo).not.toMatch(/[\w.-]+@[\w-]+\.[a-z]{2,}/i);
    expect(tudo).not.toMatch(/\(?\d{2}\)?\s?9?\d{4}-?\d{4}/);
    expect(tudo).not.toMatch(/\d{3}\.?\d{3}\.?\d{3}-?\d{2}/);
  });

  it("9. a busca devolve o esperado nas consultas de teste", () => {
    expect(casos.consultas.length).toBeGreaterThanOrEqual(100);
    const falhas = casos.consultas
      .map((c) => ({ ...c, veio: mostra(ajuda.buscar(c.q)), ok: confere(ajuda.buscar(c.q), c.espera) }))
      .filter((c) => !c.ok)
      .map((c) => `[${c.grupo}] ${c.q} -> ${c.veio} (esperado ${c.espera})`);
    expect(falhas).toEqual([]);
  });

  it("9b. a busca devolve o esperado na lista de revisão", () => {
    // Nestas duas a busca fica com a resposta fixa, que é o lado mais cauteloso.
    const FIXAS_POR_CAUTELA = {
      "responsabilidade do site": "fixa:juridico",
      "como remover foto de outra pessoa": "fixa:senha_ou_acesso_de_outra_pessoa",
    };
    expect(casos.revisao.length).toBeGreaterThanOrEqual(50);
    const falhas = casos.revisao
      .map((c) => ({ ...c, espera: FIXAS_POR_CAUTELA[c.q] || c.espera }))
      .filter((c) => !confere(ajuda.buscar(c.q), c.espera))
      .map((c) => `[${c.grupo}] ${c.q} -> ${mostra(ajuda.buscar(c.q))} (esperado ${c.espera})`);
    expect(falhas).toEqual([]);
  });

  it("10. avisa quando a base passa de 90 dias sem revisão", () => {
    expect(base.gerado_em).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const dias = Math.floor((Date.now() - new Date(`${base.gerado_em}T00:00:00`).getTime()) / 86400000);
    if (dias > 90) console.warn(`A base da ajuda foi gerada há ${dias} dias. Peça uma nova revisão dos textos.`);
    expect(Number.isFinite(dias)).toBe(true);
  });

  it("11. pergunta de saúde ou de urgência nunca recebe uma dúvida de tela", () => {
    const deSaude = [...casos.consultas, ...casos.revisao].filter((c) => /^(saude|urgencia)/.test(c.grupo));
    expect(deSaude.length).toBeGreaterThanOrEqual(25);
    const erradas = deSaude.filter((c) => {
      const r = ajuda.buscar(c.q);
      return r.tipo !== "fixa" || r.nome !== "saude_do_pet" || (c.grupo.startsWith("urgencia") && !r.urgente);
    });
    expect(erradas.map((c) => c.q)).toEqual([]);
  });

  it("12. a versão dos textos legais citados é a que está no site", () => {
    const versao = (arquivo) => ler(arquivo).split(/\r?\n/).find((l) => /^Versão\s+[\d.]+/.test(l))?.match(/^Versão\s+([\d.]+)/)[1];
    const noSite = { termos: versao("src/content/legal/termos.md"), privacidade: versao("src/content/legal/privacidade.md") };
    expect(noSite.termos).toBeTruthy();
    expect(noSite.privacidade).toBeTruthy();
    expect(base.versoes_legais).toEqual(noSite);
    for (const [nome, item] of itens) {
      const cita = {};
      for (const f of item.fontes || []) {
        if (f.arquivo.endsWith("legal/termos.md")) cita.termos = noSite.termos;
        if (f.arquivo.endsWith("legal/privacidade.md")) cita.privacidade = noSite.privacidade;
      }
      expect(item.versao_legal || {}, nome).toEqual(cita);
    }
  });

  it("14. respostas só com texto simples e destinos só dentro do site", () => {
    expect(textos.filter(([, t]) => /<|>|https?:|\/\/|javascript:|data:/i.test(t))).toEqual([]);
    expect(base.perguntas.filter((p) => /<|>|https?:|\/\//i.test(p.pergunta + p.tela)).map((p) => p.id)).toEqual([]);
    expect(destinos.filter(([, rota]) => !destinoSeguro(rota))).toEqual([]);
    // A lista de destinos aceitos só tem tela do tutor que existe.
    expect(DESTINOS.filter((d) => !existeNoApp(d) || ehClinica(caminhoLimpo(d.split("?")[0])))).toEqual([]);
    for (const ruim of ["//site.com", "https://site.com", "javascript:alert(1)", "/clinica", "/cartao?token=abc", "/pets/../clinica", "\\\\site", "", null, undefined, 5]) {
      expect(destinoSeguro(ruim), String(ruim)).toBe(false);
    }
  });
});

describe("Atlas: busca", () => {
  it("corta o que passa de 200 letras", () => {
    expect(LIMITE_BUSCA).toBe(200);
    expect(base.avisos.limite_busca).toBe(LIMITE_BUSCA);
    const cheio = `${"x ".repeat(100)}chocolate`;
    expect(cheio.length).toBeGreaterThan(LIMITE_BUSCA);
    expect(ajuda.buscar(cheio).tipo).not.toBe("fixa");
    expect(ajuda.buscar("chocolate")).toMatchObject({ tipo: "fixa", nome: "saude_do_pet", urgente: true });
  });

  it("devolve vazio sem texto e não quebra com entrada estranha", () => {
    for (const nada of ["", " ", "a", null, undefined, "?!"]) expect(ajuda.buscar(nada)).toEqual({ tipo: "vazio" });
    for (const estranho of ["<script>alert(1)</script>", "__proto__", "constructor", "😀😀😀", "%%%% ....", "a".repeat(5000)]) {
      expect(["achou", "fixa", "nao_encontrei", "vazio"]).toContain(ajuda.buscar(estranho).tipo);
    }
  });

  it("mostra no máximo 3 dúvidas, da mais parecida para a menos", () => {
    for (const c of casos.consultas) {
      const r = ajuda.buscar(c.q);
      if (r.tipo !== "achou") continue;
      expect(r.ids.length).toBeLessThanOrEqual(3);
      expect(new Set(r.ids).size).toBe(r.ids.length);
      for (const id of r.ids) expect(ajuda.pergunta(id)).toBeTruthy();
    }
  });

  it("marca no título as palavras digitadas", () => {
    expect(destacar("Como troco a foto do pet?", "foto")).toEqual([
      { texto: "Como troco a ", marca: false },
      { texto: "foto", marca: true },
      { texto: " do pet?", marca: false },
    ]);
    expect(destacar("Sem busca", "")).toEqual([{ texto: "Sem busca", marca: false }]);
    expect(destacar("Vacinas do pet", "vacina").some((p) => p.marca && p.texto === "Vacinas")).toBe(true);
  });
});

describe("Atlas: tela atual", () => {
  it("acha a tela pelo caminho", () => {
    expect(telaAtual("/saude", base)).toEqual({ rota: "/saude", nome: "Saúde" });
    expect(telaAtual("/Saude/", base)).toEqual({ rota: "/saude", nome: "Saúde" });
    expect(telaAtual("/", base)?.rota).toBe("/");
    expect(telaAtual("/pets/12/editar", base)?.rota).toBe("/pets/novo");
    expect(telaAtual("/tasks/nova", base)?.rota).toBe("/tasks");
    expect(telaAtual("/perfil/editar", base)?.rota).toBe("/perfil");
    expect(telaAtual("/nao-existe", base)?.rota).toBe("*");
  });

  it("não inventa dúvida para tela que ficou de fora", () => {
    for (const fora of ["/vitrine-pet", "/chat", "/historico-medico", "/saude/vacinas/nova", "/clinica", "/clinica/agenda"]) {
      expect(telaAtual(fora, base), fora).toBeNull();
    }
  });

  it("toda tela da base tem nome e pelo menos 2 dúvidas", () => {
    const rotas = [...new Set(base.perguntas.map((p) => p.rota))];
    for (const rota of rotas) {
      expect(ajuda.daTela(rota).length, rota).toBeGreaterThanOrEqual(2);
      expect(new Set(ajuda.daTela(rota).map((p) => p.tela)).size, rota).toBe(1);
    }
  });
});

describe("Atlas: código sem rede, sem gravação e sem ler o endereço", () => {
  // O teste recebe os arquivos de estilo vazios, então o do Atlas é lido direto do disco.
  const ESTILO = "/src/components/atlas/atlas.css";
  const doAtlas = Object.entries(arquivos)
    .filter(([caminho]) => /^\/src\/(lib|components)\/atlas\//.test(caminho))
    .map(([caminho, texto]) => [caminho, caminho === ESTILO ? readFileSync(`.${ESTILO}`, "utf8") : texto]);

  it("os arquivos do Atlas estão na conferência", () => {
    const nomes = doAtlas.map(([caminho]) => caminho);
    for (const esperado of ["/src/lib/atlas/busca.js", "/src/lib/atlas/telas.js", "/src/components/atlas/AtlasAjuda.jsx", "/src/components/atlas/visibilidade.js", "/src/components/atlas/AtlasDesenho.jsx", ESTILO]) {
      expect(nomes).toContain(esperado);
    }
    for (const [caminho, texto] of doAtlas) expect(texto.length, caminho).toBeGreaterThan(100);
  });

  it("13. sem chamada de rede e sem gravar nada no aparelho", () => {
    const PROIBIDO = [
      /\bfetch\b/,
      /axios/i,
      /XMLHttpRequest/,
      /sendBeacon/,
      /WebSocket/,
      /EventSource/,
      /services\/api/,
      /localStorage/,
      /sessionStorage/,
      /document\.cookie/,
      /indexedDB/,
      /console\./,
      /<img\b|new Image\b|<iframe\b|<script\b|<form\b/,
      /\bhttps?:\/\//,
    ];
    const achados = doAtlas.flatMap(([caminho, texto]) =>
      PROIBIDO.filter((p) => p.test(texto)).map((p) => `${caminho}: ${p}`),
    );
    expect(achados).toEqual([]);
  });

  it("14b. sem HTML montado a partir de texto", () => {
    const achados = doAtlas.filter(([, texto]) => /dangerouslySetInnerHTML|innerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function/.test(texto));
    expect(achados.map(([caminho]) => caminho)).toEqual([]);
  });

  it("16. sem ler nem escrever no endereço da página", () => {
    const achados = doAtlas.filter(([, texto]) =>
      /location\.search|useSearchParams|URLSearchParams|location\.hash|location\.href|window\.location|document\.referrer|history\.(push|replace)State|\.search\b/.test(texto),
    );
    expect(achados.map(([caminho]) => caminho)).toEqual([]);
  });
});
