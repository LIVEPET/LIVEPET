// Textos da exclusão de conta, num só lugar: a seção do perfil, a janela de 3 passos e a despedida.
// Trechos entre ** ** aparecem em negrito na tela.

/** Palavra que a pessoa digita para liberar a exclusão. O servidor exige a mesma. */
export const PALAVRA = "EXCLUIR";

export const TEXTOS_EXCLUSAO = {
  secao: {
    titulo: "Excluir conta",
    texto: "Apaga sua conta e os dados dela do LivePet.",
  },

  // Antes do passo 1, só para quem entrou há mais de 10 minutos. A frase é a mesma do servidor.
  entrarDeNovo: {
    titulo: "Entre de novo",
    texto: "Por segurança, entre de novo para excluir a conta.",
    depois: "Depois de entrar, você volta para esta tela.",
    entrar: "Entrar de novo",
    voltar: "Voltar",
  },

  passo1: {
    titulo: "Excluir sua conta?",
    apaga:
      "Isso apaga a sua conta e tudo que está nela: seus pets, vacinas e registros que você consulta, contatos de apoio, fotos do álbum, anúncios, MatchPet, pedidos e depoimento.",
    fica:
      "**O que não some:** os atendimentos que uma clínica registrou. Eles ficam com a clínica, que precisa guardá-los. Podem ter o seu nome e telefone, como a clínica digitou.",
    pedido: `Para continuar, digite **${PALAVRA}** no campo abaixo.`,
    campo: `Digite ${PALAVRA}`,
    erro: `Digite a palavra ${PALAVRA}, em letras maiúsculas.`,
    continuar: "Continuar",
    voltar: "Voltar",
  },

  passo2: {
    titulo: "Confirme a exclusão",
    contaDe: "Você está excluindo a conta de",
    qr: "O link e o QR code dos seus pets vão parar de funcionar. Se você imprimiu o QR code para uma coleira ou plaquinha, ele deixa de abrir a página do pet.",
    // Só aparece quando a entrada com Google está ligada no site.
    google:
      "Se você entrou com o Google: sua conta do Google **não** é excluída. Para tirar o LivePet dos apps com acesso à sua conta Google, abra a página de gerenciamento de conexões da sua conta Google.",
    confirmar: "Confirmar",
    voltar: "Voltar",
  },

  passo3: {
    titulo: "Última chance",
    aviso: "Sua conta será **excluída para sempre**. **Não dá para desfazer.**",
    saida: "Se mudar de ideia, toque em **Não excluir**.",
    excluir: "Excluir minha conta para sempre",
    manter: "Não excluir",
    enviando: "Excluindo a conta...",
  },

  erroRede: "Não foi possível confirmar a exclusão. Confira a internet e tente de novo.",
  erroSessao: "Sua sessão terminou. Entre de novo para continuar.",

  despedida: {
    titulo: "Sua conta foi excluída",
    pronto: "Pronto. Seus dados saíram do LivePet.",
    // O mesmo prazo da Política de Privacidade (seção 8, linha "Cópias de segurança").
    copias:
      "Cópias de segurança guardam o que foi excluído por até **30 dias**, só para recuperar o site depois de um problema, e depois são apagadas.",
    clinicas: "Os atendimentos registrados por clínicas continuam com as clínicas.",
    voltar: "Se quiser voltar um dia, é só criar uma conta nova. Ela começa vazia: nada do que foi excluído volta.",
    // Só quando a entrada com Google está ligada no site.
    voltarComGoogle:
      "Se quiser voltar um dia, é só criar uma conta nova, inclusive com o Google. Ela começa vazia: nada do que foi excluído volta.",
    botao: "Ir para o início",
  },
};

/** Separa o texto nos trechos comuns e nos trechos entre ** **. */
export const trechos = (texto) =>
  String(texto)
    .split("**")
    .map((parte, i) => ({ texto: parte, forte: i % 2 === 1 }))
    .filter((parte) => parte.texto !== "");
