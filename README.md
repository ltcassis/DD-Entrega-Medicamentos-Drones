# DD — Sistema de Agendamento e Acompanhamento de Entregas de Medicamentos por Drones

Protótipo acadêmico de software para organizar propostas de entrega de medicamentos a pacientes com mobilidade reduzida. O projeto **não realiza voos**, não possui telemetria de drone e não emite autorizações aeronáuticas.

## Funcionalidades

- Autenticação JWT e perfis **operador** e **paciente**.
- Cadastro de pacientes com consulta de CEP, número informado manualmente e gerenciamento de localização.
- Agendamento, confirmação de recebimento, solicitação de reagendamento e acompanhamento de entregas.
- Planejamento de trajetos com distância estimada por Haversine e tempo simulado.
- Consulta de disponibilidade, consumo estimado, reserva e histórico de bateria dos drones.
- Registro de decisões operacionais e histórico de notificações por e-mail (SMTP opcional).

## Tecnologias

- **Frontend:** React, TypeScript e Vite.
- **Backend:** Node.js, Express e JWT.
- **Banco:** PostgreSQL.

## Como executar no Windows

1. Instale Node.js e PostgreSQL; crie um banco local e aplique as migrações em `backend/migracoes/`. Consulte `ENTREGA_FINAL_LEIA_AQUI.md` antes de usar um banco já existente.
2. Copie `backend/.env.example` para `backend/.env` e preencha os valores locais. **Nunca publique o `.env` nem compartilhe senhas.**
3. Em um terminal, execute:

   ```powershell
   cd backend
   npm.cmd install
   npm.cmd run diagnostico
   npm.cmd start
   ```

4. Em outro terminal:

   ```powershell
   cd frontend
   npm.cmd install
   npm.cmd run dev
   ```

5. Acesse `http://localhost:5173/`. O backend usa `http://localhost:3000/`.

## Testes e demonstração

Leia `docs/TESTE_FINAL_DO_SISTEMA.md` para conferir autenticação, agendamentos, rotas, bateria, histórico e notificações. Não utilize endereços ou dados pessoais de pacientes reais em serviços públicos de geocodificação.

## Limites do protótipo

Distância e autonomia são estimativas baseadas em hipóteses configuradas e não substituem aferições, planos operacionais ou autorizações reais. A utilização de SMTP exige credenciais locais.

## Documentação

- [Guia de instalação](ENTREGA_FINAL_LEIA_AQUI.md)
- [Roteiro de testes](docs/TESTE_FINAL_DO_SISTEMA.md)
- [Demonstração](docs/ROTEIRO_DEMONSTRACAO.md)
- [Fundamentação e limitações](docs/FUNDAMENTACAO_E_LIMITACOES.md)

**Projeto de conclusão de curso — Análise e Desenvolvimento de Sistemas.**