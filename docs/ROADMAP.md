# Roadmap do produto — Ki Sabor

Última atualização: 12/12/2026.

Este roadmap separa a fundação operacional que pode ser comprovada no repositório das evoluções que ainda dependem de implementação, homologação ou credenciais autorizadas. Ele não substitui os critérios de aceite da V1.

## Princípios de evolução

- Preservar o monólito modular Express/MySQL enquanto ele atender à operação, evitando migrações tecnológicas sem ganho comprovado.
- Manter o banco como fonte de verdade para pedidos, pagamentos, disponibilidade e auditoria.
- Tratar interfaces por papel: cliente, garçom, caixa, cozinha, pizzaiolo, expedição e gestão possuem necessidades diferentes.
- Não anunciar integrações externas, IA ou pagamentos como funcionais antes de terem contrato, credenciais autorizadas e testes reais.
- Evoluir por migrations compatíveis, testes e documentação; nunca por reset de uma base existente.

## V1 — Fundação operacional e comanda digital

### Já existe no código

- Autenticação por código/PIN, sessão, CSRF e autorização por função.
- Produtos, tamanhos, pizzas com até quatro sabores, bordas e cálculo monetário no backend.
- Pedidos de mesa, assistidos, balcão, telefone, retirada e entrega.
- Caixa, pagamentos, agrupamento/separação/transferência de mesas e auditoria de ações relevantes.
- KDS para cozinha e pizzaiolos; o Caixa atende as bebidas e a Expedição identifica as pizzas por mesa e libera o pedido para os garçons.
- Cardápio por QR com duas escolhas: consulta e chamada à equipe ou pedido direto opcional pelo celular.
- Momento de serviço por item (`Levar agora` ou `Junto com a pizza`), fila de entrega no Caixa/Garçom e confirmação individual de entrega.
- Experiência responsiva de garçom em `/garcom`, com rascunho persistido em IndexedDB.

### Necessário para declarar a V1 concluída

| Frente | Estado | Próximo resultado verificável |
| --- | --- | --- |
| Garçom | Parcial | Interface responsiva dedicada ao papel `WAITER` existe em `/garcom`; login, chamado e entrega verificados no navegador e MySQL locais. Falta um turno com a equipe. |
| Mapa de mesas | Parcial | Estados operacionais claros, busca, abertura de comanda e ações concorrentes testadas. |
| Pedidos | Parcial | Fluxos de adicionais, retirada de ingredientes e cancelamento autorizado revisados de ponta a ponta. |
| KDS | Parcial | Cozinha e pizzaiolos têm filas próprias. As bebidas ficam na fila do Caixa. A migration `021_cashier_handles_drinks.sql` transfere o papel antigo de Bar para Caixa. Falta exercitar a operação simultânea após a atualização do banco. |
| Sincronização | Pendente | Contrato de eventos, reconciliação após reconexão e confirmação de recebimento sem depender exclusivamente de mensagens em tempo real. |
| Contingência | Parcial | Rascunho do garçom é preservado no dispositivo; catálogo em cache, fila de transmissão, status de conectividade e reconciliação seguem pendentes. |
| QR e entrega de salão | Parcial | Consulta/chamada à equipe e pedido direto são implementados; a API controla `NOW`/`WITH_PIZZA` por item e o painel mostra a pendência por mesa. O ciclo passou no navegador e MySQL locais. Falta validar impressão e escaneamento físico. |
| Qualidade | Parcial | Fluxos integrados com MySQL/Docker, E2E de navegador, permissões e relatório de resultados. |
| Documentação | Em andamento | Arquitetura, design system, pesquisa, testes e instruções locais mantidos consistentes com o código. |

## V2 — Reconhecimento de voz assistido

Objetivo: ajudar o garçom a registrar pedidos após uma ação explícita de gravação.

Pré-condições:

- Tela de garçom funcional e alternativa manual equivalente.
- Consentimento claro, política de descarte de áudio e documentação de privacidade.
- Provedor selecionado por avaliação técnica atualizada, com custo, disponibilidade em português brasileiro e tratamento de falhas.
- Transcrição sempre revisável antes de qualquer ação no pedido.

## V3 — Interpretação estruturada de pedidos

Objetivo: converter linguagem natural em rascunho estruturado, nunca em pedido confirmado automaticamente.

Guardrails obrigatórios:

- Schema validado pelo backend contra o catálogo e a disponibilidade reais.
- Preço calculado exclusivamente pelo motor do servidor.
- Proibição de inventar produtos, ingredientes, valores ou operações administrativas.
- Confirmação humana obrigatória antes de persistir o pedido.

## V4 — Inteligência operacional e integrações

Objetivo: evoluir estoque, fichas técnicas, indicadores e integrações autorizadas a partir de dados reais.

Dependências:

- Eventos e auditoria confiáveis da V1.
- Dados de produto/produção com qualidade suficiente para relatórios.
- Contratos e credenciais válidos para cada parceiro externo.

## V5 — Plataforma SaaS

Objetivo: suportar múltiplos estabelecimentos com isolamento de dados, configuração própria e operação escalável.

Decisões que devem ocorrer somente no momento adequado:

- Estratégia multiempresa e isolamento de tenant.
- Gestão de planos, filiais, identidade visual e custos de IA.
- Infraestrutura compartilhada, monitoramento e suporte comercial.

## Marcos de entrega

1. **Marco A — Homologar garçom e mesas:** fluxo responsivo do papel `WAITER` contra API e MySQL reais.
2. **Marco B — Homologar produção completa:** cozinha e pizzaiolos recebem os itens corretos, Caixa atende bebidas e Expedição encaminha pizzas aos garçons.
3. **Marco C — Resiliência:** pedidos pendentes, reconciliação e recuperação de conexão comprovadas por testes.
4. **Marco D — Homologação V1:** Docker/MySQL, testes integrados, E2E e revisão de segurança concluídos com evidências em `docs/TEST_REPORT.md`.
