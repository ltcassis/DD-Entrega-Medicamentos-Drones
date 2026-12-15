const express = require('express');
const router = express.Router();
const pool = require('../db');

const autenticarToken = require('../middlewares/authMiddleware');
const autorizarTipos = require('../middlewares/autorizarTipos');

/* =========================
   LISTAR SOLICITAÇÕES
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
                        solicitacoes.id,
                        solicitacoes.status,
                        solicitacoes.data_solicitacao,
                        solicitacoes.observacoes,
                        pacientes.id AS paciente_id,
                        usuarios.nome AS paciente_nome
                    FROM solicitacoes

                    INNER JOIN pacientes
                        ON solicitacoes.paciente_id = pacientes.id

                    INNER JOIN usuarios
                        ON pacientes.usuario_id = usuarios.id

                    ORDER BY solicitacoes.id
                `);

            } else if (
                req.usuario.tipo_usuario === 'PACIENTE'
            ) {
                resultado = await pool.query(
                    `
                    SELECT
                        solicitacoes.id,
                        solicitacoes.status,
                        solicitacoes.data_solicitacao,
                        solicitacoes.observacoes,
                        pacientes.id AS paciente_id,
                        usuarios.nome AS paciente_nome
                    FROM solicitacoes

                    INNER JOIN pacientes
                        ON solicitacoes.paciente_id = pacientes.id

                    INNER JOIN usuarios
                        ON pacientes.usuario_id = usuarios.id

                    WHERE pacientes.usuario_id = $1

                    ORDER BY solicitacoes.id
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
                'Erro ao buscar solicitações:',
                erro
            );

            return res.status(500).json({
                erro: 'Erro ao buscar solicitações'
            });
        }
    }
);

/* =========================
   BUSCAR SOLICITAÇÃO
========================= */

router.get(
    '/:id',
    autenticarToken,
    async (req, res) => {
        try {
            const solicitacaoId =
                Number(req.params.id);

            if (
                !Number.isInteger(solicitacaoId) ||
                solicitacaoId <= 0
            ) {
                return res.status(400).json({
                    erro: 'ID da solicitação inválido'
                });
            }

            let solicitacaoResultado;

            if (
                req.usuario.tipo_usuario === 'OPERADOR'
            ) {
                solicitacaoResultado =
                    await pool.query(
                        `
                        SELECT
                            solicitacoes.id,
                            solicitacoes.status,
                            solicitacoes.data_solicitacao,
                            solicitacoes.observacoes,
                            pacientes.id AS paciente_id,
                            usuarios.nome AS paciente_nome
                        FROM solicitacoes

                        INNER JOIN pacientes
                            ON solicitacoes.paciente_id = pacientes.id

                        INNER JOIN usuarios
                            ON pacientes.usuario_id = usuarios.id

                        WHERE solicitacoes.id = $1
                        `,
                        [solicitacaoId]
                    );

            } else if (
                req.usuario.tipo_usuario === 'PACIENTE'
            ) {
                solicitacaoResultado =
                    await pool.query(
                        `
                        SELECT
                            solicitacoes.id,
                            solicitacoes.status,
                            solicitacoes.data_solicitacao,
                            solicitacoes.observacoes,
                            pacientes.id AS paciente_id,
                            usuarios.nome AS paciente_nome
                        FROM solicitacoes

                        INNER JOIN pacientes
                            ON solicitacoes.paciente_id = pacientes.id

                        INNER JOIN usuarios
                            ON pacientes.usuario_id = usuarios.id

                        WHERE solicitacoes.id = $1
                          AND pacientes.usuario_id = $2
                        `,
                        [
                            solicitacaoId,
                            req.usuario.id
                        ]
                    );

            } else {
                return res.status(403).json({
                    erro: 'Usuário sem permissão'
                });
            }

            if (
                solicitacaoResultado.rows.length === 0
            ) {
                return res.status(404).json({
                    erro: 'Solicitação não encontrada'
                });
            }

            const itensResultado =
                await pool.query(
                    `
                    SELECT
                        itens_solicitacao.id,
                        itens_solicitacao.quantidade,
                        medicamentos.id AS medicamento_id,
                        medicamentos.nome,
                        medicamentos.principio_ativo
                    FROM itens_solicitacao

                    INNER JOIN medicamentos
                        ON itens_solicitacao.medicamento_id = medicamentos.id

                    WHERE itens_solicitacao.solicitacao_id = $1

                    ORDER BY itens_solicitacao.id
                    `,
                    [solicitacaoId]
                );

            return res.json({
                ...solicitacaoResultado.rows[0],
                itens: itensResultado.rows
            });

        } catch (erro) {
            console.error(
                'Erro ao buscar solicitação:',
                erro
            );

            return res.status(500).json({
                erro: 'Erro ao buscar solicitação'
            });
        }
    }
);

/* =========================
   CRIAR SOLICITAÇÃO
========================= */

router.post(
    '/',
    autenticarToken,
    async (req, res) => {
        const client = await pool.connect();

        let transacaoIniciada = false;

        try {
            let {
                paciente_id,
                observacoes,
                itens
            } = req.body;

            /* PACIENTE:
               paciente_id vem do token,
               nunca do frontend */

            if (
                req.usuario.tipo_usuario === 'PACIENTE'
            ) {
                const pacienteDoUsuario =
                    await client.query(
                        `
                        SELECT id
                        FROM pacientes
                        WHERE usuario_id = $1
                          AND ativo = true
                        `,
                        [req.usuario.id]
                    );

                if (
                    pacienteDoUsuario.rows.length === 0
                ) {
                    return res.status(404).json({
                        erro: 'Paciente não encontrado ou inativo'
                    });
                }

                paciente_id =
                    pacienteDoUsuario.rows[0].id;

            } else if (
                req.usuario.tipo_usuario !== 'OPERADOR'
            ) {
                return res.status(403).json({
                    erro: 'Usuário sem permissão'
                });
            }

            const pacienteId =
                Number(paciente_id);

            if (
                !Number.isInteger(pacienteId) ||
                pacienteId <= 0
            ) {
                return res.status(400).json({
                    erro: 'Paciente inválido'
                });
            }

            if (
                !Array.isArray(itens) ||
                itens.length === 0
            ) {
                return res.status(400).json({
                    erro: 'A solicitação deve possuir pelo menos um medicamento'
                });
            }

            /* Valida todos os itens antes
               de iniciar a transação */

            for (const item of itens) {
                const medicamentoId =
                    Number(item.medicamento_id);

                const quantidade =
                    Number(item.quantidade);

                if (
                    !Number.isInteger(medicamentoId) ||
                    medicamentoId <= 0
                ) {
                    return res.status(400).json({
                        erro: 'Medicamento inválido'
                    });
                }

                if (
                    !Number.isInteger(quantidade) ||
                    quantidade <= 0
                ) {
                    return res.status(400).json({
                        erro: 'A quantidade do medicamento deve ser um número inteiro maior que zero'
                    });
                }
            }

            await client.query('BEGIN');

            transacaoIniciada = true;

            const pacienteResultado =
                await client.query(
                    `
                    SELECT pacientes.id
                    FROM pacientes

                    INNER JOIN usuarios
                        ON pacientes.usuario_id = usuarios.id

                    WHERE pacientes.id = $1
                      AND pacientes.ativo = true
                      AND usuarios.ativo = true
                    `,
                    [pacienteId]
                );

            if (
                pacienteResultado.rows.length === 0
            ) {
                await client.query('ROLLBACK');

                transacaoIniciada = false;

                return res.status(404).json({
                    erro: 'Paciente não encontrado ou inativo'
                });
            }

            const solicitacaoResultado =
                await client.query(
                    `
                    INSERT INTO solicitacoes (
                        paciente_id,
                        observacoes
                    )
                    VALUES ($1, $2)
                    RETURNING *
                    `,
                    [
                        pacienteId,
                        observacoes
                    ]
                );

            const solicitacao =
                solicitacaoResultado.rows[0];

            const itensCriados = [];

            for (const item of itens) {
                const medicamentoId =
                    Number(item.medicamento_id);

                const quantidade =
                    Number(item.quantidade);

                const medicamentoResultado =
                    await client.query(
                        `
                        SELECT id
                        FROM medicamentos
                        WHERE id = $1
                          AND ativo = true
                        `,
                        [medicamentoId]
                    );

                if (
                    medicamentoResultado.rows.length === 0
                ) {
                    await client.query(
                        'ROLLBACK'
                    );

                    transacaoIniciada = false;

                    return res.status(400).json({
                        erro: 'Medicamento não encontrado ou inativo'
                    });
                }

                const itemResultado =
                    await client.query(
                        `
                        INSERT INTO itens_solicitacao (
                            solicitacao_id,
                            medicamento_id,
                            quantidade
                        )
                        VALUES ($1, $2, $3)
                        RETURNING *
                        `,
                        [
                            solicitacao.id,
                            medicamentoId,
                            quantidade
                        ]
                    );

                itensCriados.push(
                    itemResultado.rows[0]
                );
            }

            await client.query('COMMIT');

            transacaoIniciada = false;

            return res.status(201).json({
                mensagem:
                    'Solicitação criada com sucesso',

                solicitacao,

                itens: itensCriados
            });

        } catch (erro) {
            if (transacaoIniciada) {
                await client.query(
                    'ROLLBACK'
                );
            }

            console.error(
                'Erro ao criar solicitação:',
                erro
            );

            return res.status(500).json({
                erro: 'Erro ao criar solicitação'
            });

        } finally {
            client.release();
        }
    }
);

/* =========================
   ALTERAR STATUS
   SOMENTE OPERADOR
========================= */

router.patch(
    '/:id/status',
    autenticarToken,
    autorizarTipos('OPERADOR'),
    async (req, res) => {
        try {
            const solicitacaoId =
                Number(req.params.id);

            const { status } = req.body;

            if (
                !Number.isInteger(solicitacaoId) ||
                solicitacaoId <= 0
            ) {
                return res.status(400).json({
                    erro: 'ID da solicitação inválido'
                });
            }

            const statusPermitidos = [
                'APROVADA',
                'REJEITADA'
            ];

            if (
                !statusPermitidos.includes(status)
            ) {
                return res.status(400).json({
                    erro: 'Status inválido'
                });
            }

            const solicitacaoAtual =
                await pool.query(
                    `
                    SELECT status
                    FROM solicitacoes
                    WHERE id = $1
                    `,
                    [solicitacaoId]
                );

            if (
                solicitacaoAtual.rows.length === 0
            ) {
                return res.status(404).json({
                    erro: 'Solicitação não encontrada'
                });
            }

            if (
                solicitacaoAtual.rows[0].status !==
                'PENDENTE'
            ) {
                return res.status(409).json({
                    erro: 'Somente solicitações pendentes podem ter o status alterado'
                });
            }

            const resultado =
                await pool.query(
                    `
                    UPDATE solicitacoes
                    SET status = $1
                    WHERE id = $2
                      AND status = 'PENDENTE'
                    RETURNING *
                    `,
                    [
                        status,
                        solicitacaoId
                    ]
                );

            if (
                resultado.rows.length === 0
            ) {
                return res.status(409).json({
                    erro: 'A solicitação já foi alterada'
                });
            }

            return res.json({
                mensagem:
                    'Status da solicitação atualizado com sucesso',

                solicitacao:
                    resultado.rows[0]
            });

        } catch (erro) {
            console.error(
                'Erro ao atualizar status da solicitação:',
                erro
            );

            return res.status(500).json({
                erro: 'Erro ao atualizar status da solicitação'
            });
        }
    }
);

module.exports = router;