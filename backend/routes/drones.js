
const express = require('express');
const router = express.Router();
const pool = require('../db');

// Parâmetros hipotéticos para o protótipo acadêmico.
const CONSUMO_POR_KM = 5;
const RESERVA_MINIMA = 20;

const statusCadastro = [
  'DISPONIVEL',
  'MANUTENCAO'
];

function idValido(valor) {
  return valor !== null &&
    valor !== undefined &&
    valor !== '' &&
    Number.isSafeInteger(Number(valor)) &&
    Number(valor) > 0;
}

function bateriaValida(valor) {
  return Number.isInteger(valor) &&
    valor >= 0 &&
    valor <= 100;
}

function erroServidor(res, erro, mensagem) {
  console.error(mensagem, erro);

  if (erro.code === '23505') {
    return res.status(409).json({
      erro: 'Código de drone já cadastrado'
    });
  }

  return res.status(500).json({ erro: mensagem });
}

async function buscarDrone(id) {
  const resultado = await pool.query(
    'SELECT * FROM drones WHERE id = $1',
    [id]
  );

  return resultado.rows[0] || null;
}

// LISTAR DRONES
router.get('/', async (req, res) => {
  try {
    const resultado = await pool.query(`
      SELECT
        id,
        codigo,
        modelo,
        status,
        capacidade_carga,
        bateria,
        criado_em,
        (SELECT tipo FROM drone_bateria_movimentos mov
         WHERE mov.drone_id = drones.id
         ORDER BY mov.criado_em DESC, mov.id DESC LIMIT 1) AS bateria_origem,
        (SELECT criado_em FROM drone_bateria_movimentos mov
         WHERE mov.drone_id = drones.id
         ORDER BY mov.criado_em DESC, mov.id DESC LIMIT 1) AS bateria_atualizada_em
      FROM drones
      ORDER BY id
    `);

    return res.json(resultado.rows);
  } catch (erro) {
    return erroServidor(
      res,
      erro,
      'Erro ao buscar drones'
    );
  }
});


router.get('/:id/viabilidade', async (req, res) => {
  try {
    const droneId = Number(req.params.id);
    const entregaId = Number(req.query.entrega_id);

    if (!idValido(droneId) || !idValido(entregaId)) {
      return res.status(400).json({
        erro: 'Informe um drone e uma entrega válidos'
      });
    }

    const resultado = await pool.query(`
      SELECT
        d.id,
        d.codigo,
        d.status,
        d.bateria,
        e.id AS entrega_id,
        e.status AS entrega_status,
        r.id AS rota_id,
        r.distancia_estimada_km
      FROM drones d
      JOIN entregas e
        ON e.drone_id = d.id
      JOIN rotas r
        ON r.entrega_id = e.id
      WHERE d.id = $1
        AND e.id = $2
    `, [droneId, entregaId]);

    if (!resultado.rowCount) {
      return res.status(404).json({
        erro: 'Drone, entrega ou rota vinculada não encontrada'
      });
    }

    const dados = resultado.rows[0];

    if (dados.distancia_estimada_km == null) {
      return res.status(422).json({
        erro: 'Rota sem distância estimada'
      });
    }

    const distanciaIda = Number(
      dados.distancia_estimada_km
    );

    if (
      !Number.isFinite(distanciaIda) ||
      distanciaIda < 0
    ) {
      return res.status(422).json({
        erro: 'Distância da rota inválida'
      });
    }

    // Considera ida e retorno à origem como hipótese.
    const distanciaTotal = distanciaIda * 2;

    const consumoEstimado =
      distanciaTotal * CONSUMO_POR_KM;

    const bateriaAtual = Number(dados.bateria);

    const bateriaAposVoo =
      bateriaAtual - consumoEstimado;

    const bateriaNecessaria =
      consumoEstimado + RESERVA_MINIMA;

    const viavel =
      dados.status === 'DISPONIVEL' &&
      bateriaAtual >= bateriaNecessaria;

    const arredondar = valor =>
      Number(valor.toFixed(2));

    return res.json({
      drone: {
        id: dados.id,
        codigo: dados.codigo,
        status: dados.status,
        bateria_atual_percentual: bateriaAtual
      },

      entrega_id: dados.entrega_id,
      rota_id: dados.rota_id,

      calculo: {
        distancia_ida_km: arredondar(distanciaIda),
        distancia_total_km: arredondar(distanciaTotal),
        consumo_por_km_percentual: CONSUMO_POR_KM,
        consumo_estimado_percentual:
          arredondar(consumoEstimado),
        reserva_minima_percentual: RESERVA_MINIMA,
        bateria_necessaria_percentual:
          arredondar(bateriaNecessaria),
        bateria_prevista_apos_voo_percentual:
          arredondar(bateriaAposVoo)
      },

      avaliacao: {
        viavel,
        motivo: dados.status !== 'DISPONIVEL'
          ? 'Drone não está disponível'
          : bateriaAtual < bateriaNecessaria
            ? 'Bateria insuficiente para o consumo e a reserva estimados'
            : 'Bateria estimada suficiente'
      },

      metodologia: {
        tipo: 'SIMULACAO_ACADEMICA',
        percurso: 'IDA_E_RETORNO',
        considera_vento: false,
        considera_carga: false,
        telemetria_tempo_real: false,
        observacao:
          'Estimativa hipotética. Não autoriza voo real.'
      }
    });

  } catch (erro) {
    return erroServidor(
      res,
      erro,
      'Erro ao calcular viabilidade energética'
    );
  }
});

// CADASTRAR DRONE
router.post('/', async (req, res) => {
  try {
    const {
      codigo,
      modelo,
      status = 'DISPONIVEL',
      capacidade_carga,
      bateria
    } = req.body || {};

    if (
      typeof codigo !== 'string' ||
      !codigo.trim()
    ) {
      return res.status(400).json({
        erro: 'Código do drone é obrigatório'
      });
    }

    if (!statusCadastro.includes(status)) {
      return res.status(400).json({
        erro: 'Status inicial inválido'
      });
    }

    if (!bateriaValida(bateria)) {
      return res.status(400).json({
        erro: 'Bateria deve ser um inteiro entre 0 e 100'
      });
    }

    const resultado = await pool.query(`
      INSERT INTO drones (
        codigo,
        modelo,
        status,
        capacidade_carga,
        bateria
      )
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `, [
      codigo.trim(),
      modelo || null,
      status,
      capacidade_carga ?? null,
      bateria
    ]);

    return res.status(201).json({
      mensagem: 'Drone cadastrado com sucesso',
      drone: resultado.rows[0]
    });

  } catch (erro) {
    return erroServidor(
      res,
      erro,
      'Erro ao cadastrar drone'
    );
  }
});

// ATUALIZAR DADOS DO DRONE: alterações de bateria também ficam auditadas.
router.put('/:id', async (req, res) => {
  const id = Number(req.params.id);
  const { codigo, modelo, status, capacidade_carga, bateria } = req.body || {};
  if (!idValido(id) || typeof codigo !== 'string' || !codigo.trim() ||
      !statusCadastro.includes(status) || !bateriaValida(bateria)) {
    return res.status(400).json({ erro: 'Dados do drone inválidos' });
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const atual = await client.query(`
      SELECT id, bateria, status FROM drones WHERE id=$1 FOR UPDATE
    `, [id]);
    if (!atual.rowCount) {
      await client.query('ROLLBACK');
      return res.status(404).json({ erro: 'Drone não encontrado' });
    }
    const ocupado = await client.query(`
      SELECT id FROM entregas WHERE drone_id=$1 AND status='EM_ENTREGA' LIMIT 1
    `, [id]);
    if (atual.rows[0].status === 'EM_ENTREGA' || ocupado.rowCount) {
      await client.query('ROLLBACK');
      return res.status(409).json({ erro: 'Drone em entrega não pode ser alterado' });
    }
    const atualizado = await client.query(`
      UPDATE drones SET codigo=$1, modelo=$2, status=$3,
        capacidade_carga=$4, bateria=$5 WHERE id=$6 RETURNING *
    `, [codigo.trim(), modelo || null, status, capacidade_carga ?? null, bateria, id]);
    const anterior = Number(atual.rows[0].bateria);
    if (anterior !== bateria) {
      await client.query(`
        INSERT INTO drone_bateria_movimentos
          (drone_id, usuario_id, tipo, bateria_anterior, bateria_posterior, observacao)
        VALUES ($1,$2,'LEITURA_MANUAL',$3,$4,$5)
      `, [id, req.usuario.id, anterior, bateria,
          'Bateria atualizada durante edição dos dados do drone']);
    }
    await client.query('COMMIT');
    return res.json({ mensagem: 'Drone atualizado com sucesso', drone: atualizado.rows[0] });
  } catch (erro) {
    try { await client.query('ROLLBACK'); } catch (_) { /* ignore */ }
    return erroServidor(res, erro, 'Erro ao atualizar drone');
  } finally { client.release(); }
});

// ATUALIZAR STATUS MANUAL
router.patch('/:id/status', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { status } = req.body || {};

    if (
      !idValido(id) ||
      !statusCadastro.includes(status)
    ) {
      return res.status(400).json({
        erro: 'ID ou status inválido'
      });
    }

    const resultado = await pool.query(`
      UPDATE drones
      SET status = $1
      WHERE id = $2
        AND status <> 'EM_ENTREGA'
        AND NOT EXISTS (
          SELECT 1
          FROM entregas e
          WHERE e.drone_id = drones.id
            AND e.status = 'EM_ENTREGA'
        )
      RETURNING *
    `, [status, id]);

    if (!resultado.rowCount) {
      const drone = await buscarDrone(id);

      return res.status(drone ? 409 : 404).json({
        erro: drone
          ? 'Drone em entrega não pode ter o status alterado manualmente'
          : 'Drone não encontrado'
      });
    }

    return res.json({
      mensagem: 'Status atualizado',
      drone: resultado.rows[0]
    });

  } catch (erro) {
    return erroServidor(
      res,
      erro,
      'Erro ao atualizar status do drone'
    );
  }
});

// HISTÓRICO DA BATERIA - operador; não expõe outros dados do paciente.
router.get('/:id/historico-bateria', async (req, res) => {
  if (!idValido(req.params.id)) {
    return res.status(400).json({ erro: 'ID do drone inválido' });
  }
  try {
    const r = await pool.query(`
      SELECT id, drone_id, entrega_id, tipo, bateria_anterior,
             bateria_posterior, consumo_estimado_percentual,
             consumo_aplicado_percentual, distancia_total_km,
             observacao, criado_em
      FROM drone_bateria_movimentos WHERE drone_id=$1
      ORDER BY criado_em DESC, id DESC LIMIT 30
    `, [Number(req.params.id)]);
    return res.json(r.rows);
  } catch (erro) {
    return erroServidor(res, erro, 'Erro ao consultar histórico de bateria');
  }
});

// LEITURA OU RECARGA MANUAL, registrada com responsável, data e nível anterior.
router.patch('/:id/bateria', async (req, res) => {
  const id = Number(req.params.id);
  const { bateria, tipo = 'LEITURA_MANUAL', observacao = '' } = req.body || {};
  if (!idValido(id) || !bateriaValida(bateria)) {
    return res.status(400).json({ erro: 'Informe um drone e uma bateria inteira de 0 a 100' });
  }
  if (!['LEITURA_MANUAL', 'RECARGA'].includes(tipo)) {
    return res.status(400).json({ erro: 'Tipo deve ser LEITURA_MANUAL ou RECARGA' });
  }
  if (typeof observacao !== 'string' || observacao.length > 300) {
    return res.status(400).json({ erro: 'Observação deve ter até 300 caracteres' });
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const r = await client.query(`
      SELECT id, status, bateria FROM drones WHERE id=$1 FOR UPDATE
    `, [id]);
    if (!r.rowCount) {
      await client.query('ROLLBACK');
      return res.status(404).json({ erro: 'Drone não encontrado' });
    }
    if (r.rows[0].status === 'EM_ENTREGA') {
      await client.query('ROLLBACK');
      return res.status(409).json({ erro: 'Aguarde o fim da entrega para conferir a bateria' });
    }
    const anterior = Number(r.rows[0].bateria);
    if (!Number.isInteger(anterior) || anterior < 0 || anterior > 100) {
      throw new Error('Bateria anterior inconsistente');
    }
    if (tipo === 'RECARGA' && bateria < anterior) {
      await client.query('ROLLBACK');
      return res.status(400).json({ erro: 'Uma recarga não pode reduzir a bateria registrada' });
    }
    const atualizado = await client.query(`
      UPDATE drones SET bateria=$1 WHERE id=$2 RETURNING *
    `, [bateria, id]);
    await client.query(`
      INSERT INTO drone_bateria_movimentos
        (drone_id, usuario_id, tipo, bateria_anterior, bateria_posterior, observacao)
      VALUES ($1,$2,$3,$4,$5,$6)
    `, [id, req.usuario.id, tipo, anterior, bateria, observacao.trim() || null]);
    await client.query('COMMIT');
    return res.json({
      mensagem: tipo === 'RECARGA' ? 'Recarga registrada' : 'Leitura manual registrada',
      drone: atualizado.rows[0],
      origem_dado: tipo,
      telemetria_tempo_real: false
    });
  } catch (erro) {
    try { await client.query('ROLLBACK'); } catch (_) { /* rollback falhou */ }
    return erroServidor(res, erro, 'Erro ao registrar bateria');
  } finally {
    client.release();
  }
});

module.exports = router;
