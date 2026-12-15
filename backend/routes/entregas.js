const express = require('express');
const router = express.Router();
const pool = require('../db');

const autenticarToken = require('../middlewares/authMiddleware');
const autorizarTipos = require('../middlewares/autorizarTipos');

/* =========================
   LISTAR ENTREGAS
========================= */

router.get(
    '/',
    autenticarToken,
    async (req, res) => {
        try {
            let resultado;

            if (req.usuario.tipo_usuario === 'OPERADOR') {
                resultado = await pool.query(`
                    SELECT
                        entregas.id,
                        entregas.status,
                        entregas.data_saida,
                        entregas.data_entrega,
                        entregas.criado_em,

                        solicitacoes.id AS solicitacao_id,
                        solicitacoes.status AS solicitacao_status,

                        pacientes.id AS paciente_id,
                        usuarios.nome AS paciente_nome,

                        drones.id AS drone_id,
                        drones.codigo AS drone_codigo,
                        drones.status AS drone_status

                    FROM entregas

                    LEFT JOIN solicitacoes
                        ON entregas.solicitacao_id = solicitacoes.id

                    LEFT JOIN agendamentos
                        ON entregas.agendamento_id = agendamentos.id

                    INNER JOIN pacientes
                        ON pacientes.id = COALESCE(
                            solicitacoes.paciente_id,
                            agendamentos.paciente_id
                        )

                    INNER JOIN usuarios
                        ON pacientes.usuario_id = usuarios.id

                    LEFT JOIN drones
                        ON entregas.drone_id = drones.id

                    ORDER BY entregas.id
                `);

            } else if (
                req.usuario.tipo_usuario === 'PACIENTE'
            ) {
                resultado = await pool.query(
                    `
                    SELECT
                        entregas.id,
                        entregas.status,
                        entregas.data_saida,
                        entregas.data_entrega,
                        entregas.criado_em,

                        solicitacoes.id AS solicitacao_id,
                        solicitacoes.status AS solicitacao_status,

                        pacientes.id AS paciente_id,
                        usuarios.nome AS paciente_nome,

                        drones.id AS drone_id,
                        drones.codigo AS drone_codigo,
                        drones.status AS drone_status

                    FROM entregas

                    LEFT JOIN solicitacoes
                        ON entregas.solicitacao_id = solicitacoes.id

                    LEFT JOIN agendamentos
                        ON entregas.agendamento_id = agendamentos.id

                    INNER JOIN pacientes
                        ON pacientes.id = COALESCE(
                            solicitacoes.paciente_id,
                            agendamentos.paciente_id
                        )

                    INNER JOIN usuarios
                        ON pacientes.usuario_id = usuarios.id

                    LEFT JOIN drones
                        ON entregas.drone_id = drones.id

                    WHERE pacientes.usuario_id = $1

                    ORDER BY entregas.id
                    `,
                    [req.usuario.id]
                );

            } else {
                return res.status(403).json({
                    erro: 'Usuário sem permissão'
                });
            }

            return res.json(resultado.rows);

        } catch (erro) {
            console.error(
                'Erro ao buscar entregas:',
                erro
            );

            return res.status(500).json({
                erro: 'Erro ao buscar entregas'
            });
        }
    }
);

/* =========================
   BUSCAR ENTREGA POR ID
========================= */

router.get(
    '/:id',
    autenticarToken,
    async (req, res) => {
        try {
            const { id } = req.params;

            const entregaId = Number(id);

            if (
                !Number.isInteger(entregaId) ||
                entregaId <= 0
            ) {
                return res.status(400).json({
                    erro: 'ID da entrega inválido'
                });
            }

            let resultado;

            if (
                req.usuario.tipo_usuario === 'OPERADOR'
            ) {
                resultado = await pool.query(
                    `
                    SELECT
                        entregas.id,
                        entregas.status,
                        entregas.data_saida,
                        entregas.data_entrega,
                        entregas.criado_em,

                        solicitacoes.id AS solicitacao_id,
                        solicitacoes.status AS solicitacao_status,

                        pacientes.id AS paciente_id,
                        usuarios.nome AS paciente_nome,

                        drones.id AS drone_id,
                        drones.codigo AS drone_codigo,
                        drones.status AS drone_status

                    FROM entregas

                    LEFT JOIN solicitacoes
                        ON entregas.solicitacao_id = solicitacoes.id

                    LEFT JOIN agendamentos
                        ON entregas.agendamento_id = agendamentos.id

                    INNER JOIN pacientes
                        ON pacientes.id = COALESCE(
                            solicitacoes.paciente_id,
                            agendamentos.paciente_id
                        )

                    INNER JOIN usuarios
                        ON pacientes.usuario_id = usuarios.id

                    LEFT JOIN drones
                        ON entregas.drone_id = drones.id

                    WHERE entregas.id = $1
                    `,
                    [entregaId]
                );

            } else if (
                req.usuario.tipo_usuario === 'PACIENTE'
            ) {
                resultado = await pool.query(
                    `
                    SELECT
                        entregas.id,
                        entregas.status,
                        entregas.data_saida,
                        entregas.data_entrega,
                        entregas.criado_em,

                        solicitacoes.id AS solicitacao_id,
                        solicitacoes.status AS solicitacao_status,

                        pacientes.id AS paciente_id,
                        usuarios.nome AS paciente_nome,

                        drones.id AS drone_id,
                        drones.codigo AS drone_codigo,
                        drones.status AS drone_status

                    FROM entregas

                    LEFT JOIN solicitacoes
                        ON entregas.solicitacao_id = solicitacoes.id

                    LEFT JOIN agendamentos
                        ON entregas.agendamento_id = agendamentos.id

                    INNER JOIN pacientes
                        ON pacientes.id = COALESCE(
                            solicitacoes.paciente_id,
                            agendamentos.paciente_id
                        )

                    INNER JOIN usuarios
                        ON pacientes.usuario_id = usuarios.id

                    LEFT JOIN drones
                        ON entregas.drone_id = drones.id

                    WHERE entregas.id = $1
                      AND pacientes.usuario_id = $2
                    `,
                    [
                        entregaId,
                        req.usuario.id
                    ]
                );

            } else {
                return res.status(403).json({
                    erro: 'Usuário sem permissão'
                });
            }

            if (resultado.rows.length === 0) {
                return res.status(404).json({
                    erro: 'Entrega não encontrada'
                });
            }

            return res.json(
                resultado.rows[0]
            );

        } catch (erro) {
            console.error(
                'Erro ao buscar entrega:',
                erro
            );

            return res.status(500).json({
                erro: 'Erro ao buscar entrega'
            });
        }
    }
);

/* =========================
   CRIAR ENTREGA
   SOMENTE OPERADOR
========================= */

router.post(
    '/',
    autenticarToken,
    autorizarTipos('OPERADOR'),
    async (req, res) => {
        const client =
            await pool.connect();

        let transacaoIniciada = false;

        try {
            const {
                solicitacao_id,
                drone_id
            } = req.body;

            if (
                !Number.isInteger(
                    Number(solicitacao_id)
                ) ||
                !Number.isInteger(
                    Number(drone_id)
                ) ||
                Number(solicitacao_id) <= 0 ||
                Number(drone_id) <= 0
            ) {
                return res.status(400).json({
                    erro: 'Solicitação e drone são obrigatórios e devem ser válidos'
                });
            }

            const solicitacaoId =
                Number(solicitacao_id);

            const droneId =
                Number(drone_id);

            await client.query('BEGIN');

            transacaoIniciada = true;

            /* Verifica a solicitação */

            const solicitacaoResultado =
                await client.query(
                    `
                    SELECT
                        id,
                        status
                    FROM solicitacoes
                    WHERE id = $1
                    `,
                    [solicitacaoId]
                );

            if (
                solicitacaoResultado.rows.length === 0
            ) {
                await client.query(
                    'ROLLBACK'
                );

                transacaoIniciada = false;

                return res.status(404).json({
                    erro: 'Solicitação não encontrada'
                });
            }

            const solicitacao =
                solicitacaoResultado.rows[0];

            if (
                solicitacao.status !== 'APROVADA'
            ) {
                await client.query(
                    'ROLLBACK'
                );

                transacaoIniciada = false;

                return res.status(400).json({
                    erro: 'Somente solicitações aprovadas podem gerar entrega'
                });
            }

            /* Impede duas entregas
               para a mesma solicitação */

            const entregaExistente =
                await client.query(
                    `
                    SELECT id
                    FROM entregas
                    WHERE solicitacao_id = $1
                    `,
                    [solicitacaoId]
                );

            if (
                entregaExistente.rows.length > 0
            ) {
                await client.query(
                    'ROLLBACK'
                );

                transacaoIniciada = false;

                return res.status(409).json({
                    erro: 'Esta solicitação já possui uma entrega'
                });
            }

            /* Busca e bloqueia o drone
               durante a operação */

            const droneResultado =
                await client.query(
                    `
                    SELECT
                        id,
                        codigo,
                        status,
                        bateria,
                        capacidade_carga
                    FROM drones
                    WHERE id = $1
                    FOR UPDATE
                    `,
                    [droneId]
                );

            if (
                droneResultado.rows.length === 0
            ) {
                await client.query(
                    'ROLLBACK'
                );

                transacaoIniciada = false;

                return res.status(404).json({
                    erro: 'Drone não encontrado'
                });
            }

            const drone =
                droneResultado.rows[0];

            if (
                drone.status !== 'DISPONIVEL'
            ) {
                await client.query(
                    'ROLLBACK'
                );

                transacaoIniciada = false;

                return res.status(409).json({
                    erro: 'Drone não está disponível'
                });
            }

            /* Cria a entrega */

            const entregaResultado =
                await client.query(
                    `
                    INSERT INTO entregas (
                        solicitacao_id,
                        drone_id,
                        status,
                        data_saida
                    )
                    VALUES (
                        $1,
                        $2,
                        'EM_ENTREGA',
                        CURRENT_TIMESTAMP
                    )
                    RETURNING *
                    `,
                    [
                        solicitacaoId,
                        droneId
                    ]
                );

            /* Drone passa a ficar ocupado */

            await client.query(
                `
                UPDATE drones
                SET status = 'EM_ENTREGA'
                WHERE id = $1
                `,
                [droneId]
            );

            await client.query('COMMIT');

            transacaoIniciada = false;

            return res.status(201).json({
                mensagem:
                    'Entrega criada com sucesso',

                entrega:
                    entregaResultado.rows[0]
            });

        } catch (erro) {
            if (transacaoIniciada) {
                await client.query(
                    'ROLLBACK'
                );
            }

            console.error(
                'Erro ao criar entrega:',
                erro
            );

            if (erro.code === '23505') {
                return res.status(409).json({
                    erro: 'Esta solicitação já possui uma entrega'
                });
            }

            return res.status(500).json({
                erro: 'Erro ao criar entrega'
            });

        } finally {
            client.release();
        }
    }
);

/* =========================
   CONCLUIR ENTREGA
   SOMENTE OPERADOR
========================= */

router.patch(
    '/:id/concluir',
    autenticarToken,
    autorizarTipos('OPERADOR'),
    async (req, res) => {
        const client =
            await pool.connect();

        let transacaoIniciada = false;

        try {
            const entregaId =
                Number(req.params.id);

            if (
                !Number.isInteger(
                    entregaId
                ) ||
                entregaId <= 0
            ) {
                return res.status(400).json({
                    erro: 'ID da entrega inválido'
                });
            }

            await client.query('BEGIN');

            transacaoIniciada = true;

            /* Busca e bloqueia entrega */

            const entregaResultado =
                await client.query(
                    `
                    SELECT
                        id,
                        drone_id,
                        agendamento_id,
                        status
                    FROM entregas
                    WHERE id = $1
                    FOR UPDATE
                    `,
                    [entregaId]
                );

            if (
                entregaResultado.rows.length === 0
            ) {
                await client.query(
                    'ROLLBACK'
                );

                transacaoIniciada = false;

                return res.status(404).json({
                    erro: 'Entrega não encontrada'
                });
            }

            const entrega =
                entregaResultado.rows[0];

            // Entregas de agendamentos usam a transação que também
            // atualiza a bateria e registra o histórico de aprovações.
            if (entrega.agendamento_id !== null) {
                await client.query('ROLLBACK');
                transacaoIniciada = false;
                return res.status(409).json({
                    erro: 'Conclua esta entrega pelo status do agendamento para registrar o consumo de bateria'
                });
            }

            if (
                entrega.status !==
                'EM_ENTREGA'
            ) {
                await client.query(
                    'ROLLBACK'
                );

                transacaoIniciada = false;

                return res.status(409).json({
                    erro: 'Somente entregas em andamento podem ser concluídas'
                });
            }

            /* Finaliza entrega */

            const entregaAtualizada =
                await client.query(
                    `
                    UPDATE entregas
                    SET
                        status = 'ENTREGUE',
                        data_entrega =
                            CURRENT_TIMESTAMP
                    WHERE id = $1
                    RETURNING *
                    `,
                    [entregaId]
                );

            /* Libera o drone */

            if (entrega.drone_id) {
                await client.query(
                    `
                    UPDATE drones
                    SET status =
                        'DISPONIVEL'
                    WHERE id = $1
                    `,
                    [entrega.drone_id]
                );
            }

            await client.query('COMMIT');

            transacaoIniciada = false;

            return res.json({
                mensagem:
                    'Entrega concluída com sucesso',

                entrega:
                    entregaAtualizada.rows[0]
            });

        } catch (erro) {
            if (transacaoIniciada) {
                await client.query(
                    'ROLLBACK'
                );
            }

            console.error(
                'Erro ao concluir entrega:',
                erro
            );

            return res.status(500).json({
                erro: 'Erro ao concluir entrega'
            });

        } finally {
            client.release();
        }
    }
);

module.exports = router;