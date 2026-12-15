
const express = require('express');
const router = express.Router();
const pool = require('../db');

const autenticarToken = require('../middlewares/authMiddleware');
const autorizarTipos = require('../middlewares/autorizarTipos');

router.use(autenticarToken);

function idValido(valor) {
  return valor !== null &&
    valor !== undefined &&
    valor !== '' &&
    Number.isSafeInteger(Number(valor)) &&
    Number(valor) > 0;
}

function coordenadaValida(valor, minimo, maximo) {
  if (valor === null || valor === undefined || valor === '') {
    return false;
  }

  const numero = Number(valor);

  return Number.isFinite(numero) &&
    numero >= minimo &&
    numero <= maximo;
}

function distanciaValida(valor) {
  if (valor === null || valor === undefined || valor === '') {
    return true;
  }

  return Number.isFinite(Number(valor)) && Number(valor) >= 0;
}

function tempoValido(valor) {
  if (valor === null || valor === undefined || valor === '') {
    return true;
  }

  return Number.isSafeInteger(Number(valor)) &&
    Number(valor) >= 0;
}

function tratarErro(res, erro, mensagem) {
  console.error(mensagem, erro);

  if (erro.code === '23505') {
    return res.status(409).json({
      erro: 'Esta entrega já possui uma rota'
    });
  }

  if (erro.code === '23503') {
    return res.status(400).json({
      erro: 'Referência inválida'
    });
  }

  return res.status(500).json({ erro: mensagem });
}

const consultaBase = `
  SELECT
    r.id,
    r.entrega_id,
    r.origem_latitude,
    r.origem_longitude,
    r.destino_latitude,
    r.destino_longitude,
    r.distancia_estimada_km,
    r.tempo_estimado_min,
    r.criado_em,

    e.status AS entrega_status,
    e.drone_id,
    e.solicitacao_id,
    e.agendamento_id,

    d.codigo AS drone_codigo,

    p.id AS paciente_id

  FROM rotas r

  INNER JOIN entregas e
    ON e.id = r.entrega_id

  LEFT JOIN solicitacoes s
    ON s.id = e.solicitacao_id

  LEFT JOIN agendamentos a
    ON a.id = e.agendamento_id

  LEFT JOIN pacientes p
    ON p.id = COALESCE(
      a.paciente_id,
      s.paciente_id
    )

  LEFT JOIN drones d
    ON d.id = e.drone_id
`;

// LISTAR TODAS AS ROTAS - OPERADOR
router.get(
  '/',
  autorizarTipos('OPERADOR'),
  async (req, res) => {
    try {
      const resultado = await pool.query(`
        ${consultaBase}
        ORDER BY r.id DESC
      `);

      return res.json(resultado.rows);
    } catch (erro) {
      return tratarErro(res, erro, 'Erro ao buscar rotas');
    }
  }
);

// CONSULTAR ROTA DE UMA ENTREGA
router.get('/entrega/:entregaId', async (req, res) => {
  try {
    const entregaId = req.params.entregaId;

    if (!idValido(entregaId)) {
      return res.status(400).json({
        erro: 'ID da entrega inválido'
      });
    }

    const tipo = req.usuario.tipo_usuario;

    if (tipo !== 'OPERADOR' && tipo !== 'PACIENTE') {
      return res.status(403).json({
        erro: 'Usuário sem permissão'
      });
    }

    const paciente = tipo === 'PACIENTE';

    const resultado = await pool.query(`
      ${consultaBase}

      WHERE r.entrega_id = $1

      ${paciente ? 'AND p.usuario_id = $2' : ''}

      ORDER BY r.id DESC
      LIMIT 1
    `, paciente
      ? [Number(entregaId), req.usuario.id]
      : [Number(entregaId)]
    );

    if (resultado.rows.length === 0) {
      return res.status(404).json({
        erro: 'Rota não encontrada para esta entrega'
      });
    }

    return res.json(resultado.rows[0]);

  } catch (erro) {
    return tratarErro(
      res,
      erro,
      'Erro ao buscar rota da entrega'
    );
  }
});

// CADASTRAR ROTA - OPERADOR
router.post(
  '/',
  autorizarTipos('OPERADOR'),
  async (req, res) => {
    const {
      entrega_id,
      origem_latitude,
      origem_longitude,
      destino_latitude,
      destino_longitude,
      distancia_estimada_km,
      tempo_estimado_min
    } = req.body || {};

    if (!idValido(entrega_id)) {
      return res.status(400).json({
        erro: 'ID da entrega inválido'
      });
    }

    if (
      !coordenadaValida(origem_latitude, -90, 90) ||
      !coordenadaValida(origem_longitude, -180, 180) ||
      !coordenadaValida(destino_latitude, -90, 90) ||
      !coordenadaValida(destino_longitude, -180, 180)
    ) {
      return res.status(400).json({
        erro: 'Coordenadas de origem ou destino inválidas'
      });
    }

    if (
      !distanciaValida(distancia_estimada_km) ||
      !tempoValido(tempo_estimado_min)
    ) {
      return res.status(400).json({
        erro: 'Distância ou tempo estimado inválido'
      });
    }

    let client;

    try {
      client = await pool.connect();

      await client.query('BEGIN');

      // Bloqueia a entrega para evitar cadastros simultâneos.
      const entrega = await client.query(`
        SELECT id, status
        FROM entregas
        WHERE id = $1
        FOR UPDATE
      `, [Number(entrega_id)]);

      if (entrega.rows.length === 0) {
        await client.query('ROLLBACK');

        return res.status(404).json({
          erro: 'Entrega não encontrada'
        });
      }

      if (entrega.rows[0].status === 'CANCELADA') {
        await client.query('ROLLBACK');

        return res.status(409).json({
          erro: 'Não é possível cadastrar rota para entrega cancelada'
        });
      }

      const existente = await client.query(`
        SELECT id
        FROM rotas
        WHERE entrega_id = $1
        LIMIT 1
      `, [Number(entrega_id)]);

      if (existente.rows.length > 0) {
        await client.query('ROLLBACK');

        return res.status(409).json({
          erro: 'Esta entrega já possui uma rota'
        });
      }

      const resultado = await client.query(`
        INSERT INTO rotas (
          entrega_id,
          origem_latitude,
          origem_longitude,
          destino_latitude,
          destino_longitude,
          distancia_estimada_km,
          tempo_estimado_min
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING *
      `, [
        Number(entrega_id),
        Number(origem_latitude),
        Number(origem_longitude),
        Number(destino_latitude),
        Number(destino_longitude),
        distancia_estimada_km == null ||
        distancia_estimada_km === ''
          ? null
          : Number(distancia_estimada_km),
        tempo_estimado_min == null ||
        tempo_estimado_min === ''
          ? null
          : Number(tempo_estimado_min)
      ]);

      await client.query('COMMIT');

      return res.status(201).json({
        mensagem: 'Rota criada com sucesso',
        rota: resultado.rows[0]
      });

    } catch (erro) {
      if (client) {
        try {
          await client.query('ROLLBACK');
        } catch (falhaRollback) {
          console.error('Erro no rollback:', falhaRollback);
        }
      }

      return tratarErro(res, erro, 'Erro ao criar rota');

    } finally {
      if (client) {
        client.release();
      }
    }
  }
);

module.exports = router;
