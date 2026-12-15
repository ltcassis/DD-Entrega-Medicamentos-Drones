-- SOMENTE PARA UM BANCO tcc_drones NOVO/VÁZIO, SEM DADOS.
-- NÃO execute este arquivo no banco existente que já utiliza o DD.
-- Para banco existente, use apenas as migrações de 2026-11-09 e 2026-11-11.
BEGIN;

CREATE TABLE usuarios (
  id SERIAL PRIMARY KEY,
  nome VARCHAR(180) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  senha TEXT NOT NULL,
  tipo_usuario VARCHAR(20) NOT NULL CHECK (tipo_usuario IN ('PACIENTE', 'OPERADOR')),
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE pacientes (
  id SERIAL PRIMARY KEY,
  usuario_id INTEGER NOT NULL UNIQUE REFERENCES usuarios(id),
  cpf VARCHAR(20) NOT NULL UNIQUE,
  telefone VARCHAR(40),
  logradouro VARCHAR(250) NOT NULL,
  numero VARCHAR(30) NOT NULL,
  complemento TEXT,
  bairro VARCHAR(150) NOT NULL,
  cidade VARCHAR(120) NOT NULL,
  estado VARCHAR(2) NOT NULL,
  cep VARCHAR(12) NOT NULL,
  latitude NUMERIC(12,8),
  longitude NUMERIC(12,8),
  mobilidade_reduzida BOOLEAN NOT NULL DEFAULT FALSE,
  observacoes TEXT,
  ativo BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE medicamentos (
  id SERIAL PRIMARY KEY,
  nome VARCHAR(250) NOT NULL,
  principio_ativo VARCHAR(250),
  descricao TEXT,
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE drones (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(80) NOT NULL UNIQUE,
  modelo VARCHAR(150),
  status VARCHAR(20) NOT NULL DEFAULT 'DISPONIVEL'
    CHECK (status IN ('DISPONIVEL', 'EM_ENTREGA', 'MANUTENCAO')),
  capacidade_carga NUMERIC(10,3),
  bateria INTEGER NOT NULL DEFAULT 100 CHECK (bateria BETWEEN 0 AND 100),
  criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Preservadas por compatibilidade com entregas antigas.
CREATE TABLE solicitacoes (
  id SERIAL PRIMARY KEY,
  paciente_id INTEGER NOT NULL REFERENCES pacientes(id),
  status VARCHAR(40) NOT NULL DEFAULT 'PENDENTE',
  data_solicitacao TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  observacoes TEXT
);
CREATE TABLE itens_solicitacao (
  id SERIAL PRIMARY KEY,
  solicitacao_id INTEGER NOT NULL REFERENCES solicitacoes(id),
  medicamento_id INTEGER NOT NULL REFERENCES medicamentos(id),
  quantidade INTEGER NOT NULL CHECK (quantidade > 0)
);

CREATE TABLE agendamentos (
  id SERIAL PRIMARY KEY,
  paciente_id INTEGER NOT NULL REFERENCES pacientes(id),
  medicamento_id INTEGER NOT NULL REFERENCES medicamentos(id),
  drone_id INTEGER NOT NULL REFERENCES drones(id),
  quantidade INTEGER NOT NULL DEFAULT 1 CHECK (quantidade > 0),
  data_entrega DATE NOT NULL,
  horario_inicio TIME NOT NULL,
  horario_fim TIME,
  status VARCHAR(30) NOT NULL DEFAULT 'AGUARDANDO_CONFIRMACAO'
    CHECK (status IN ('AGUARDANDO_CONFIRMACAO','CONFIRMADA',
      'REAGENDAMENTO_SOLICITADO','EM_PREPARACAO','EM_ENTREGA',
      'ENTREGUE','CANCELADA')),
  observacoes TEXT,
  criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  atualizado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE entregas (
  id SERIAL PRIMARY KEY,
  solicitacao_id INTEGER REFERENCES solicitacoes(id),
  agendamento_id INTEGER REFERENCES agendamentos(id),
  drone_id INTEGER REFERENCES drones(id),
  status VARCHAR(40) NOT NULL DEFAULT 'AGUARDANDO_DRONE',
  data_saida TIMESTAMP,
  data_entrega TIMESTAMP,
  criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT entrega_vinculo CHECK (solicitacao_id IS NOT NULL OR agendamento_id IS NOT NULL)
);
CREATE UNIQUE INDEX ux_entrega_agendamento ON entregas(agendamento_id) WHERE agendamento_id IS NOT NULL;
CREATE UNIQUE INDEX ux_entrega_solicitacao ON entregas(solicitacao_id) WHERE solicitacao_id IS NOT NULL;

CREATE TABLE rotas (
  id SERIAL PRIMARY KEY,
  entrega_id INTEGER NOT NULL REFERENCES entregas(id),
  origem_latitude NUMERIC(12,8) NOT NULL,
  origem_longitude NUMERIC(12,8) NOT NULL,
  destino_latitude NUMERIC(12,8) NOT NULL,
  destino_longitude NUMERIC(12,8) NOT NULL,
  distancia_estimada_km NUMERIC(12,3),
  tempo_estimado_min INTEGER,
  criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX ux_rotas_entrega ON rotas(entrega_id);

CREATE TABLE notificacoes (
  id SERIAL PRIMARY KEY,
  agendamento_id INTEGER NOT NULL REFERENCES agendamentos(id) ON DELETE CASCADE,
  tipo VARCHAR(20) NOT NULL DEFAULT 'EMAIL' CHECK (tipo IN ('EMAIL', 'SMS', 'WHATSAPP')),
  destinatario VARCHAR(255) NOT NULL,
  assunto VARCHAR(255),
  mensagem TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDENTE' CHECK (status IN ('PENDENTE', 'ENVIADA', 'FALHA')),
  erro TEXT,
  enviado_em TIMESTAMP,
  criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_agendamentos_drone_data ON agendamentos(drone_id, data_entrega);
CREATE INDEX idx_agendamentos_paciente ON agendamentos(paciente_id);
CREATE INDEX idx_notificacoes_agendamento ON notificacoes(agendamento_id);
COMMIT;
