// Textos e foto da entrada da clínica (entrar, cadastrar, aguardando e recusada).
// Tudo o que aparece escrito nessas telas sai daqui, para trocar em um lugar só.

import fotoCelular from "@/assets/entrada-clinica-celular.webp";
import fotoComputador from "@/assets/entrada-clinica-computador.webp";

// Foto: para trocar, basta mudar estes dois arquivos e o texto alternativo.
// Crédito e cuidados de uso: src/assets/CREDITOS.md.
export const FOTO = {
  celular: fotoCelular,
  computador: fotoComputador,
  alt: "Veterinário de máscara e luvas abraçando um cachorro caramelo",
};

// Os textos que falam da conferência só valem com a conferência ligada no servidor.
// Liga com VITE_CLINICA_CONFERENCIA="sim" na hora de gerar o site.
export const conferenciaLigada = () => import.meta.env.VITE_CLINICA_CONFERENCIA === "sim";

// O perfil público mostra o nome do(a) responsável técnico(a)?
// Com false, saem a frase do campo e a frase igual do aviso de dados.
export const PERFIL_MOSTRA_RESPONSAVEL = true;

// A página da Política de Privacidade ainda não existe no site.
// Quando existir, coloque aqui o endereço dela (exemplo: "/privacidade").
export const ENDERECO_DA_POLITICA = "";

const FRASE_RESPONSAVEL_NO_PERFIL = "O nome aparece no perfil público.";
const FRASE_PERFIL_NO_AVISO = "No perfil público aparecem nome, cidade, telefone e o responsável técnico com CRMV.";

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
    ajuda: "É o registro da pessoa, não o da clínica. Aparece no perfil público.",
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
    ajuda: "Pelo menos 6 caracteres, com letras e números.",
    exemplo: "Crie uma senha",
  },
};

export const AVISO_DE_DADOS = {
  texto: () => ["Usamos estes dados para conferir o cadastro, criar o acesso e mostrar a clínica aos tutores.",
    PERFIL_MOSTRA_RESPONSAVEL ? FRASE_PERFIL_NO_AVISO : ""].filter(Boolean).join(" "),
  politica: "Política de Privacidade",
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
