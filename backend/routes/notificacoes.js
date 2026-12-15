const express = require('express');
const pool = require('../db');
const autenticarToken = require('../middlewares/authMiddleware');
const autorizarTipos = require('../middlewares/autorizarTipos');
const { enviarEmail } = require('../services/emailService');

const router = express.Router();
router.use(autenticarToken, autorizarTipos('OPERADOR'));

// Lista somente os metadados operacionais de entrega de e-mail.
router.get('/', async (_req, res) => {
  try {
    const r = await pool.query(`
      SELECT id, agendamento_id, tipo, destinatario, status,
             enviado_em, criado_em, erro
      FROM notificacoes
      WHERE tipo = 'EMAIL'
      ORDER BY id DESC
      LIMIT 100
    `);
    return res.json(r.rows);
  } catch (erro) {
    console.error('Falha ao consultar notificações:', erro);
    return res.status(500).json({ erro: 'Não foi possível consultar as notificações' });
  }
});

// Teste explícito: somente envia para a própria conta SMTP configurada.
// Não recebe endereço arbitrário para evitar uso indevido.
let ultimoTeste = 0;
router.post('/testar-smtp', async (_req, res) => {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return res.status(503).json({
      erro: 'SMTP não configurado. Informe SMTP_HOST, SMTP_USER e SMTP_PASS no .env local.'
    });
  }
  if (Date.now() - ultimoTeste < 60000) {
    return res.status(429).json({ erro: 'Aguarde pelo menos um minuto entre os testes de SMTP.' });
  }
  ultimoTeste = Date.now();
  try {
    const resultado = await enviarEmail({
      destinatario: process.env.SMTP_USER,
      assunto: 'DD - teste de notificação',
      mensagem: 'Mensagem de teste do DD. O envio SMTP foi solicitado pelo operador.'
    });
    if (!resultado.enviada) {
      return res.status(502).json({ erro: resultado.erro || 'Não foi possível enviar o teste.' });
    }
    return res.json({ mensagem: 'Servidor SMTP aceitou a mensagem de teste. Confira a caixa de entrada.' });
  } catch (erro) {
    console.error('Teste SMTP:', erro);
    return res.status(502).json({ erro: 'O teste de SMTP falhou.' });
  }
});

module.exports = router;
