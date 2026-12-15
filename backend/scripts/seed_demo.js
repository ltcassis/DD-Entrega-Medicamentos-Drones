// Executar SOMENTE em banco de demonstração; não inserir em dados reais.
// node scripts/seed_demo.js
require('dotenv').config();
const bcrypt = require('bcryptjs');
const { randomBytes } = require('node:crypto');
const pool = require('../db');

async function executar() {
  if (process.env.DD_PERMITIR_SEED_DEMO !== 'SIM') {
    throw new Error('Ative DD_PERMITIR_SEED_DEMO=SIM no .env SOMENTE de um banco novo de demonstração.');
  }
  const senha = process.env.DD_SENHA_DEMO || randomBytes(12).toString('base64url');
  const hash = await bcrypt.hash(senha, 10);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const usuario = async (nome, email, tipo) => {
      const r = await client.query(`
        INSERT INTO usuarios (nome,email,senha,tipo_usuario)
        VALUES ($1,$2,$3,$4)
        ON CONFLICT (email) DO NOTHING
        RETURNING id`, [nome,email,hash,tipo]);
      if (r.rowCount) return r.rows[0].id;
      const existente = await client.query('SELECT id FROM usuarios WHERE email=$1', [email]);
      return existente.rows[0].id;
    };
    await usuario('Operador DD (demonstração)', 'operador.demo@example.invalid', 'OPERADOR');
    const pac = await usuario('Paciente DD (demonstração)', 'paciente.demo@example.invalid', 'PACIENTE');
    await client.query(`
      INSERT INTO pacientes
        (usuario_id,cpf,logradouro,numero,bairro,cidade,estado,cep,
         latitude,longitude,mobilidade_reduzida,observacoes)
      VALUES ($1,'00000000000','Endereço fictício','10','Centro',
        'Jacareí','SP','12327000',-23.30530000,-45.96580000,true,
        'CADASTRO FICTÍCIO — NÃO É ENDEREÇO PARA ENTREGA REAL')
      ON CONFLICT (cpf) DO NOTHING`, [pac]);
    await client.query(`
      INSERT INTO medicamentos (nome, principio_ativo, descricao)
      SELECT 'Medicamento de teste', 'SIMULAÇÃO', 'Item fictício para demonstração'
      WHERE NOT EXISTS (SELECT 1 FROM medicamentos WHERE nome='Medicamento de teste')`);
    await client.query(`
      INSERT INTO drones (codigo, modelo, status, capacidade_carga, bateria)
      VALUES ('DRN-DEMO','Modelo demonstrativo','DISPONIVEL',1.000,100)
      ON CONFLICT (codigo) DO NOTHING`);
    await client.query('COMMIT');
    console.log('\nCONTAS DE TESTE — não usar com dados reais.');
    console.log('Operador: operador.demo@example.invalid');
    console.log('Paciente: paciente.demo@example.invalid');
    console.log('Senha gerada nesta execução: ' + senha);
    console.log('Se os usuários já existiam, a senha anterior NÃO foi modificada.');
  } catch (erro) {
    try { await client.query('ROLLBACK'); } catch (_) {}
    throw erro;
  } finally { client.release(); await pool.end(); }
}
executar().catch(e => { console.error(e.message); process.exit(1); });
