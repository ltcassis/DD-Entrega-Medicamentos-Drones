# Procedimentos de validação

Os procedimentos abaixo descrevem cenários de teste para o protótipo, em ambiente local com dados fictícios. O registro de aprovação de um cenário exige sua execução e conferência dos resultados observados.

| Cenário | Procedimento | Resultado esperado |
| --- | --- | --- |
| Autenticação | Entrar como operador e paciente e testar recursos protegidos. | Acesso condicionado ao perfil. |
| Cadastro de paciente | Informar CEP de demonstração e número do imóvel. | Dados retornados pelo serviço são exibidos; número é obrigatório. |
| Agendamento | Criar proposta e confirmar pela conta do paciente. | Estado atualizado e ações registradas no histórico. |
| Reagendamento | Solicitar alteração como paciente e propor nova janela como operador. | Nova proposta disponível para confirmação. |
| Conflito de agenda | Tentar reservar um drone em janela já ocupada. | Operação rejeitada, sem duplicar reserva. |
| Localização | Consultar e revisar um endereço fictício/público. | Coordenadas identificadas como verificadas ou não verificadas. |
| Rota | Planejar trajeto para agendamento confirmado. | Distância e tempo estimados apresentados. |
| Bateria | Consultar autonomia com nível de teste insuficiente. | Indicação de inviabilidade energética. |
| Entrega | Percorrer a sequência de estados na data e horário permitidos. | Conclusão registrada e desconto estimado de bateria único. |
| Auditoria | Consultar histórico de aprovações e de bateria. | Eventos identificados por tipo, usuário e horário. |
| Notificação | Enviar mensagem com SMTP configurado. | Resultado de envio registrado e confirmado na caixa de destino. |

A compilação do frontend pode ser avaliada com `npm run build` na pasta `frontend`. Para a API, execute `npm run check` e `npm run diagnostico` na pasta `backend`.

A validação dos cálculos não equivale à homologação do sistema para uso operacional real ou a testes físicos de voo.
