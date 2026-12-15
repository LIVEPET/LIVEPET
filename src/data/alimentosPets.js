// Cartões do bloco "Fora do pote do seu pet" (início de quem entrou).
// Cada texto foi conferido na página da fonte indicada em 15/12/2026.
// Regra do projeto: sem fonte, não entra. Quando a fonte fala só em "pets" (sem dizer
// cão ou gato), o cartão diz "Pets em geral" em vez de escolher uma espécie.

export const LIDO_EM = "15/12/2026";

export const FONTES = {
  aspcaEvitar: {
    nome: "ASPCA",
    titulo: "People Foods to Avoid Feeding Your Pets",
    url: "https://www.aspca.org/pet-care/aspca-poison-control/people-foods-avoid-feeding-your-pets",
  },
  aspcaSeguros: {
    nome: "ASPCA",
    titulo: "Sharing is Caring: Foods You Can Safely Share with Your Pet",
    url: "https://www.aspca.org/news/sharing-caring-foods-you-can-safely-share-your-pet",
  },
  akcHumanos: {
    nome: "AKC",
    titulo: "Which Human Foods Can Dogs Eat and Which Are Dangerous?",
    url: "https://www.akc.org/expert-advice/nutrition/human-foods-dogs-can-and-cant-eat/",
  },
  akcFrutas: {
    nome: "AKC",
    titulo: "Fruits and Vegetables Dogs Can or Can't Eat",
    url: "https://www.akc.org/expert-advice/nutrition/fruits-vegetables-dogs-can-and-cant-eat/",
  },
  cornellGatos: {
    nome: "Cornell Feline Health Center",
    titulo: "Common Cat Hazards",
    url: "https://www.vet.cornell.edu/departments-centers-and-institutes/cornell-feline-health-center/health-information/feline-health-topics/common-cat-hazards-0",
  },
  petmdGatos: {
    nome: "PetMD",
    titulo: "What Can't Cats Eat? 8 Toxic Foods for Cats",
    url: "https://www.petmd.com/cat/nutrition/toxic-foods-for-cats",
  },
};

// veredito: "nao" (não dar), "cuidado" (pode, com cuidado) ou "aviso" (o que fazer).
const F = FONTES;

export const alimentosPets = [
  {
    id: "chocolate",
    nome: "Chocolate",
    quem: "Cães e gatos",
    veredito: "nao",
    texto:
      "Chocolate tem teobromina e cafeína, estimulantes tóxicos para gatos. A AKC diz que cães nunca devem comer chocolate.",
    fontes: [F.akcHumanos, F.petmdGatos],
  },
  {
    id: "legumes",
    nome: "Cenoura e outros legumes",
    quem: "Pets em geral",
    veredito: "cuidado",
    texto:
      "Cenoura, aipo, brócolis, vagem e couve-flor são bons petiscos. Corte em pedaços pequenos para evitar engasgo e, se cozinhar, sem tempero.",
    fontes: [F.aspcaSeguros],
  },
  {
    id: "cebola-alho",
    nome: "Cebola, alho e parentes",
    quem: "Cães e gatos",
    veredito: "nao",
    texto:
      "Cebola, alho, alho-poró e cebolinha podem danificar os glóbulos vermelhos e causar anemia. Gatos são mais sensíveis, mas cães também correm risco. Cru, cozido ou em pó, todos contam.",
    fontes: [F.aspcaEvitar, F.akcHumanos],
  },
  {
    id: "frutas",
    nome: "Frutas permitidas",
    quem: "Pets em geral",
    veredito: "cuidado",
    texto:
      "Maçã, banana, pepino, abacaxi, melão, mirtilo, morango e kiwi podem ser oferecidos. Corte as frutas duras e tire sementes, miolos, talos e cascas.",
    fontes: [F.aspcaSeguros],
  },
  {
    id: "uva",
    nome: "Uva e uva-passa",
    quem: "Cães e gatos",
    veredito: "nao",
    texto:
      "Podem causar lesão grave nos rins, em cães e em gatos. Se o pet comeu, mesmo pouco, ligue para o veterinário.",
    fontes: [F.akcHumanos, F.petmdGatos],
  },
  {
    id: "melancia",
    nome: "Melancia",
    quem: "Cães",
    veredito: "cuidado",
    texto:
      "A polpa é segura. Tire a casca e as sementes antes, porque podem entupir o intestino.",
    fontes: [F.akcFrutas],
  },
  {
    id: "xilitol",
    nome: "Xilitol",
    quem: "Cães e gatos",
    veredito: "nao",
    texto:
      "Adoçante de chicletes, balas, bolos e pasta de dente. Pode derrubar o açúcar do sangue e machucar o fígado. A Cornell inclui o xilitol entre os itens proibidos para gatos.",
    fontes: [F.aspcaEvitar, F.cornellGatos],
  },
  {
    id: "pasta-amendoim",
    nome: "Pasta de amendoim",
    quem: "Pets em geral",
    veredito: "cuidado",
    texto:
      "Leia o rótulo: alguns produtos levam xilitol, que pode ser letal para cães. Sem xilitol, só um pouco; a AKC sugere uma colher de chá ou menos.",
    fontes: [F.aspcaSeguros, F.akcHumanos],
  },
  {
    id: "macadamia",
    nome: "Noz-macadâmia",
    quem: "Cães",
    veredito: "nao",
    texto:
      "Pode causar fraqueza, falta de coordenação, apatia, vômito, tremores e febre alta em cães. A AKC diz que só cães são conhecidos por adoecer com ela.",
    fontes: [F.aspcaEvitar, F.akcHumanos],
  },
  {
    id: "queijo",
    nome: "Queijo",
    quem: "Pets em geral",
    veredito: "cuidado",
    texto:
      "Um cubinho de vez em quando é um bom petisco. Em excesso, causa desconforto na barriga. A AKC sugere queijos com menos gordura, como cottage ou muçarela parcialmente desnatada.",
    fontes: [F.aspcaSeguros, F.akcHumanos],
  },
  {
    id: "massa-crua",
    nome: "Massa de pão crua",
    quem: "Pets em geral",
    veredito: "nao",
    texto:
      "A massa crua com fermento continua crescendo dentro do pet e forma gás no sistema digestivo. Se comeu, ligue para o veterinário.",
    fontes: [F.aspcaEvitar, F.akcHumanos],
  },
  {
    id: "carne-cozida",
    nome: "Carne cozida",
    quem: "Pets em geral",
    veredito: "cuidado",
    texto:
      "Pedaços pequenos de frango, peru, boi ou porco magros, cozidos, sem osso e sem tempero. Evite frios e bacon, que têm muito sal.",
    fontes: [F.aspcaSeguros],
  },
  {
    id: "cafeina",
    nome: "Café e cafeína",
    quem: "Cães e gatos",
    veredito: "nao",
    texto:
      "Café e cafeína têm metilxantinas, as mesmas substâncias do chocolate, e podem causar vômito, diarreia e ofegação. Para gatos, a PetMD diz que bebidas com muita cafeína são perigosas.",
    fontes: [F.aspcaEvitar, F.petmdGatos],
  },
  {
    id: "ovo",
    nome: "Ovo cozido",
    quem: "Cães",
    veredito: "cuidado",
    texto:
      "Seguro se estiver bem cozido, sem sal, manteiga ou tempero. Clara crua sozinha pode causar falta de biotina, então cozinhe o ovo inteiro.",
    fontes: [F.akcHumanos],
  },
  {
    id: "ossos",
    nome: "Ossos",
    quem: "Cães e gatos",
    veredito: "nao",
    texto:
      "Ossos podem ferir ou entupir o intestino. A AKC diz para nunca dar ossos cozidos de porco ou de aves: eles lascam e viram emergência veterinária.",
    fontes: [F.aspcaEvitar, F.akcHumanos],
  },
  {
    id: "pao",
    nome: "Pão simples e assado",
    quem: "Cães e gatos",
    veredito: "cuidado",
    texto:
      "Uma pequena quantidade de pão simples e bem assado pode, desde que não leve ingredientes tóxicos, como uva-passa. A massa crua, não.",
    fontes: [F.akcHumanos, F.petmdGatos],
  },
  {
    id: "leite",
    nome: "Leite e derivados",
    quem: "Pets em geral",
    veredito: "nao",
    texto:
      "Pets têm pouca lactase, a enzima que digere a lactose. Leite e derivados podem causar diarreia e desconforto digestivo.",
    fontes: [F.aspcaEvitar],
  },
  {
    id: "manga-pessego",
    nome: "Manga e pêssego",
    quem: "Cães",
    veredito: "cuidado",
    texto:
      "A polpa fresca é um petisco para cães. Tire o caroço antes: o da manga tem um pouco de cianeto e pode engasgar.",
    fontes: [F.akcFrutas],
  },
  {
    id: "crus",
    nome: "Carne e ovos crus",
    quem: "Cães e gatos",
    veredito: "nao",
    texto:
      "Carne e ovos crus podem ter bactérias, como Salmonella e E. coli, que fazem mal ao pet e a você. A PetMD diz que produtos animais crus aumentam esse risco para gatos.",
    fontes: [F.aspcaEvitar, F.petmdGatos],
  },
  {
    id: "pipoca",
    nome: "Pipoca estourada no ar",
    quem: "Pets em geral",
    veredito: "cuidado",
    texto:
      "Estourada no ar, evita o excesso de gordura e de sal. Pipoca com manteiga, óleo ou muito sal não entra na conta.",
    fontes: [F.aspcaSeguros],
  },
  {
    id: "cereja-tomate",
    nome: "Cereja e tomate verde",
    quem: "Cães",
    veredito: "nao",
    texto:
      "A planta da cereja tem cianeto e é tóxica, exceto a polpa em volta do caroço. As partes verdes do tomateiro têm solanina; o tomate maduro costuma ser seguro.",
    fontes: [F.akcFrutas],
  },
  {
    id: "sal",
    nome: "Comida muito salgada",
    quem: "Pets em geral",
    veredito: "nao",
    texto:
      "O excesso de sal aumenta a sede e o xixi e, às vezes, desequilibra os sais do sangue.",
    fontes: [F.aspcaEvitar],
  },
  {
    id: "nozes",
    nome: "Amêndoa, noz-pecã e noz",
    quem: "Pets em geral",
    veredito: "nao",
    texto:
      "Têm muito óleo e gordura, que podem causar vômito, diarreia e, em alguns pets, pancreatite.",
    fontes: [F.aspcaEvitar],
  },
  {
    id: "petisco",
    nome: "Petisco não é refeição",
    quem: "Pets em geral",
    veredito: "cuidado",
    texto:
      "A ASPCA diz que petiscos devem ser no máximo 5% das calorias do dia. Comida nova em excesso pode dar desconforto digestivo.",
    fontes: [F.aspcaSeguros],
  },
  {
    id: "comeu",
    nome: "O pet comeu algo da lista?",
    quem: "Cães e gatos",
    veredito: "aviso",
    texto:
      "Ligue para o veterinário na hora, ou para uma clínica de emergência. Não provoque vômito, a menos que o veterinário mande.",
    fontes: [F.cornellGatos],
  },
];

export const VEREDITOS = {
  nao: "Não dar",
  cuidado: "Pode, com cuidado",
  aviso: "Importante",
};
