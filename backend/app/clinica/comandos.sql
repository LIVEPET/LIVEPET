-- Conferência de clínicas: comandos para o editor SQL do banco.
-- Troque o 0 pelo "id" e o 1 pela "versao" que a lista mostrar. Sem trocar, nada muda.
-- Decisão feita por aqui não envia e-mail.
--
-- Antes de aprovar:
-- 1. Abrir https://app.cfmv.gov.br/paginas/busca e procurar o profissional.
-- 2. Comparar número, UF, nome e situação do CRMV com o cadastro.
-- 3. Conferir o CNPJ na Receita (nome e situação): https://solucoes.receita.fazenda.gov.br/Servicos/cnpjreva/cnpjreva_solicitacao.asp
-- 4. Conferir o registro do estabelecimento na consulta de empresas do conselho.
-- 5. Na dúvida, não aprovar.
--
-- No lugar dos passos 3 e 4, para quem não tem CNPJ (coluna sem_cnpj):
--    Sem CNPJ: pular a Receita e procurar o registro do consultório na consulta de empresas do conselho.

-- listar: quem está aguardando (não muda nada)
-- A coluna sinal_cnpj vem de serviço gratuito e não oficial, não substitui a conferência.
-- Nela aparecem a fonte e a data da base (base_atualizada_em).
SELECT c.id, f.versao, c.nome, f.responsavel_nome, c.crmv, c.cnpj, f.sem_cnpj,
       f.cidade, f.uf, c.telefone, c.email, f.sinal_cnpj, f.enviado_em
FROM clinica_conferencias f
JOIN clinics c ON c.id = f.clinic_id
WHERE f.situacao = 'aguardando'
ORDER BY f.enviado_em;

-- aprovar: troque também 'CRMV-XX 00000' pelo CRMV que você viu no site do CFMV.
-- Se for diferente do cadastro, ou se ficar o exemplo, nada muda.
UPDATE clinica_conferencias
SET situacao = 'aprovada', motivo = NULL, decidido_em = CURRENT_TIMESTAMP,
    crmv_conferido_em = CURRENT_TIMESTAMP
WHERE clinic_id = 0 AND versao = 1 AND situacao = 'aguardando'
  AND EXISTS (
    SELECT 1 FROM clinics c
    WHERE c.id = clinica_conferencias.clinic_id
      AND UPPER(REPLACE(REPLACE(c.crmv, ' ', ''), '-', ''))
        = UPPER(REPLACE(REPLACE('CRMV-XX 00000', ' ', ''), '-', ''))
  );

-- recusar (a clínica lê o motivo)
UPDATE clinica_conferencias
SET situacao = 'recusada', motivo = 'Escreva aqui o motivo.', decidido_em = CURRENT_TIMESTAMP
WHERE clinic_id = 0 AND versao = 1 AND situacao = 'aguardando';

-- mudaram: quem trocou CNPJ ou CRMV depois de aprovada (não muda nada)
SELECT c.id, c.nome, c.crmv, c.cnpj, f.mudou_depois_em
FROM clinica_conferencias f
JOIN clinics c ON c.id = f.clinic_id
WHERE f.mudou_depois_em IS NOT NULL
ORDER BY f.mudou_depois_em;

-- conferido: tira da lista de quem mudou
UPDATE clinica_conferencias SET mudou_depois_em = NULL WHERE clinic_id = 0;

-- desfazer: volta uma decisão para a fila (o painel trava de novo).
-- A versão sobe: para decidir outra vez, use a que o listar mostrar.
UPDATE clinica_conferencias
SET situacao = 'aguardando', motivo = NULL, decidido_em = NULL, crmv_conferido_em = NULL,
    versao = versao + 1
WHERE clinic_id = 0 AND situacao IN ('aprovada', 'recusada');
