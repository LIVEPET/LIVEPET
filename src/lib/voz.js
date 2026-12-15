// Voz no navegador: ler a tela (SpeechSynthesis) e ouvir comandos (SpeechRecognition).
// Nada é gravado nem enviado ao servidor do LivePet.

const janela = () => (typeof window === "undefined" ? {} : window);

export const podeLer = () => Boolean(janela().speechSynthesis && janela().SpeechSynthesisUtterance);

const Reconhecimento = () => janela().SpeechRecognition || janela().webkitSpeechRecognition;
export const podeOuvirComandos = () => Boolean(Reconhecimento());

// Alguns navegadores cortam falas longas; por isso o texto vai em pedaços.
export const emPedacos = (texto, limite = 180) => {
  const pedacos = [];
  let atual = "";
  for (const palavra of texto.split(/\s+/).filter(Boolean)) {
    if (atual && atual.length + palavra.length + 1 > limite) {
      pedacos.push(atual);
      atual = "";
    }
    atual = atual ? `${atual} ${palavra}` : palavra;
    if (/[.!?]$/.test(palavra) && atual.length > 60) {
      pedacos.push(atual);
      atual = "";
    }
  }
  if (atual) pedacos.push(atual);
  return pedacos;
};

export const pararLeitura = () => janela().speechSynthesis?.cancel();

export const falar = (texto, { aoTerminar } = {}) => {
  if (!podeLer()) return false;
  const { speechSynthesis, SpeechSynthesisUtterance } = window;
  speechSynthesis.cancel();
  const pedacos = emPedacos(texto);
  const vozPtBr = speechSynthesis.getVoices?.().find((v) => v.lang?.replace("_", "-") === "pt-BR");
  pedacos.forEach((pedaco, i) => {
    const fala = new SpeechSynthesisUtterance(pedaco);
    fala.lang = "pt-BR";
    if (vozPtBr) fala.voice = vozPtBr;
    if (i === pedacos.length - 1 && aoTerminar) {
      fala.onend = aoTerminar;
      fala.onerror = aoTerminar;
    }
    speechSynthesis.speak(fala);
  });
  return true;
};

const escondido = (el) =>
  el.matches('[aria-hidden="true"], [hidden], script, style, noscript, svg, .sr-somente-tela') ||
  (typeof window !== "undefined" &&
    (() => {
      const estilo = window.getComputedStyle(el);
      return estilo.display === "none" || estilo.visibility === "hidden";
    })());

const SENHA_OU_OCULTO = ["password", "hidden"];

// O que a pessoa "vê" na tela, na ordem em que aparece. Senhas nunca são lidas.
export const textoDaTela = (raiz) => {
  const inicio = raiz || document.querySelector('[role="dialog"]:not([data-acessibilidade])') ||
    document.querySelector("main") || document.body;
  const partes = [];
  const andar = (no) => {
    if (no.nodeType === 3) {
      const texto = no.textContent.replace(/\s+/g, " ").trim();
      if (texto) partes.push(texto);
      return;
    }
    if (no.nodeType !== 1 || escondido(no)) return;
    const tag = no.tagName;
    if (tag === "IMG") {
      if (no.alt) partes.push(`Imagem: ${no.alt}.`);
      return;
    }
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
      if (SENHA_OU_OCULTO.includes(no.type)) return;
      const nome = no.labels?.[0]?.textContent || no.getAttribute("aria-label") || no.placeholder;
      if (nome && !no.labels?.[0]) partes.push(`Campo ${nome}.`);
      return;
    }
    const rotulo = no.getAttribute("aria-label");
    if (rotulo && (tag === "BUTTON" || tag === "A")) {
      partes.push(`${rotulo}.`);
      return;
    }
    no.childNodes.forEach(andar);
    if (/^(H[1-6]|P|LI|BUTTON|A|LABEL|DT|DD|TR)$/.test(tag) && partes.length) {
      const ultimo = partes[partes.length - 1];
      if (!/[.!?:;,]$/.test(ultimo)) partes[partes.length - 1] = `${ultimo}.`;
    }
  };
  andar(inicio);
  return partes.join(" ");
};

const limpar = (frase) =>
  frase
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

// A ordem importa: os comandos mais específicos vêm antes.
export const COMANDOS = [
  { diga: "parar", acao: "parar", ouve: /\b(parar|pare|silencio|chega)\b/ },
  { diga: "ler a tela", acao: "ler", ouve: /\b(ler|leia|leitura|ouvir)\b/ },
  { diga: "tema escuro", acao: "tema", valor: "dark", ouve: /\b(escuro|noturno)\b/ },
  { diga: "tema claro", acao: "tema", valor: "light", ouve: /\bclaro\b/ },
  { diga: "voltar", acao: "voltar", ouve: /\b(voltar|volte)\b/ },
  { diga: "descer", acao: "rolar", valor: 1, ouve: /\b(descer|desca|abaixo)\b/ },
  { diga: "subir", acao: "rolar", valor: -1, ouve: /\b(subir|suba|acima)\b/ },
  { diga: "ajuda", acao: "ajuda", ouve: /\b(ajuda|comandos)\b/ },
  { diga: "adicionar pet", acao: "ir", valor: "/pets/novo", nome: "Adicionar pet", ouve: /\b(adicionar|novo|cadastrar) (um |meu )?pet\b/ },
  { diga: "meus pets", acao: "ir", valor: "/pets", nome: "Meus pets", ouve: /\bpets\b|\bmeu pet\b/ },
  { diga: "tarefas", acao: "ir", valor: "/tasks", nome: "Tarefas", ouve: /\btarefas?\b/ },
  { diga: "saúde", acao: "ir", valor: "/saude", nome: "Saúde", ouve: /\b(saude|historico|vacinas?)\b/ },
  { diga: "pedigree", acao: "ir", valor: "/pedigree", nome: "Pedigree", ouve: /\b(pedigree|pedigri|pedigre)\b/ },
  { diga: "cartão", acao: "ir", valor: "/cartao", nome: "Cartão do pet", ouve: /\bcartao\b/ },
  { diga: "parcerias", acao: "ir", valor: "/parcerias", nome: "Parcerias", ouve: /\bparceri(a|as)\b/ },
  { diga: "perfil", acao: "ir", valor: "/perfil", nome: "Meu perfil", ouve: /\bperfil\b/ },
  { diga: "entrar", acao: "ir", valor: "/login", nome: "Entrar", ouve: /\b(entrar|login)\b/ },
  { diga: "início", acao: "ir", valor: "/", nome: "Início", ouve: /\b(inicio|pagina inicial|home)\b/ },
];

export const interpretar = (frase) => {
  const texto = limpar(frase || "");
  return COMANDOS.find((c) => c.ouve.test(texto)) || null;
};

// Ouve uma única frase (o microfone não fica ligado o tempo todo).
export const ouvirUmComando = ({ aoEntender, aoErro, aoTerminar }) => {
  const Classe = Reconhecimento();
  if (!Classe) return null;
  const ouvinte = new Classe();
  ouvinte.lang = "pt-BR";
  ouvinte.interimResults = false;
  ouvinte.maxAlternatives = 1;
  ouvinte.onresult = (evento) => aoEntender(evento.results[0][0].transcript);
  ouvinte.onerror = (evento) => aoErro?.(evento.error);
  ouvinte.onend = () => aoTerminar?.();
  ouvinte.start();
  return ouvinte;
};
