# DD — Sistema de Agendamento e Acompanhamento de Entregas de Medicamentos por Drones

**Trabalho de Conclusão de Curso — Tecnologia em Análise e Desenvolvimento de Sistemas**  
**Instituto Federal de Educação, Ciência e Tecnologia de São Paulo (IFSP)**

O **DD** é um protótipo de aplicação web voltado ao planejamento e ao acompanhamento de entregas de medicamentos destinadas a pessoas com mobilidade reduzida. O sistema organiza o cadastro de pacientes, o agendamento, a confirmação de recebimento, o planejamento estimado de rotas e a gestão operacional dos drones.

> **Escopo:** simulação acadêmica de processos logísticos. O software não pilota aeronaves, não coleta telemetria em tempo real e não emite autorizações aeronáuticas.

## Funcionalidades

- Autenticação com JWT e controle de acesso por perfis de operador e paciente.
- Cadastro de pacientes, consulta de CEP e indicação do número do imóvel.
- Criação, confirmação e reagendamento de propostas de entrega.
- Controle de solicitações, medicamentos, drones e estados das entregas.
- Planejamento de trajetos com estimativa de distância e tempo de deslocamento.
- Verificação de disponibilidade e autonomia estimada dos drones.
- Registro de leituras de bateria, recargas e descontos estimados após entregas.
- Histórico de aprovações e registros de notificações por e-mail.

## Tecnologias

| Camada | Tecnologias |
| --- | --- |
| Interface | React, TypeScript e Vite |
| Servidor | Node.js e Express |
| Banco de dados | PostgreSQL |
| Autenticação | JWT |
| E-mail | Nodemailer / SMTP configurável |

## Estrutura do repositório

```text
DD-Entrega-Medicamentos-Drones/
├── backend/
│   ├── migracoes/
│   ├── routes/
│   ├── middlewares/
│   ├── services/
│   └── scripts/
├── frontend/
│   ├── public/
│   └── src/
├── docs/
│   ├── INSTALACAO.md
│   ├── ESPECIFICACAO_TECNICA.md
│   └── VALIDACAO.md
└── README.md
```

## Execução local

**Pré-requisitos:** Node.js, npm e PostgreSQL.

1. Configure o banco de dados e as variáveis de ambiente conforme a [documentação de instalação](docs/INSTALACAO.md).
2. Em um terminal, inicie o backend:

   ```powershell
   cd backend
   npm install
   npm run diagnostico
   npm start
   ```

3. Em outro terminal, inicie a interface:

   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

4. A interface de desenvolvimento estará disponível em `http://localhost:5173`, e a API em `http://localhost:3000` (salvo alteração das configurações).

## Documentação

- [Instalação e configuração](docs/INSTALACAO.md)
- [Especificação técnica e limitações](docs/ESPECIFICACAO_TECNICA.md)
- [Procedimentos de validação](docs/VALIDACAO.md)

## Observações técnicas

As estimativas de rota e bateria utilizam parâmetros ilustrativos e não substituem a validação física do equipamento nem o planejamento de voo. A confirmação de recebimento pelo paciente representa uma decisão administrativa no sistema, não uma autorização de operação aérea. O envio de e-mails depende de configuração SMTP local.

**Privacidade e segurança:** credenciais, dados de pacientes reais e arquivos locais do PostgreSQL não integram o repositório. Utilize dados fictícios nos testes.
