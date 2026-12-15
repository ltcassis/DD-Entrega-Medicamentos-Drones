# Instalação e configuração

Este documento descreve a execução local do protótipo DD.

## Pré-requisitos

- Node.js e npm instalados.
- PostgreSQL ativo, com permissão para criação de banco e execução de SQL.
- Navegador compatível com aplicações React.

## Configuração do banco

### Ambiente novo de demonstração

1. Crie um banco PostgreSQL vazio, por exemplo `tcc_drones`.
2. Execute os arquivos SQL abaixo na sequência indicada, usando o Query Tool do pgAdmin ou cliente equivalente:

   1. `backend/migracoes/00_ESQUEMA_INICIAL_SOMENTE_BANCO_NOVO.sql`
   2. `backend/migracoes/2026_11_09_integracao_final.sql`
   3. `backend/migracoes/2026_11_11_controle_bateria.sql`

**Atenção:** o primeiro arquivo inicializa a estrutura do banco e só deve ser utilizado em um banco novo e vazio. Não o execute sobre bancos que já contenham informações do sistema.

### Ambiente existente

Preserve os dados, faça backup do PostgreSQL e aplique exclusivamente as migrações pendentes. Não recrie o esquema inicial sobre um banco existente.

## Variáveis de ambiente

Na pasta `backend`, copie `.env.example` para `.env` e ajuste a conexão PostgreSQL e o segredo JWT.

```ini
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=DEFINIR_LOCALMENTE
DB_DATABASE=tcc_drones
JWT_SECRET=DEFINIR_SEGREDO_ALEATORIO_FORTE
```

Configure também os parâmetros de origem e, quando necessário, as opções de geocodificação conforme o arquivo de exemplo. O arquivo `.env` deve permanecer fora do controle de versão.

## Servidor

```powershell
cd backend
npm install
npm run diagnostico
npm start
```

## Interface

Em outro terminal:

```powershell
cd frontend
npm install
npm run dev
```

Acesse `http://localhost:5173`. Para verificar a compilação do frontend, use `npm run build` dentro da pasta `frontend`.

## Dados de demonstração

O projeto oferece o script `npm run demo:seed` no backend, restrito a um banco de demonstração. Sua execução exige a variável de ambiente `DD_PERMITIR_SEED_DEMO=SIM`, e pode gerar credenciais de teste no terminal. Desative a variável após a criação dos registros de exemplo.

## Envio de e-mails

O envio de mensagens depende de um servidor SMTP. As variáveis `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` e `SMTP_FROM` podem ser definidas no `.env`. Sem configuração válida, o sistema mantém os registros de tentativa e indica falha de envio, sem simular uma entrega de mensagem bem-sucedida.

## Diagnóstico

A rotina `npm run diagnostico`, executada no backend, permite conferir a conexão, as tabelas essenciais e algumas configurações. Os testes funcionais devem ser realizados conforme [VALIDACAO.md](VALIDACAO.md).
