const express = require('express');
const router = express.Router();
const pool = require('../db');
const autenticarToken = require('../middlewares/authMiddleware');
const autorizarTipos = require('../middlewares/autorizarTipos');

router.get('/', autenticarToken, async (req, res) => {
    try {
        const resultado = await pool.query(`
            SELECT
                id,
                nome,
                principio_ativo,
                descricao,
                ativo,
                criado_em
            FROM medicamentos
            WHERE ativo = true
            ORDER BY id
        `);

        res.json(resultado.rows);

    } catch (erro) {
        console.error(erro);

        res.status(500).json({
            erro: 'Erro ao buscar medicamentos'
        });
    }
});

router.get('/:id', autenticarToken, async (req, res) => {
    try {
        const { id } = req.params;

        const resultado = await pool.query(
            `
            SELECT
                id,
                nome,
                principio_ativo,
                descricao,
                ativo,
                criado_em
            FROM medicamentos
            WHERE id = $1
              AND ativo = true
            `,
            [id]
        );

        if (resultado.rows.length === 0) {
            return res.status(404).json({
                erro: 'Medicamento não encontrado'
            });
        }

        res.json(resultado.rows[0]);

    } catch (erro) {
        console.error(erro);

        res.status(500).json({
            erro: 'Erro ao buscar medicamento'
        });
    }
});

router.post(
    '/',
    autenticarToken,
    autorizarTipos('OPERADOR'),
    async (req, res) => {
    try {
        const {
            nome,
            principio_ativo,
            descricao
        } = req.body;

        if (!nome) {
            return res.status(400).json({
                erro: 'O nome do medicamento é obrigatório'
            });
        }

        const resultado = await pool.query(
            `
            INSERT INTO medicamentos (
                nome,
                principio_ativo,
                descricao
            )
            VALUES ($1, $2, $3)
            RETURNING *
            `,
            [nome, principio_ativo, descricao]
        );

        res.status(201).json(resultado.rows[0]);

    } catch (erro) {
        console.error(erro);

        res.status(500).json({
            erro: 'Erro ao cadastrar medicamento'
        });
    }
});

router.put(
    '/:id',
    autenticarToken,
    autorizarTipos('OPERADOR'),
    async (req, res) => {
    try {
        const { id } = req.params;

        const {
            nome,
            principio_ativo,
            descricao,
            ativo
        } = req.body;

        if (!nome) {
            return res.status(400).json({
                erro: 'O nome do medicamento é obrigatório'
            });
        }

        const resultado = await pool.query(
            `
            UPDATE medicamentos
            SET
                nome = $1,
                principio_ativo = $2,
                descricao = $3,
                ativo = $4
            WHERE id = $5
            AND ativo = true
            RETURNING *
            `,
            [nome, principio_ativo, descricao, ativo, id]
        );

        if (resultado.rows.length === 0) {
            return res.status(404).json({
                erro: 'Medicamento não encontrado'
            });
        }

        res.json(resultado.rows[0]);

    } catch (erro) {
        console.error(erro);

        res.status(500).json({
            erro: 'Erro ao atualizar medicamento'
        });
    }
});

router.delete(
    '/:id',
    autenticarToken,
    autorizarTipos('OPERADOR'),
    async (req, res) => {
    try {
        const { id } = req.params;

        const resultado = await pool.query(
            `
            UPDATE medicamentos
            SET ativo = false
            WHERE id = $1
            RETURNING *
            `,
            [id]
        );

        if (resultado.rows.length === 0) {
            return res.status(404).json({
                erro: 'Medicamento não encontrado'
            });
        }

        res.json({
            mensagem: 'Medicamento desativado com sucesso',
            medicamento: resultado.rows[0]
        });

    } catch (erro) {
        console.error(erro);

        res.status(500).json({
            erro: 'Erro ao desativar medicamento'
        });
    }
});

module.exports = router;