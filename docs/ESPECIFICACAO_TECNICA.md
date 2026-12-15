# Especificação técnica

## Finalidade e escopo

O DD é um protótipo acadêmico de organização de entregas de medicamentos por drones para pacientes com mobilidade reduzida. A aplicação administra informações e estados de entrega; não controla aeronaves físicas.

## Arquitetura

A interface utiliza React e TypeScript, com servidor de desenvolvimento Vite. A API é construída com Node.js e Express, persistindo os dados em PostgreSQL. As operações são protegidas por autenticação JWT e regras de autorização por perfil.

As entidades implementadas incluem usuários, pacientes, medicamentos, drones, solicitações, agendamentos, entregas, rotas, histórico de aprovações, notificações e movimentações de bateria.

## Agendamento e aprovações

O operador apresenta uma proposta de agendamento, e o paciente pode confirmá-la ou solicitar reagendamento. O histórico registra autor, papel, ação e data/hora das decisões posteriores à criação da estrutura de auditoria. Confirmações internas não constituem autorização aeronáutica.

## Endereçamento e geocodificação

A consulta de CEP fornece dados de logradouro, bairro, município e UF, enquanto o número do imóvel é informado manualmente. Como serviços de geocodificação podem não identificar o número exato, o software permite a confirmação manual do ponto de demonstração. Coordenadas não verificadas devem ser tratadas como estimativas.

A utilização de serviços públicos de geocodificação para dados pessoais reais requer avaliação de privacidade e adequação técnica; a demonstração deve utilizar locais públicos ou fictícios.

## Distância e tempo

O trajeto é estimado pela distância geodésica em linha reta, calculada com a fórmula de Haversine, utilizando raio terrestre aproximado de 6.371 km. A previsão de deslocamento utiliza velocidade hipotética de 30 km/h e não representa o tempo operacional completo de uma entrega.

## Gestão de bateria

O protótipo utiliza consumo estimado de **5 pontos percentuais por quilômetro** e considera a distância de ida e volta. A reserva simulada é de **20 pontos percentuais**:

```text
distancia_total = 2 × distancia_ida
consumo_estimado = distancia_total × 5
bateria_minima = consumo_estimado + 20
```

A viabilidade exige que a bateria cadastrada seja igual ou superior à bateria mínima. O operador pode registrar leituras e recargas. Ao concluir uma entrega pelo fluxo de agendamento, o consumo estimado é descontado e registrado uma única vez. O valor é arredondado para cima quando atualizado em campo de percentual inteiro, o que evita subestimar o consumo registrado.

Esses parâmetros são hipóteses de simulação, não medições de um modelo específico de drone. O registro no banco não representa telemetria em tempo real.

## Notificações

O sistema mantém registros de notificações e utiliza SMTP quando há configuração disponível. A ausência de credenciais ou falha de conexão impede a confirmação de envio bem-sucedido, sem reverter o agendamento.

## Limitações

O DD não implementa controle físico de voo, detecção de obstáculos, meteorologia, canais operacionais de tráfego aéreo, medições energéticas reais nem integração com sistemas oficiais de autorização. A aplicação constitui uma prova de conceito de software, e sua utilização em operações reais dependeria de desenvolvimento, verificações e autorizações adicionais.
