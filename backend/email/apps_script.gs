/**
 * Envio dos e-mails do LivePet pelo Gmail do projeto.
 *
 * Como ligar (uma vez só):
 * 1. Em https://script.google.com, com a conta Gmail do LivePet, crie um projeto e cole este arquivo.
 * 2. Em Configurações do projeto > Propriedades do script, crie TOKEN com uma senha longa e aleatória.
 * 3. Implantar > Nova implantação > App da Web. Executar como: eu. Quem pode acessar: qualquer pessoa.
 * 4. No Render (serviço da API), crie as variáveis EMAIL_WEBHOOK_URL (endereço do app da Web)
 *    e EMAIL_WEBHOOK_TOKEN (o mesmo valor de TOKEN).
 */
function doPost(e) {
  var token = PropertiesService.getScriptProperties().getProperty("TOKEN");
  var dados = JSON.parse(e.postData.contents);
  if (!token || dados.token !== token) return resposta(false);
  MailApp.sendEmail({
    to: dados.para,
    subject: dados.assunto,
    body: dados.texto,
    htmlBody: dados.html,
    name: "LivePet",
  });
  return resposta(true);
}

function resposta(ok) {
  return ContentService.createTextOutput(JSON.stringify({ ok: ok })).setMimeType(
    ContentService.MimeType.JSON
  );
}
