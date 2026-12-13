-- ==============================================================================
-- Entrada com Google: coluna users.google_sub e índice único (PostgreSQL)
-- ==============================================================================
-- O servidor faz estes mesmos passos sozinho ao iniciar. Este arquivo serve para
-- aplicar ou conferir à mão, e para voltar atrás. Faça uma cópia do banco antes.
-- Pode ser executado mais de uma vez sem efeito colateral.

-- 1. Aplicar
ALTER TABLE users ADD COLUMN IF NOT EXISTS google_sub VARCHAR(64);
CREATE UNIQUE INDEX IF NOT EXISTS ux_users_google_sub ON users (google_sub);

-- 2. Conferir (cada consulta deve devolver 1 linha)
SELECT column_name, data_type, is_nullable
  FROM information_schema.columns
 WHERE table_name = 'users' AND column_name = 'google_sub';
SELECT indexname, indexdef
  FROM pg_indexes
 WHERE tablename = 'users' AND indexname = 'ux_users_google_sub';

-- 3. Voltar atrás (só depois de desligar a entrada com Google e voltar o código)
-- Contas criadas pelo Google ficam sem ter como entrar até receberem uma senha.
-- DROP INDEX IF EXISTS ux_users_google_sub;
-- ALTER TABLE users DROP COLUMN IF EXISTS google_sub;
