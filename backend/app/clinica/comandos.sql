-- Conferência de clínicas: comandos para o editor SQL do banco.
-- Troque o 0 pelo "id" e o 1 pela "versao" que a lista mostrar. Sem trocar, nada muda.
-- Decisão feita por aqui não envia e-mail.

-- listar: quem está aguardando (não muda nada)
SELECT c.id, f.versao, c.nome, f.responsavel_nome, c.crmv, c.cnpj, f.sem_cnpj,
       f.cidade, f.uf, c.telefone, c.email, f.sinal_cnpj, f.enviado_em
FROM clinica_conferencias f
JOIN clinics c ON c.id = f.clinic_id
WHERE f.situacao = 'aguardando'
ORDER BY f.enviado_em;

-- aprovar
UPDATE clinica_conferencias
SET situacao = 'aprovada', motivo = NULL, decidido_em = CURRENT_TIMESTAMP
WHERE clinic_id = 0 AND versao = 1 AND situacao = 'aguardando';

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

-- desfazer: volta uma decisão para a fila (o painel trava de novo)
UPDATE clinica_conferencias
SET situacao = 'aguardando', motivo = NULL, decidido_em = NULL
WHERE clinic_id = 0 AND situacao IN ('aprovada', 'recusada');
