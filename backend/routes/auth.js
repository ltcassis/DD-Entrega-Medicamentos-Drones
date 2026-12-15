const express = require('express');
const router = express.Router();
const pool = require('../db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');



router.post('/login', async (req, res) => {
    try {
        let { email, senha } = req.body;

        if (!email || !senha) {
            return res.status(400).json({
                erro: 'Email e senha são obrigatórios'
            });
        }

        email = email.trim().toLowerCase();

        if (!process.env.JWT_SECRET) {
            console.error(
                'JWT_SECRET não configurado no arquivo .env'
            );

            return res.status(500).json({
                erro: 'Erro de configuração do servidor'
            });
        }

        const resultado = await pool.query(
            `
            SELECT
                id,
                nome,
                email,
                senha,
                tipo_usuario,
                ativo
            FROM usuarios
            WHERE LOWER(email) = $1
            LIMIT 1
            `,
            [email]
        );

        if (resultado.rows.length === 0) {
            return res.status(401).json({
                erro: 'Email ou senha inválidos'
            });
        }

        const usuario = resultado.rows[0];

        if (!usuario.ativo) {
            return res.status(403).json({
                erro: 'Usuário desativado'
            });
        }

        const senhaCorreta =
            await bcrypt.compare(
                senha,
                usuario.senha
            );

        if (!senhaCorreta) {
            return res.status(401).json({
                erro: 'Email ou senha inválidos'
            });
        }

        if (
            usuario.tipo_usuario !== 'PACIENTE' &&
            usuario.tipo_usuario !== 'OPERADOR'
        ) {
            return res.status(403).json({
                erro: 'Perfil de usuário inválido'
            });
        }

        const token = jwt.sign(
            {
                id: usuario.id,
                tipo_usuario:
                    usuario.tipo_usuario
            },
            process.env.JWT_SECRET,
            {
                expiresIn: '8h'
            }
        );

        return res.status(200).json({
            mensagem:
                'Login realizado com sucesso',

            usuario: {
                id: usuario.id,
                nome: usuario.nome,
                email: usuario.email,
                tipo_usuario:
                    usuario.tipo_usuario
            },

            token
        });

    } catch (erro) {
        console.error(
            'Erro no login:',
            erro
        );

        return res.status(500).json({
            erro: 'Erro ao realizar login'
        });
    }
});

module.exports = router;