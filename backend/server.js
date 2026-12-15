
const express = require('express');
const cors = require('cors');

const medicamentosRoutes = require('./routes/medicamentos');
const pacientesRoutes = require('./routes/pacientes');
const solicitacoesRoutes = require('./routes/solicitacoes');
const dronesRoutes = require('./routes/drones');
const entregasRoutes = require('./routes/entregas');
const rotasRoutes = require('./routes/rotas');
const authRoutes = require('./routes/auth');
const notificacoesRoutes = require('./routes/notificacoes');
const planejamentoRotasRoutes = require('./routes/planejamentoRotas');

const autenticarToken = require('./middlewares/authMiddleware');
const autorizarTipos = require('./middlewares/autorizarTipos');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors({
    origin: 'http://localhost:5173',
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json({ limit: '1mb' }));

app.use(
  '/planejamento-rotas',
  autenticarToken,
  autorizarTipos('OPERADOR'),
  planejamentoRotasRoutes
);


app.get('/', (req, res) => {
    res.json({
        sistema: 'DD',
        mensagem: 'API funcionando'
    });
});

app.use('/auth', authRoutes);
app.use('/medicamentos', medicamentosRoutes);
app.use('/pacientes', pacientesRoutes);


app.use('/solicitacoes', solicitacoesRoutes);

app.use(
    '/drones',
    autenticarToken,
    autorizarTipos('OPERADOR'),
    dronesRoutes
);

app.use('/entregas', entregasRoutes);
app.use('/rotas', rotasRoutes);
app.use('/notificacoes', notificacoesRoutes);


const fs = require('fs');
const path = require('path');

const caminhoAgendamentos = path.join(
    __dirname,
    'routes',
    'agendamentos.js'
);

if (fs.existsSync(caminhoAgendamentos)) {
    const agendamentosRoutes = require('./routes/agendamentos');
    app.use('/agendamentos', agendamentosRoutes);
}

app.use((req, res) => {
    res.status(404).json({
        erro: 'Rota não encontrada'
    });
});

app.listen(PORT, () => {
    console.log(`DD rodando na porta ${PORT}`);
});
