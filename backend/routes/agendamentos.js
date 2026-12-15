
const express = require('express');
const pool = require('../db');
const autenticarToken = require('../middlewares/authMiddleware');
const autorizarTipos = require('../middlewares/autorizarTipos');
const { enviarEmail } = require('../services/emailService');

const router = express.Router();
router.use(autenticarToken);

const inteiro = (v) =>
  v !== null &&
  v !== undefined &&
  v !== '' &&
  Number.isSafeInteger(Number(v)) &&
  Number(v) > 0;

const dataValida = (s) => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return false;
  }
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) &&
    d.toISOString().slice(0, 10) === s;
};

const horaValida = (s) =>
  typeof s === 'string' &&
  /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

const erroHttp = (status, mensagem) =>
  Object.assign(new Error(mensagem), { status });

function rejeitar(res, erro) {
  if (erro.status) {
    return res.status(erro.status).json({ erro: erro.message });
  }
  if (erro.code === '23505') {
    return res.status(409).json({ erro: 'Registro duplicado' });
  }
  if (erro.code === '23503') {
    return res.status(400).json({ erro: 'Referência inválida' });
  }
  console.error('Agendamentos:', erro);
  return res.status(500).json({
    erro: 'Erro interno ao processar agendamento'
  });
}

async function transacao(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const resultado = await fn(client);
    await client.query('COMMIT');
    return resultado;
  } catch (erro) {
    await client.query('ROLLBACK');
    throw erro;
  } finally {
    client.release();
  }
}

// Horário operacional de São Paulo.
async function horarioAtual(client) {
  const r = await client.query(`
    SELECT
      TO_CHAR(
        NOW() AT TIME ZONE 'America/Sao_Paulo',
        'YYYY-MM-DD'
      ) AS hoje,
      TO_CHAR(
        NOW() AT TIME ZONE 'America/Sao_Paulo',
        'HH24:MI'
      ) AS agora
  `);
  return r.rows[0];
}

async function validarJanela(client, data, inicio, fim) {
  if (
    !dataValida(data) ||
    !horaValida(inicio) ||
    (fim != null && fim !== '' &&
      (!horaValida(fim) || fim <= inicio))
  ) {
    throw erroHttp(400, 'Data ou janela de horário inválida');
  }

  const { hoje, agora } = await horarioAtual(client);
  const horarioFinal = fim || adicionarUmaHora(inicio);

  if (data < hoje) {
    throw erroHttp(400, 'Data de entrega não pode ser passada');
  }

  if (data === hoje && horarioFinal <= agora) {
    throw erroHttp(400, 'A janela de entrega já terminou');
  }
}

function adicionarUmaHora(hora) {
  const [h, m] = hora.split(':').map(Number);
  const minutos = h * 60 + m + 60;
  if (minutos >= 24 * 60) {
    throw erroHttp(
      400,
      'Informe um horário final para janelas próximas da meia-noite'
    );
  }
  return [
    String(Math.floor(minutos / 60)).padStart(2, '0'),
    String(minutos % 60).padStart(2, '0')
  ].join(':');
}

async function validarCadastro(
  client,
  pacienteId,
  medicamentoId,
  droneId
) {
  const p = await client.query(`
    SELECT
      p.id,
      p.ativo,
      p.mobilidade_reduzida,
      u.nome,
      u.email,
      u.ativo AS usuario_ativo
    FROM pacientes p
    JOIN usuarios u ON u.id = p.usuario_id
    WHERE p.id = $1
  `, [pacienteId]);

  if (
    !p.rowCount ||
    !p.rows[0].ativo ||
    !p.rows[0].usuario_ativo
  ) {
    throw erroHttp(400, 'Paciente inexistente ou inativo');
  }

  if (!p.rows[0].mobilidade_reduzida) {
    throw erroHttp(
      400,
      'Paciente não cadastrado com mobilidade reduzida'
    );
  }

  const m = await client.query(`
    SELECT id FROM medicamentos
    WHERE id = $1 AND ativo = true
  `, [medicamentoId]);

  if (!m.rowCount) {
    throw erroHttp(400, 'Medicamento inexistente ou inativo');
  }

  // Bloqueia o drone durante a transação.
  const d = await client.query(`
    SELECT id, status
    FROM drones
    WHERE id = $1
    FOR UPDATE
  `, [droneId]);

  if (!d.rowCount || d.rows[0].status === 'MANUTENCAO') {
    throw erroHttp(409, 'Drone inexistente ou em manutenção');
  }

  return p.rows[0];
}

async function validarConflito(client, {
  droneId,
  data,
  inicio,
  fim,
  excluirId = 0
}) {
  const horarioFinal = fim || adicionarUmaHora(inicio);

  const conflito = await client.query(`
    SELECT id
    FROM agendamentos
    WHERE drone_id = $1
      AND data_entrega = $2
      AND id <> $5
      AND status NOT IN (
        'CANCELADA',
        'REAGENDAMENTO_SOLICITADO',
        'ENTREGUE'
      )
      AND horario_inicio < $4::time
      AND COALESCE(
        horario_fim,
        (horario_inicio + interval '1 hour')::time
      ) > $3::time
    LIMIT 1
  `, [
    droneId,
    data,
    inicio,
    horarioFinal,
    excluirId
  ]);

  if (conflito.rowCount) {
    throw erroHttp(
      409,
      'Drone já agendado nessa janela de horário'
    );
  }
}

async function notificar(id, email) {
  const assunto = 'DD - Confirmação de entrega pendente';
  const mensagem =
    'Há uma proposta de entrega aguardando sua confirmação. ' +
    'Acesse o sistema DD para confirmar ou solicitar reagendamento.';

  let registro;

  try {
    const r = await pool.query(`
      INSERT INTO notificacoes
        (agendamento_id, tipo, destinatario,
         assunto, mensagem, status)
      VALUES ($1, 'EMAIL', $2, $3, $4, 'PENDENTE')
      RETURNING id
    `, [id, email, assunto, mensagem]);

    registro = r.rows[0].id;
  } catch (erro) {
    console.error('Erro ao registrar notificação:', erro);
    return {
      status: 'FALHA',
      detalhe: 'Não foi possível registrar a notificação'
    };
  }

  let resultado;

  try {
    resultado = await enviarEmail({
      destinatario: email,
      assunto,
      mensagem
    });
  } catch (erro) {
    resultado = {
      enviada: false,
      erro: erro.message || 'Falha no envio'
    };
  }

  const status = resultado.enviada ? 'ENVIADA' : 'FALHA';

  try {
    await pool.query(`
      UPDATE notificacoes
      SET
        status = $1,
        erro = $2,
        enviado_em = CASE
          WHEN $1 = 'ENVIADA' THEN NOW()
          ELSE NULL
        END
      WHERE id = $3
    `, [
      status,
      resultado.erro || null,
      registro
    ]);
  } catch (erro) {
    console.error('Erro ao atualizar notificação:', erro);
    return {
      status: 'PENDENTE',
      detalhe: 'Verificar registro da notificação'
    };
  }

  return {
    status,
    detalhe: resultado.erro || null
  };
}

const campos = `
  a.*,
  u.nome AS paciente_nome,
  m.nome AS medicamento_nome,
  d.codigo AS drone_codigo,
  e.id AS entrega_id,
  e.status AS entrega_status,
  r.id AS rota_id,
  p.latitude AS destino_latitude,
  p.longitude AS destino_longitude,
  p.localizacao_metodo AS destino_metodo
  FROM agendamentos a
  JOIN pacientes p ON p.id = a.paciente_id
  JOIN usuarios u ON u.id = p.usuario_id
  JOIN medicamentos m ON m.id = a.medicamento_id
  JOIN drones d ON d.id = a.drone_id
  LEFT JOIN entregas e ON e.agendamento_id = a.id
  LEFT JOIN rotas r ON r.entrega_id = e.id
`;

// Trilha auditavel de confirmações e decisões internas (não autorização aeronáutica).
async function registrarAprovacao(client, agendamentoId, usuario, acao, detalhes = null) {
  await client.query(`INSERT INTO historico_aprovacoes
    (agendamento_id, usuario_id, papel, acao, detalhes)
    VALUES ($1,$2,$3,$4,$5)`,
    [agendamentoId, usuario.id, usuario.tipo_usuario, acao, detalhes]);
}

router.get('/:id/aprovacoes', autorizarTipos('OPERADOR'), async (req, res) => {
  if (!inteiro(req.params.id)) return res.status(400).json({ erro: 'ID inválido' });
  try {
    const r = await pool.query(`SELECT h.id, h.acao, h.papel, h.detalhes, h.criado_em,
      u.nome AS responsavel FROM historico_aprovacoes h
      JOIN usuarios u ON u.id=h.usuario_id WHERE h.agendamento_id=$1 ORDER BY h.id`, [req.params.id]);
    return res.json({
      fluxo: ['OPERADOR_PROPÕE','PACIENTE_CONFIRMA','OPERADOR_PREPARA','SISTEMA_VALIDA_ROTA_BATERIA_JANELA','OPERADOR_REGISTRA_SAIDA','OPERADOR_CONCLUI'],
      autorizacao_aeronautica_real: false,
      eventos: r.rows
    });
  } catch (erro) { return rejeitar(res, erro); }
});

// LISTAR AGENDAMENTOS
router.get('/', async (req, res) => {
  try {
    const paciente = req.usuario.tipo_usuario === 'PACIENTE';

    if (!paciente && req.usuario.tipo_usuario !== 'OPERADOR') {
      throw erroHttp(403, 'Acesso negado');
    }

    const r = await pool.query(`
      SELECT ${campos}
      ${paciente ? 'WHERE p.usuario_id = $1' : ''}
      ORDER BY
        a.data_entrega DESC,
        a.horario_inicio DESC,
        a.id DESC
    `, paciente ? [req.usuario.id] : []);

    return res.json(r.rows);
  } catch (erro) {
    return rejeitar(res, erro);
  }
});

// BUSCAR AGENDAMENTO
router.get('/:id', async (req, res) => {
  try {
    if (!inteiro(req.params.id)) {
      throw erroHttp(400, 'ID inválido');
    }

    const paciente = req.usuario.tipo_usuario === 'PACIENTE';

    if (!paciente && req.usuario.tipo_usuario !== 'OPERADOR') {
      throw erroHttp(403, 'Acesso negado');
    }

    const r = await pool.query(`
      SELECT ${campos}
      WHERE a.id = $1
      ${paciente ? 'AND p.usuario_id = $2' : ''}
    `, paciente
      ? [req.params.id, req.usuario.id]
      : [req.params.id]
    );

    if (!r.rowCount) {
      throw erroHttp(404, 'Agendamento não encontrado');
    }

    return res.json(r.rows[0]);
  } catch (erro) {
    return rejeitar(res, erro);
  }
});

// OPERADOR CRIA PROPOSTA
router.post(
  '/',
  autorizarTipos('OPERADOR'),
  async (req, res) => {
    try {
      const {
        paciente_id,
        medicamento_id,
        drone_id,
        quantidade,
        data_entrega,
        horario_inicio,
        horario_fim,
        observacoes
      } = req.body;

      if (
        ![
          paciente_id,
          medicamento_id,
          drone_id,
          quantidade
        ].every(inteiro)
      ) {
        throw erroHttp(
          400,
          'IDs e quantidade devem ser inteiros positivos'
        );
      }

      const criado = await transacao(async (client) => {
        await validarJanela(
          client,
          data_entrega,
          horario_inicio,
          horario_fim
        );

        const paciente = await validarCadastro(
          client,
          paciente_id,
          medicamento_id,
          drone_id
        );

        await validarConflito(client, {
          droneId: drone_id,
          data: data_entrega,
          inicio: horario_inicio,
          fim: horario_fim
        });

        const r = await client.query(`
          INSERT INTO agendamentos (
            paciente_id,
            medicamento_id,
            drone_id,
            quantidade,
            data_entrega,
            horario_inicio,
            horario_fim,
            observacoes,
            status
          )
          VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8,
            'AGUARDANDO_CONFIRMACAO'
          )
          RETURNING *
        `, [
          paciente_id,
          medicamento_id,
          drone_id,
          quantidade,
          data_entrega,
          horario_inicio,
          horario_fim || null,
          observacoes || null
        ]);

        const agendamento = r.rows[0];
        await registrarAprovacao(client, agendamento.id, req.usuario, 'PROPOSTA_CRIADA');

        await client.query(`
          INSERT INTO entregas (
            agendamento_id,
            solicitacao_id,
            drone_id,
            status
          )
          VALUES ($1, NULL, $2, 'AGUARDANDO_DRONE')
        `, [agendamento.id, drone_id]);

        return {
          agendamento,
          email: paciente.email
        };
      });

      const notificacao = await notificar(
        criado.agendamento.id,
        criado.email
      );

      return res.status(201).json({
        mensagem: 'Proposta registrada',
        agendamento: criado.agendamento,
        notificacao
      });
    } catch (erro) {
      return rejeitar(res, erro);
    }
  }
);

// PACIENTE CONFIRMA OU PEDE REAGENDAMENTO
async function acaoPaciente(req, res, novoStatus) {
  try {
    if (!inteiro(req.params.id)) {
      throw erroHttp(400, 'ID inválido');
    }

    const agendamento = await transacao(async (client) => {
      const r = await client.query(`
        SELECT a.id, a.status
        FROM agendamentos a
        JOIN pacientes p ON p.id = a.paciente_id
        WHERE a.id = $1
          AND p.usuario_id = $2
        FOR UPDATE OF a
      `, [req.params.id, req.usuario.id]);

      if (!r.rowCount) {
        throw erroHttp(404, 'Agendamento não encontrado');
      }

      if (r.rows[0].status !== 'AGUARDANDO_CONFIRMACAO') {
        throw erroHttp(
          409,
          'Agendamento não aguarda confirmação'
        );
      }

      const u = await client.query(`
        UPDATE agendamentos
        SET
          status = $1,
          atualizado_em = NOW()
        WHERE id = $2
        RETURNING *
      `, [novoStatus, req.params.id]);

      await registrarAprovacao(client, req.params.id, req.usuario, novoStatus === 'CONFIRMADA'
        ? 'PACIENTE_CONFIRMOU_RECEBIMENTO' : 'PACIENTE_SOLICITOU_REAGENDAMENTO');
      return u.rows[0];
    });

    return res.json({
      mensagem: 'Resposta registrada',
      agendamento
    });
  } catch (erro) {
    return rejeitar(res, erro);
  }
}

router.patch(
  '/:id/confirmar',
  autorizarTipos('PACIENTE'),
  (req, res) => acaoPaciente(req, res, 'CONFIRMADA')
);

router.patch(
  '/:id/reagendamento',
  autorizarTipos('PACIENTE'),
  (req, res) => acaoPaciente(
    req,
    res,
    'REAGENDAMENTO_SOLICITADO'
  )
);

// OPERADOR PROPÕE NOVA DATA
router.patch(
  '/:id/reagendar',
  autorizarTipos('OPERADOR'),
  async (req, res) => {
    try {
      if (!inteiro(req.params.id)) {
        throw erroHttp(400, 'ID inválido');
      }

      const {
        data_entrega,
        horario_inicio,
        horario_fim,
        drone_id
      } = req.body;

      const resultado = await transacao(async (client) => {
        await validarJanela(
          client,
          data_entrega,
          horario_inicio,
          horario_fim
        );

        const a = await client.query(`
          SELECT a.*, u.email
          FROM agendamentos a
          JOIN pacientes p ON p.id = a.paciente_id
          JOIN usuarios u ON u.id = p.usuario_id
          WHERE a.id = $1
          FOR UPDATE OF a
        `, [req.params.id]);

        if (!a.rowCount) {
          throw erroHttp(404, 'Agendamento não encontrado');
        }

        if (a.rows[0].status !== 'REAGENDAMENTO_SOLICITADO') {
          throw erroHttp(
            409,
            'Reagendamento não solicitado'
          );
        }

        const novoDrone =
          drone_id == null
            ? a.rows[0].drone_id
            : drone_id;

        if (!inteiro(novoDrone)) {
          throw erroHttp(400, 'Drone inválido');
        }

        await validarCadastro(
          client,
          a.rows[0].paciente_id,
          a.rows[0].medicamento_id,
          novoDrone
        );

        await validarConflito(client, {
          droneId: novoDrone,
          data: data_entrega,
          inicio: horario_inicio,
          fim: horario_fim,
          excluirId: Number(req.params.id)
        });

        const u = await client.query(`
          UPDATE agendamentos
          SET
            data_entrega = $1,
            horario_inicio = $2,
            horario_fim = $3,
            drone_id = $4,
            status = 'AGUARDANDO_CONFIRMACAO',
            atualizado_em = NOW()
          WHERE id = $5
          RETURNING *
        `, [
          data_entrega,
          horario_inicio,
          horario_fim || null,
          novoDrone,
          req.params.id
        ]);

        const e = await client.query(`
          UPDATE entregas
          SET drone_id = $1
          WHERE agendamento_id = $2
          RETURNING id
        `, [novoDrone, req.params.id]);

        if (!e.rowCount) {
          throw erroHttp(
            409,
            'Entrega vinculada ao agendamento não encontrada'
          );
        }

        await registrarAprovacao(client, req.params.id, req.usuario, 'NOVA_PROPOSTA_APOS_REAGENDAMENTO');
        return {
          agendamento: u.rows[0],
          email: a.rows[0].email
        };
      });

      const notificacao = await notificar(
        resultado.agendamento.id,
        resultado.email
      );

      return res.json({
        mensagem: 'Nova proposta registrada',
        agendamento: resultado.agendamento,
        notificacao
      });
    } catch (erro) {
      return rejeitar(res, erro);
    }
  }
);

// OPERADOR ATUALIZA STATUS
router.patch(
  '/:id/status',
  autorizarTipos('OPERADOR'),
  async (req, res) => {
    try {
      if (!inteiro(req.params.id)) {
        throw erroHttp(400, 'ID inválido');
      }

      const { status } = req.body;

      const transicoes = {
        AGUARDANDO_CONFIRMACAO: ['CANCELADA'],
        REAGENDAMENTO_SOLICITADO: ['CANCELADA'],
        CONFIRMADA: ['EM_PREPARACAO', 'CANCELADA'],
        EM_PREPARACAO: ['EM_ENTREGA', 'CANCELADA'],
        EM_ENTREGA: ['ENTREGUE']
      };

      const agendamento = await transacao(async (client) => {
        const a = await client.query(`
          SELECT *
          FROM agendamentos
          WHERE id = $1
          FOR UPDATE
        `, [req.params.id]);

        if (!a.rowCount) {
          throw erroHttp(404, 'Agendamento não encontrado');
        }

        const atual = a.rows[0];

        if (!(transicoes[atual.status] || []).includes(status)) {
          throw erroHttp(
            409,
            'Transição de status não permitida'
          );
        }

        if (status === 'EM_ENTREGA') {
          const d = await client.query(`
            SELECT status
            FROM drones
            WHERE id = $1
            FOR UPDATE
          `, [atual.drone_id]);

          if (
            !d.rowCount ||
            d.rows[0].status !== 'DISPONIVEL'
          ) {
            throw erroHttp(409, 'Drone indisponível');
          }
          
          
const verificacaoEnergetica = await client.query(`
  SELECT
    d.bateria,
    r.distancia_estimada_km
  FROM drones d
  JOIN entregas e ON e.drone_id = d.id
  LEFT JOIN rotas r ON r.entrega_id = e.id
  WHERE d.id = $1
    AND e.agendamento_id = $2
`, [atual.drone_id, atual.id]);

if (!verificacaoEnergetica.rowCount) {
  throw erroHttp(409, 'Entrega ou drone não encontrado');
}

const energia = verificacaoEnergetica.rows[0];

if (
  energia.bateria == null ||
  energia.distancia_estimada_km == null
) {
  throw erroHttp(
    409,
    'É necessário cadastrar a rota e informar a bateria antes da saída'
  );
}

const bateriaAtual = Number(energia.bateria);
const distancia = Number(energia.distancia_estimada_km);

if (
  !Number.isFinite(bateriaAtual) ||
  bateriaAtual < 0 ||
  bateriaAtual > 100 ||
  !Number.isFinite(distancia) ||
  distancia < 0
) {
  throw erroHttp(409, 'Dados de bateria ou rota inválidos');
}

// Simulação: ida e volta, 5% por km e reserva de 20%.
const consumoEstimado = distancia * 2 * 5;
const bateriaNecessaria = consumoEstimado + 20;

if (bateriaAtual < bateriaNecessaria) {
  throw erroHttp(
    409,
    `Bateria insuficiente. Necessário: ${bateriaNecessaria.toFixed(1)}%. ` +
    `Disponível: ${bateriaAtual.toFixed(1)}%.`
  );
}


          const horario = await client.query(`
            SELECT
              (
                $1::date =
                (NOW() AT TIME ZONE 'America/Sao_Paulo')::date
              ) AS dia_correto,
              (
                $2::time <=
                (NOW() AT TIME ZONE 'America/Sao_Paulo')::time
              ) AS iniciou,
              (
                COALESCE(
                  $3::time,
                  ($2::time + interval '1 hour')::time
                ) >
                (NOW() AT TIME ZONE 'America/Sao_Paulo')::time
              ) AS nao_terminou
          `, [
            atual.data_entrega,
            atual.horario_inicio,
            atual.horario_fim
          ]);

          const h = horario.rows[0];

          if (
            !h.dia_correto ||
            !h.iniciou ||
            !h.nao_terminou
          ) {
            throw erroHttp(
              409,
              'Entrega só pode iniciar no dia e dentro da janela agendada'
            );
          }

          const ocupacao = await client.query(`
            SELECT id
            FROM entregas
            WHERE drone_id = $1
              AND status = 'EM_ENTREGA'
              AND agendamento_id IS DISTINCT FROM $2
            LIMIT 1
          `, [atual.drone_id, atual.id]);

          if (ocupacao.rowCount) {
            throw erroHttp(
              409,
              'Drone já possui outra entrega em andamento'
            );
          }

          const e = await client.query(`
            UPDATE entregas
            SET
              status = 'EM_ENTREGA',
              data_saida = NOW()
            WHERE agendamento_id = $1
              AND status = 'EM_PREPARACAO'
            RETURNING id
          `, [atual.id]);

          if (!e.rowCount) {
            throw erroHttp(
              409,
              'Entrega vinculada não está em preparação'
            );
          }

          await client.query(`
            UPDATE drones
            SET status = 'EM_ENTREGA'
            WHERE id = $1
          `, [atual.drone_id]);

        } else if (status === 'ENTREGUE') {
          // A mesma transação conclui a entrega, desconta a previsão e audita o movimento.
          // O agendamento já está bloqueado (FOR UPDATE), então duplo clique não duplica desconto.
          const drone = await client.query(`
            SELECT id, status, bateria FROM drones WHERE id = $1 FOR UPDATE
          `, [atual.drone_id]);
          if (!drone.rowCount || drone.rows[0].status !== 'EM_ENTREGA') {
            throw erroHttp(409, 'Drone não está em entrega');
          }

          const entrega = await client.query(`
            SELECT e.id, r.distancia_estimada_km
            FROM entregas e
            LEFT JOIN rotas r ON r.entrega_id = e.id
            WHERE e.agendamento_id = $1 AND e.status = 'EM_ENTREGA'
            FOR UPDATE OF e
          `, [atual.id]);
          if (!entrega.rowCount) {
            throw erroHttp(409, 'Entrega vinculada não está em andamento');
          }
          const distanciaIda = Number(entrega.rows[0].distancia_estimada_km);
          const bateriaAnterior = Number(drone.rows[0].bateria);
          if (entrega.rows[0].distancia_estimada_km == null ||
              !Number.isFinite(distanciaIda) || distanciaIda < 0 ||
              !Number.isInteger(bateriaAnterior) || bateriaAnterior < 0 || bateriaAnterior > 100) {
            throw erroHttp(409, 'Rota ou bateria inválida; não é possível descontar o consumo');
          }

          // Parâmetros demonstrativos: ida + volta, 5 pontos percentuais por km.
          const distanciaTotal = distanciaIda * 2;
          const consumoTeorico = distanciaTotal * 5;
          const consumoAplicado = Math.ceil(consumoTeorico - 1e-9);
          const bateriaPosterior = Math.max(0, bateriaAnterior - consumoAplicado);
          if (bateriaAnterior < consumoAplicado) {
            throw erroHttp(409, 'Bateria cadastrada incompatível com o consumo estimado');
          }

          // Além da transição de status, o índice único impede desconto repetido nesta entrega.
          await client.query(`
            INSERT INTO drone_bateria_movimentos
              (drone_id, entrega_id, usuario_id, tipo, bateria_anterior,
               bateria_posterior, consumo_estimado_percentual,
               consumo_aplicado_percentual, distancia_total_km, observacao)
            VALUES ($1,$2,$3,'CONSUMO_ESTIMADO',$4,$5,$6,$7,$8,$9)
          `, [atual.drone_id, entrega.rows[0].id, req.usuario.id,
              bateriaAnterior, bateriaPosterior,
              Number(consumoTeorico.toFixed(3)), consumoAplicado,
              Number(distanciaTotal.toFixed(3)),
              'Desconto previsto após conclusão; não é telemetria real']);

          const concluida = await client.query(`
            UPDATE entregas
            SET status = 'ENTREGUE', data_entrega = NOW()
            WHERE id = $1 AND status = 'EM_ENTREGA' RETURNING id
          `, [entrega.rows[0].id]);
          if (!concluida.rowCount) throw erroHttp(409, 'Não foi possível concluir a entrega');

          const liberado = await client.query(`
            UPDATE drones
            SET status = 'DISPONIVEL', bateria = $2
            WHERE id = $1 AND status = 'EM_ENTREGA' RETURNING id
          `, [atual.drone_id, bateriaPosterior]);
          if (!liberado.rowCount) throw erroHttp(409, 'Drone não estava em entrega');

        } else if (status === 'CANCELADA') {
          const e = await client.query(`
            UPDATE entregas
            SET status = 'CANCELADA'
            WHERE agendamento_id = $1
              AND status NOT IN ('EM_ENTREGA', 'ENTREGUE')
            RETURNING id
          `, [atual.id]);

          if (!e.rowCount) {
            throw erroHttp(
              409,
              'Entrega vinculada não pode ser cancelada'
            );
          }

        } else if (status === 'EM_PREPARACAO') {
          const e = await client.query(`
            UPDATE entregas
            SET status = 'EM_PREPARACAO'
            WHERE agendamento_id = $1
              AND status = 'AGUARDANDO_DRONE'
            RETURNING id
          `, [atual.id]);

          if (!e.rowCount) {
            throw erroHttp(
              409,
              'Entrega vinculada não está aguardando preparação'
            );
          }
        }

        const u = await client.query(`
          UPDATE agendamentos
          SET
            status = $1,
            atualizado_em = NOW()
          WHERE id = $2
          RETURNING *
        `, [status, req.params.id]);

        await registrarAprovacao(client, req.params.id, req.usuario, `OPERADOR_${status}`,
          status === 'EM_ENTREGA' ? 'Validações internas de rota, bateria, janela e disponibilidade aprovadas; autorização aeronáutica externa NÃO verificada' : null);
        return u.rows[0];
      });

      return res.json({
        mensagem: 'Status atualizado',
        agendamento
      });
    } catch (erro) {
      return rejeitar(res, erro);
    }
  }
);

module.exports = router;
