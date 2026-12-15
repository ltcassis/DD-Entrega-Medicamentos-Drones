const jwt = require('jsonwebtoken');
const pool = require('../db');

async function autenticarToken(req, res, next) {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
        return res.status(401).json({
            erro: 'Token de autenticação não fornecido'
        });
    }

    const partes = authHeader.split(' ');

    if (partes.length !== 2 || partes[0] !== 'Bearer') {
        return res.status(401).json({
            erro: 'Formato de token inválido'
        });
    }

    const token = partes[1];

    try {
        const dadosToken = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        const resultado = await pool.query(
            `
            SELECT
                id,
                tipo_usuario,
                ativo
            FROM usuarios
            WHERE id = $1
            `,
            [dadosToken.id]
        );

        if (resultado.rows.length === 0) {
            return res.status(401).json({
                erro: 'Usuário não encontrado'
            });
        }

        const usuario = resultado.rows[0];

        if (!usuario.ativo) {
            return res.status(403).json({
                erro: 'Usuário desativado'
            });
        }

        req.usuario = {
            id: usuario.id,
            tipo_usuario: usuario.tipo_usuario
        };

        next();

    } catch (erro) {
        return res.status(401).json({
            erro: 'Token inválido ou expirado'
        });
    }
}

module.exports = autenticarToken;