const express = require('express');
const router = express.Router();
const pool = require('../db');
const bcrypt = require('bcryptjs');

const autenticarToken = require('../middlewares/authMiddleware');
const autorizarTipos = require('../middlewares/autorizarTipos');


router.get(
    '/',
    autenticarToken,
    autorizarTipos('OPERADOR'),
    async (req, res) => {
        try {
            const resultado = await pool.query(`
                SELECT
                    pacientes.id,
                    usuarios.nome,
                    usuarios.email,
                    pacientes.cpf,
                    pacientes.telefone,
                    pacientes.logradouro,
                    pacientes.numero,
                    pacientes.complemento,
                    pacientes.bairro,
                    pacientes.cidade,
                    pacientes.estado,
                    pacientes.cep,
                    pacientes.latitude,
                    pacientes.longitude,
                    pacientes.localizacao_metodo,
                    pacientes.localizacao_confirmada_em,
                    pacientes.mobilidade_reduzida,
                    pacientes.observacoes
                FROM pacientes

                INNER JOIN usuarios
                    ON pacientes.usuario_id = usuarios.id

                WHERE pacientes.ativo = true
                  AND usuarios.ativo = true

                ORDER BY pacientes.id
            `);

            return res.json(resultado.rows);

        } catch (erro) {
            console.error(
                'Erro ao buscar pacientes:',
                erro
            );

            return res.status(500).json({
                erro: 'Erro ao buscar pacientes'
            });
        }
    }
);

/* =========================
   CADASTRAR PACIENTE
   ROTA PÚBLICA DE CADASTRO
========================= */

router.post('/', async (req, res) => {
    const client = await pool.connect();

    let transacaoIniciada = false;

    try {
        let {
            nome,
            email,
            senha,
            cpf,
            telefone,
            logradouro,
            numero,
            complemento,
            bairro,
            cidade,
            estado,
            cep,
            latitude,
            longitude,
            mobilidade_reduzida,
            observacoes
        } = req.body;

        if (
            !nome ||
            !email ||
            !senha ||
            !cpf ||
            !logradouro ||
            !numero ||
            !bairro ||
            !cidade ||
            !estado ||
            !cep
        ) {
            return res.status(400).json({
                erro: 'Preencha todos os campos obrigatórios'
            });
        }

        nome = nome.trim();
        email = email.trim().toLowerCase();
        cpf = cpf.trim();

        if (senha.length < 6) {
            return res.status(400).json({
                erro: 'A senha deve possuir pelo menos 6 caracteres'
            });
        }

        const senhaHash =
            await bcrypt.hash(senha, 10);

        await client.query('BEGIN');

        transacaoIniciada = true;

        const usuarioResultado =
            await client.query(
                `
                INSERT INTO usuarios (
                    nome,
                    email,
                    senha,
                    tipo_usuario
                )
                VALUES (
                    $1,
                    $2,
                    $3,
                    'PACIENTE'
                )
                RETURNING
                    id,
                    nome,
                    email,
                    tipo_usuario
                `,
                [
                    nome,
                    email,
                    senhaHash
                ]
            );

        const usuario =
            usuarioResultado.rows[0];

        const pacienteResultado =
            await client.query(
                `
                INSERT INTO pacientes (
                    usuario_id,
                    cpf,
                    telefone,
                    logradouro,
                    numero,
                    complemento,
                    bairro,
                    cidade,
                    estado,
                    cep,
                    latitude,
                    longitude,
                    mobilidade_reduzida,
                    observacoes
                )
                VALUES (
                    $1, $2, $3, $4, $5,
                    $6, $7, $8, $9, $10,
                    $11, $12, $13, $14
                )
                RETURNING *
                `,
                [
                    usuario.id,
                    cpf,
                    telefone,
                    logradouro,
                    numero,
                    complemento,
                    bairro,
                    cidade,
                    estado,
                    cep,
                    null,
                    null,
                    mobilidade_reduzida,
                    observacoes
                ]
            );

        await client.query('COMMIT');

        transacaoIniciada = false;

        return res.status(201).json({
            mensagem:
                'Paciente cadastrado com sucesso',

            usuario,

            paciente:
                pacienteResultado.rows[0]
        });

    } catch (erro) {
        if (transacaoIniciada) {
            await client.query('ROLLBACK');
        }

        console.error(
            'Erro ao cadastrar paciente:',
            erro
        );

        if (erro.code === '23505') {
            return res.status(409).json({
                erro: 'Email ou CPF já cadastrado'
            });
        }

        return res.status(500).json({
            erro: 'Erro ao cadastrar paciente'
        });

    } finally {
        client.release();
    }
});

/* =========================
   ATUALIZAR PACIENTE
   SOMENTE OPERADOR
========================= */

router.put(
    '/:id',
    autenticarToken,
    autorizarTipos('OPERADOR'),
    async (req, res) => {
        const client =
            await pool.connect();

        let transacaoIniciada = false;

        try {
            const pacienteId =
                Number(req.params.id);

            if (
                !Number.isInteger(pacienteId) ||
                pacienteId <= 0
            ) {
                return res.status(400).json({
                    erro: 'ID do paciente inválido'
                });
            }

            if (!req.body) {
                return res.status(400).json({
                    erro: 'Dados para atualização são obrigatórios'
                });
            }

            let {
                nome,
                email,
                telefone,
                logradouro,
                numero,
                complemento,
                bairro,
                cidade,
                estado,
                cep,
                latitude,
                longitude,
                mobilidade_reduzida,
                observacoes
            } = req.body;

            if (
                !nome ||
                !email ||
                !logradouro ||
                !numero ||
                !bairro ||
                !cidade ||
                !estado ||
                !cep
            ) {
                return res.status(400).json({
                    erro: 'Preencha todos os campos obrigatórios'
                });
            }

            nome = nome.trim();
            email =
                email.trim().toLowerCase();

            await client.query('BEGIN');

            transacaoIniciada = true;

            const pacienteAtual =
                await client.query(
                    `
                    SELECT usuario_id
                    FROM pacientes
                    WHERE id = $1
                      AND ativo = true
                    `,
                    [pacienteId]
                );

            if (
                pacienteAtual.rows.length === 0
            ) {
                await client.query(
                    'ROLLBACK'
                );

                transacaoIniciada = false;

                return res.status(404).json({
                    erro: 'Paciente não encontrado'
                });
            }

            const usuarioId =
                pacienteAtual.rows[0]
                    .usuario_id;

            await client.query(
                `
                UPDATE usuarios
                SET
                    nome = $1,
                    email = $2
                WHERE id = $3
                  AND ativo = true
                `,
                [
                    nome,
                    email,
                    usuarioId
                ]
            );

            const pacienteResultado =
                await client.query(
                    `
                    UPDATE pacientes
                    SET
                        telefone = $1,
                        logradouro = $2,
                        numero = $3,
                        complemento = $4,
                        bairro = $5,
                        cidade = $6,
                        estado = $7,
                        cep = $8,
                        latitude = NULL,
                        longitude = NULL,
                        localizacao_metodo = NULL,
                        localizacao_confirmada_em = NULL,
                        mobilidade_reduzida = $11,
                        observacoes = $12
                    WHERE id = $13
                      AND ativo = true
                    RETURNING *
                    `,
                    [
                        telefone,
                        logradouro,
                        numero,
                        complemento,
                        bairro,
                        cidade,
                        estado,
                        cep,
                        latitude,
                        longitude,
                        mobilidade_reduzida,
                        observacoes,
                        pacienteId
                    ]
                );

            await client.query('COMMIT');

            transacaoIniciada = false;

            return res.json({
                mensagem:
                    'Paciente atualizado com sucesso',

                paciente:
                    pacienteResultado.rows[0]
            });

        } catch (erro) {
            if (transacaoIniciada) {
                await client.query(
                    'ROLLBACK'
                );
            }

            console.error(
                'Erro ao atualizar paciente:',
                erro
            );

            if (erro.code === '23505') {
                return res.status(409).json({
                    erro: 'Email já cadastrado'
                });
            }

            return res.status(500).json({
                erro: 'Erro ao atualizar paciente'
            });

        } finally {
            client.release();
        }
    }
);

/* =========================
   DESATIVAR PACIENTE
   SOMENTE OPERADOR
========================= */

router.delete(
    '/:id',
    autenticarToken,
    autorizarTipos('OPERADOR'),
    async (req, res) => {
        const client =
            await pool.connect();

        let transacaoIniciada = false;

        try {
            const pacienteId =
                Number(req.params.id);

            if (
                !Number.isInteger(pacienteId) ||
                pacienteId <= 0
            ) {
                return res.status(400).json({
                    erro: 'ID do paciente inválido'
                });
            }

            await client.query('BEGIN');

            transacaoIniciada = true;

            const pacienteResultado =
                await client.query(
                    `
                    SELECT usuario_id
                    FROM pacientes
                    WHERE id = $1
                      AND ativo = true
                    FOR UPDATE
                    `,
                    [pacienteId]
                );

            if (
                pacienteResultado.rows.length ===
                0
            ) {
                await client.query(
                    'ROLLBACK'
                );

                transacaoIniciada = false;

                return res.status(404).json({
                    erro: 'Paciente não encontrado'
                });
            }

            const usuarioId =
                pacienteResultado.rows[0]
                    .usuario_id;

            const pacienteAtualizado =
                await client.query(
                    `
                    UPDATE pacientes
                    SET ativo = false
                    WHERE id = $1
                      AND ativo = true
                    RETURNING *
                    `,
                    [pacienteId]
                );

            await client.query(
                `
                UPDATE usuarios
                SET ativo = false
                WHERE id = $1
                `,
                [usuarioId]
            );

            await client.query('COMMIT');

            transacaoIniciada = false;

            return res.json({
                mensagem:
                    'Paciente e usuário desativados com sucesso',

                paciente:
                    pacienteAtualizado.rows[0]
            });

        } catch (erro) {
            if (transacaoIniciada) {
                await client.query(
                    'ROLLBACK'
                );
            }

            console.error(
                'Erro ao desativar paciente:',
                erro
            );

            return res.status(500).json({
                erro: 'Erro ao desativar paciente'
            });

        } finally {
            client.release();
        }
    }
);

// Confirmação manual de localizacao pelo operador no prototipo.
// Não geocodifica silenciosamente nem aceita coordenadas de pacientes sem verificacao.
router.patch('/:id/localizacao', autenticarToken, autorizarTipos('OPERADOR'), async (req, res) => {
  const id = Number(req.params.id);
  const { latitude, longitude, justificativa } = req.body || {};
  const lat = Number(latitude), lon = Number(longitude);
  if (!Number.isSafeInteger(id) || id <= 0 || latitude === '' || longitude === '' ||
      latitude == null || longitude == null || !Number.isFinite(lat) || !Number.isFinite(lon) ||
      lat < -90 || lat > 90 || lon < -180 || lon > 180 ||
      typeof justificativa !== 'string' || justificativa.trim().length < 8) {
    return res.status(400).json({ erro: 'Informe coordenadas válidas e a justificativa de conferência (mínimo 8 caracteres)' });
  }
  try {
    const pendentes = await pool.query(`SELECT a.id FROM agendamentos a
      WHERE a.paciente_id=$1 AND a.status='EM_ENTREGA' LIMIT 1`, [id]);
    if (pendentes.rowCount) return res.status(409).json({ erro: 'Não altere o destino durante uma entrega em andamento' });
    const r = await pool.query(`UPDATE pacientes SET latitude=$1, longitude=$2,
      localizacao_metodo='CONFIRMADA_PELO_OPERADOR', localizacao_confirmada_em=NOW(),
      localizacao_justificativa=$3
      WHERE id=$4 AND ativo=true RETURNING id, latitude, longitude, localizacao_metodo, localizacao_confirmada_em`,
      [lat, lon, `Coordenadas conferidas para demonstracao: ${justificativa.trim()}`, id]);
    if (!r.rowCount) return res.status(404).json({ erro: 'Paciente não encontrado' });
    return res.json({ mensagem: 'Localização registrada pelo operador (simulação)', paciente: r.rows[0] });
  } catch (erro) { console.error(erro); return res.status(500).json({ erro: 'Erro ao salvar localização' }); }
});

module.exports = router;