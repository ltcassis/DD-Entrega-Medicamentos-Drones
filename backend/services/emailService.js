const nodemailer = require('nodemailer');

async function enviarEmail({ destinatario, assunto, mensagem }) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASS) {
    return { enviada: false, erro: 'SMTP não configurado' };
  }
  try {
    const transporte = nodemailer.createTransport({
      host: SMTP_HOST,
      port: Number(SMTP_PORT),
      secure: Number(SMTP_PORT) === 465,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
      connectionTimeout: 7000,
      greetingTimeout: 7000,
      socketTimeout: 10000
    });
    await transporte.sendMail({
      from: SMTP_FROM || SMTP_USER,
      to: destinatario,
      subject: assunto,
      text: mensagem
    });
    return { enviada: true, erro: null };
  } catch (erro) {
    console.error('Falha no SMTP:', erro.message);
    return { enviada: false, erro: erro.message || 'Falha no SMTP' };
  }
}

module.exports = { enviarEmail };
