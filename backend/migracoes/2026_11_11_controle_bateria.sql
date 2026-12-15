-- DD: controle híbrido de bateria; mantém dados anteriores e não recalcula entregas históricas.
-- Execute uma única vez no banco tcc_drones, após backup.
BEGIN;
CREATE TABLE IF NOT EXISTS drone_bateria_movimentos (
    id BIGSERIAL PRIMARY KEY,
    drone_id INTEGER NOT NULL REFERENCES drones(id),
    entrega_id INTEGER NULL REFERENCES entregas(id),
    usuario_id INTEGER NULL REFERENCES usuarios(id),
    tipo VARCHAR(24) NOT NULL CHECK (
        tipo IN ('LEITURA_MANUAL', 'RECARGA', 'CONSUMO_ESTIMADO')
    ),
    bateria_anterior INTEGER NOT NULL CHECK (bateria_anterior BETWEEN 0 AND 100),
    bateria_posterior INTEGER NOT NULL CHECK (bateria_posterior BETWEEN 0 AND 100),
    consumo_estimado_percentual NUMERIC(8,3) NULL,
    consumo_aplicado_percentual INTEGER NULL,
    distancia_total_km NUMERIC(12,3) NULL,
    observacao TEXT,
    criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_consumo_por_entrega
 ON drone_bateria_movimentos(entrega_id)
 WHERE tipo = 'CONSUMO_ESTIMADO';
CREATE INDEX IF NOT EXISTS idx_bateria_drone_data
 ON drone_bateria_movimentos(drone_id, criado_em DESC, id DESC);
COMMIT;
