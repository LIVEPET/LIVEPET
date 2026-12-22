// Textos e foto da entrada da clínica (entrar, cadastrar, aguardando e recusada).
// Tudo o que aparece escrito nessas telas sai daqui, para trocar em um lugar só.

import fotoCelular from "@/assets/entrada-clinica-celular.webp";
import fotoComputador from "@/assets/entrada-clinica-computador.webp";

// Foto: para trocar, basta mudar estes dois arquivos e o texto alternativo.
// Crédito e cuidados de uso: src/assets/CREDITOS.md.
export const FOTO = {
  celular: fotoCelular,
  computador: fotoComputador,
  alt: "Pessoa de máscara e luvas abraçando um cachorro caramelo",
};

// A conferência do cadastro nasce ligada, igual ao servidor.
// Só VITE_CLINICA_CONFERENCIA="nao", na hora de gerar o site, desliga os textos dela.
export const conferenciaLigada = () => import.meta.env.VITE_CLINICA_CONFERENCIA !== "nao";

// Consulta automática do CNPJ em serviço externo: esta linha precisa combinar com o padrão do servidor.
export const CONSULTA_DE_CNPJ_LIGADA = false;

// Quem responde pelos dados e o contato de privacidade (a dona ainda vai informar).
// Com um dos dois vazio, o bloco "Como usamos seus dados" não aparece
// e o aviso usa a frase da consulta desligada.
export const RESPONSAVEL_PELOS_DADOS = "";
export const CONTATO_DE_PRIVACIDADE = "";

// O perfil público mostra o nome do(a) responsável técnico(a)?
// Com false, saem as frases dos campos (nome e CRMV) e a frase igual do aviso de dados.
export const PERFIL_MOSTRA_RESPONSAVEL = true;

// A página da Política de Privacidade ainda não existe no site.
// Quando existir, coloque aqui o endereço dela (exemplo: "/privacidade").
export const ENDERECO_DA_POLITICA = "";

const FRASE_RESPONSAVEL_NO_PERFIL = "O nome aparece no perfil público.";
const FRASE_CRMV_NO_PERFIL = "Aparece no perfil público.";
const FRASE_PERFIL_NO_AVISO = "No perfil público aparecem nome, cidade, telefone e o responsável técnico com CRMV.";

// Texto de preencher nunca vai para a tela: vazio ou com marca de pendência conta como não informado.
const informado = (valor) => {
  const texto = String(valor ?? "").trim();
  return texto !== "" && !/[[\]]|confirmar|preencher/i.test(texto);
};

// Decide o que o aviso de dados e o bloco "Como usamos seus dados" mostram.
// As opções só existem para os testes; a tela usa os valores deste arquivo.
const situacaoDosDados = (opcoes = {}) => {
  const {
    conferencia = conferenciaLigada(),
    consulta = CONSULTA_DE_CNPJ_LIGADA,
    responsavel = RESPONSAVEL_PELOS_DADOS,
    contato = CONTATO_DE_PRIVACIDADE,
    perfil = PERFIL_MOSTRA_RESPONSAVEL,
  } = opcoes;
  const temBloco = informado(responsavel) && informado(contato);
  return {
    conferencia,
    perfil,
    temBloco,
    consulta: Boolean(conferencia && consulta && temBloco),
    responsavel: String(responsavel ?? "").trim(),
    contato: String(contato ?? "").trim(),
  };
};

export const TOPO = {
  rotuloDaChave: "Escolha a sua área",
  tutor: "Sou tutor",
  clinica: "Sou clínica",
  tutorAjuda: "Cuida de um pet em casa? Entre como tutor.",
  voltarAoSite: "Voltar ao site",
};

export const PAINEL = {
  titulo: "O painel feito para clínicas veterinárias",
  frase: "Organize atendimentos e prontuários e fale com tutores pelo WhatsApp.",
};

export const ABAS = { rotulo: "Entrar ou cadastrar", entrar: "Entrar", cadastrar: "Cadastrar" };

export const ENTRAR = {
  tituloDaPagina: "Entrar na área da clínica | Live Pet",
  titulo: "Que bom ver sua clínica por aqui",
  apoio: "Entre com o e-mail e a senha do cadastro da clínica.",
  email: "E-mail da clínica",
  emailExemplo: "clinica@email.com",
  senha: "Senha",
  senhaExemplo: "Digite sua senha",
  botao: "Entrar no painel",
  enviando: "Entrando...",
  semCadastro: "Ainda não tem cadastro?",
  cadastrar: "Cadastrar minha clínica",
  erroDeAcesso: "E-mail ou senha não conferem. Tente de novo.",
  liberado: (nome) => `Painel da ${nome || "clínica"} liberado.`,
};

export const PASSOS = ["Sua clínica", "Responsável técnico", "Seu acesso"];

export const CADASTRO = {
  tituloDaPagina: "Cadastro da clínica | Live Pet",
  titulo: "Vamos conhecer sua clínica",
  apoio: () => (conferenciaLigada()
    ? "São três passos curtos. Antes de abrir o painel, uma pessoa confere o cadastro."
    : "São três passos curtos."),
  passoDe: (numero, nomes = PASSOS) => `Passo ${numero} de ${nomes.length}: ${nomes[numero - 1]}`,
  voltar: "Voltar",
  continuar: "Continuar",
  enviar: () => (conferenciaLigada() ? "Enviar para conferência" : "Criar cadastro"),
  enviando: "Enviando...",
  enviado: "Cadastro enviado.",
};

export const CAMPOS = {
  nome: {
    rotulo: "Nome da clínica ou consultório",
    ajuda: "Escreva como os tutores conhecem vocês.",
    exemplo: "Exemplo: Clínica Patinhas",
  },
  atende: {
    rotulo: "Como você atende?",
    comCnpj: "Tenho CNPJ",
    semCnpj: "Sou pessoa física, sem CNPJ",
    ajuda: "Consultório de pessoa física também vale.",
  },
  cnpj: {
    rotulo: "CNPJ",
    ajuda: "São 14 posições. CNPJs novos podem ter letras.",
    exemplo: "12.ABC.345/01DE-35",
  },
  cidade: {
    rotulo: "Cidade e estado",
    ajuda: "Para o tutor saber onde vocês ficam.",
    exemplo: "Cidade",
    cidadeParaLeitor: "Cidade",
    ufParaLeitor: "Estado",
    ufVazio: "UF",
  },
  telefone: {
    rotulo: "Telefone / WhatsApp",
    ajuda: "Com DDD. Aparece no perfil público para o tutor falar com vocês.",
    exemplo: "(00) 00000-0000",
  },
  responsavel: {
    rotulo: "Nome do(a) responsável técnico(a)",
    ajuda: () => ["Quem responde tecnicamente pela clínica.", PERFIL_MOSTRA_RESPONSAVEL ? FRASE_RESPONSAVEL_NO_PERFIL : ""]
      .filter(Boolean).join(" "),
    exemplo: "Nome completo",
  },
  crmv: {
    rotulo: "CRMV do(a) responsável (estado e número)",
    ajuda: (noPerfil = PERFIL_MOSTRA_RESPONSAVEL) => ["É o registro da pessoa, não o da clínica.", noPerfil ? FRASE_CRMV_NO_PERFIL : ""]
      .filter(Boolean).join(" "),
    ufParaLeitor: "Estado do CRMV",
    numeroParaLeitor: "Número do CRMV",
    ufVazio: "UF",
    exemplo: "12345",
  },
  email: {
    rotulo: "E-mail da clínica",
    ajuda: (avisaPorEmail) => (avisaPorEmail ? "Serve para entrar e para receber o resultado." : "Serve para entrar."),
    exemplo: "clinica@email.com",
  },
  senha: {
    rotulo: "Crie uma senha",
    exemplo: "Crie uma senha",
  },
};

// Campo de senha: botão de mostrar, aviso de Caps Lock e regras marcadas ao digitar.
// As regras são as que o servidor cobra no cadastro; a ordem aqui é a da tela.
export const SENHA = {
  mostrar: "Mostrar senha",
  esconder: "Esconder senha",
  ficouVisivel: "Senha visível.",
  ficouEscondida: "Senha escondida.",
  capsLock: "Caps Lock ligado: as letras saem em maiúsculas.",
  regrasTitulo: "A senha precisa ter:",
  regras: [
    { chave: "tamanho", texto: "Pelo menos 6 caracteres" },
    { chave: "letra", texto: "Pelo menos uma letra (sem acento)" },
    { chave: "numero", texto: "Pelo menos um número" },
  ],
  cumprida: "(cumprida)",
  falta: "(falta)",
  contagem: (feitas, total) => `${feitas} de ${total} regras da senha cumpridas.`,
};

// Aviso acima do botão de enviar: três versões (consulta ligada, consulta desligada, conferência desligada).
export const AVISO_DE_DADOS = {
  texto: (opcoes) => {
    const s = situacaoDosDados(opcoes);
    return [
      s.conferencia
        ? "Usamos estes dados para conferir o cadastro, criar o acesso e mostrar a clínica aos tutores."
        : "Usamos estes dados para criar o acesso e mostrar a clínica aos tutores.",
      s.consulta
        ? "Se você informar um CNPJ, enviamos só esse número a um serviço externo de dados públicos (OpenCNPJ ou, se ele não responder, BrasilAPI, que consulta o Minha Receita). Esses serviços não são da Receita Federal e podem processar a consulta fora do Brasil. Quem aprova o cadastro é uma pessoa."
        : "",
      s.perfil ? FRASE_PERFIL_NO_AVISO : "",
    ].filter(Boolean).join(" ");
  },
  politica: "Política de Privacidade",
};

// Bloco que abre na própria tela, logo abaixo do aviso.
// Sem quem responde pelos dados e sem contato, linhas() devolve vazio e o bloco não aparece.
export const COMO_USAMOS = {
  titulo: "Como usamos seus dados",
  linhas: (opcoes) => {
    const s = situacaoDosDados(opcoes);
    if (!s.temBloco) return [];
    return [
      { rotulo: "Quem responde pelos dados", texto: s.responsavel },
      { rotulo: "Contato", texto: s.contato },
      {
        rotulo: "Para quê",
        texto: s.conferencia
          ? "conferir o cadastro, criar o acesso e mostrar a clínica aos tutores."
          : "criar o acesso e mostrar a clínica aos tutores.",
      },
      s.consulta
        ? {
          rotulo: "Consulta externa",
          texto: "só o CNPJ vai para o OpenCNPJ ou a BrasilAPI (que consulta o Minha Receita). Nome, e-mail, telefone, CRMV e senha não vão para esses serviços. Eles podem processar a consulta fora do Brasil.",
        }
        : null,
      {
        rotulo: "Compartilhamento",
        texto: "empresas que hospedam o site e o banco de dados também tratam os dados para o LivePet funcionar.",
      },
      {
        rotulo: "Por quanto tempo",
        texto: "os dados ficam guardados enquanto o cadastro existir, inclusive se for recusado. Você pode pedir a exclusão.",
      },
      {
        rotulo: "Seus direitos (LGPD, art. 18)",
        texto: "confirmar se tratamos seus dados, ver, corrigir, pedir anonimização, bloqueio ou exclusão, pedir portabilidade, saber com quem compartilhamos, se opor nos casos da lei e reclamar à ANPD.",
      },
    ].filter(Boolean);
  },
};

export const ERROS = {
  faltaCampo: "Falta preencher este campo.",
  faltaCnpj: "Informe o CNPJ ou escolha \"Sou pessoa física, sem CNPJ\".",
  cnpj: "Esse CNPJ não fechou. Confira as 14 posições, inclusive as letras, se houver.",
  crmvUf: "Escolha o estado do CRMV.",
  crmvNumero: "Digite só o número do CRMV. Exemplo: estado SP, número 12345.",
  senha: "Use pelo menos 6 caracteres, com letras e números.",
  muitasTentativas: "Muitas tentativas seguidas. Espere um pouco e tente de novo.",
  // Avisos de conexão: sem prazo e sem promessa.
  semInternet: "Sem internet no momento. O que você digitou continua aqui. Tente de novo quando a conexão voltar.",
  servidor: "Não foi possível falar com o servidor agora. O que você digitou continua aqui. Tente de novo.",
  demora: "O servidor está demorando para responder. Pode esperar: o que você digitou continua aqui.",
  camposRecusados: "Alguns dados não passaram. Confira os campos marcados.",
  respostaInvalida: "A resposta do servidor veio incompleta. Tente de novo.",
  confira: "Confira este campo.",
  sessaoAcabou: "A sessão terminou. Entre de novo para continuar.",
};

export const ESPERA = {
  tituloDaPagina: "Cadastro em conferência | Live Pet",
  titulo: "Cadastro enviado. Agora ele está aguardando a conferência.",
  texto: (avisaPorEmail) => (avisaPorEmail
    ? "Uma pessoa vai conferir os dados. O resultado vai para o e-mail do cadastro. Você também pode voltar e entrar para ver."
    : "Uma pessoa vai conferir os dados. Para ver o resultado, volte aqui e entre com o e-mail e a senha do cadastro. Este aviso não chega por e-mail."),
  verDados: "Ver meus dados",
  esconderDados: "Esconder meus dados",
  verDeNovo: "Ver a situação de novo",
  vendo: "Vendo a situação...",
  sair: "Sair",
  continua: "Vimos agora: o cadastro continua aguardando a conferência.",
  semResposta: "Não deu para ver a situação agora. Tente de novo.",
  carregando: "Abrindo o cadastro da clínica...",
  abrindo: "Abrindo o painel...",
  tentarDeNovo: "Tentar novamente",
  dados: {
    titulo: "Dados enviados",
    nome: "Clínica",
    cnpj: "CNPJ",
    semCnpj: "Pessoa física, sem CNPJ",
    cidade: "Cidade e estado",
    responsavel: "Responsável técnico(a)",
    crmv: "CRMV",
    telefone: "Telefone / WhatsApp",
    email: "E-mail",
    vazio: "Não informado",
  },
};

export const RECUSA = {
  tituloDaPagina: "Ajuste no cadastro | Live Pet",
  titulo: "Precisamos de um ajuste no cadastro",
  motivo: "Motivo:",
  texto: "Corrija o que for preciso e envie de novo. O cadastro volta para a conferência.",
  botao: "Corrigir e enviar de novo",
  enviar: "Enviar para conferência",
};
