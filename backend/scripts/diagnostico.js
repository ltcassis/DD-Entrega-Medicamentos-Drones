// Checagem não destrutiva do ambiente local do DD.
// node scripts/diagnostico.js
require('dotenv').config();
const pool = require('../db');

const tabelas = [
  'usuarios', 'pacientes', 'medicamentos', 'drones',
  'solicitacoes', 'itens_solicitacao', 'agendamentos',
  'entregas', 'rotas', 'notificacoes', 'historico_aprovacoes',
  'drone_bateria_movimentos'
];

async function main() {
  let falhas = 0;
  const ok = (titulo, valido, detalhe='') => {
    console.log(`${valido ? '[OK]' : '[FALTA]'} ${titulo}${detalhe ? ': ' + detalhe : ''}`);
    if (!valido) falhas++;
  };
  console.log('DD | Diagnóstico local (não altera dados)\n');
  ok('Segredo de autenticação', Boolean(process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 20),
    'JWT_SECRET deve ter pelo menos 20 caracteres');
  const lat = Number(process.env.ORIGEM_LATITUDE), lon = Number(process.env.ORIGEM_LONGITUDE);
  ok('Coordenadas da origem', process.env.ORIGEM_LATITUDE !== undefined &&
    process.env.ORIGEM_LONGITUDE !== undefined && Number.isFinite(lat) && Number.isFinite(lon) &&
    lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180);
  try {
    const teste = await pool.query('SELECT current_database() AS nome');
    ok('Conexão PostgreSQL', true, teste.rows[0].nome);
    const r = await pool.query(`
      SELECT t.nome, to_regclass('public.' || t.nome) AS existente
      FROM unnest($1::text[]) AS t(nome)
    `, [tabelas]);
    for (const row of r.rows) ok('Tabela ' + row.nome, Boolean(row.existente));
  } catch (e) {
    ok('Conexão PostgreSQL', false, e.code || e.message);
  } finally {
    await pool.end();
  }
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    console.log('[INFO] SMTP configurado; use a aba Notificações para testar o envio real.');
  } else {
    console.log('[PENDENTE] SMTP não configurado: notificações ficam registradas como FALHA.');
  }
  console.log('\n' + (falhas ? `${falhas} problema(s) de configuração a corrigir.` : 'Estrutura local verificada. Execute os testes de uso pela interface.'));
  process.exitCode = falhas ? 1 : 0;
}
main().catch(e => { console.error(e.message); process.exitCode=1; });
