-- Aplicar somente uma vez no banco tcc_drones (pgAdmin). Não exclui dados históricos.
BEGIN;
ALTER TABLE pacientes ADD COLUMN IF NOT EXISTS localizacao_metodo VARCHAR(40);
ALTER TABLE pacientes ADD COLUMN IF NOT EXISTS localizacao_confirmada_em TIMESTAMP;
ALTER TABLE pacientes ADD COLUMN IF NOT EXISTS localizacao_justificativa TEXT;
CREATE TABLE IF NOT EXISTS historico_aprovacoes (
 id BIGSERIAL PRIMARY KEY,
 agendamento_id INTEGER NOT NULL REFERENCES agendamentos(id) ON DELETE CASCADE,
 usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
 papel VARCHAR(20) NOT NULL CHECK (papel IN ('OPERADOR','PACIENTE')),
 acao VARCHAR(50) NOT NULL,
 detalhes TEXT,
 criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_aprovacoes_agendamento ON historico_aprovacoes(agendamento_id, criado_em DESC);
COMMIT;
