# Continuação operacional do Codex

## P3 — Pagamento parcial

Implementado o recebimento parcial na interface de mesas e no balcão. O painel de mesas mostra valores recebidos e saldo. O serviço calcula o adicional opcional de 10% sobre o consumo original dos pedidos selecionados, cobrando-o apenas na quitação. Essa regra precisa de confirmação comercial antes da produção. O caixa pode optar por não incluir o serviço.

O teste de navegador em `frontend/test/pagamento-parcial.mjs` passou com MySQL isolado e impressão simulada. O recebimento de R$ 10,00 permaneceu registrado e a quitação posterior concluiu a venda. O balcão foi alterado, mas seu fluxo parcial ainda precisa de teste de navegador.

Os testes de integração passaram com 4, 5, 11 e 3 casos nas suítes de operação, homologação, pagamento parcial e estoque. O caso adicional confirma quitação quando só resta a taxa. Também passaram 14 testes unitários selecionados e o build do frontend.

## Pendências

P2 e validações físicas P6/P7 continuam pendentes. P5 ainda precisa de conciliação de pedidos antigos e cadastro real. P8 exige definição do fluxo de alterações após envio à produção. Não foram habilitadas edições silenciosas. A revisão de inicialização completa e os testes de queda do banco relatados por Claude não foram repetidos nesta continuação.

## Arquivos

Alterados `backend/src/services/finance.js`, `backend/src/routes/pdv.js`, `backend/tests/integration/pagamento-parcial.mysql.test.js` e `frontend/src/pages/Caixa/index.jsx`. Criado `frontend/test/pagamento-parcial.mjs`.

## Continuação — conciliação e Docker

Foi criado `backend/scripts/reconcile-stock.js`. A execução sem `--apply` gera uma prévia dos ingredientes e um identificador da prévia. A aplicação exige identificador atual, motivo e operador. A operação recusa pedidos pagos, cancelados ou finalizados e registra a alteração no histórico. A prévia substitui o plano inteiro pelo consumo das fichas atuais. O operador precisa conferir essa substituição antes de aplicar.

O teste de conciliação passou em MySQL local isolado, incluindo prévia desatualizada e pedido já pago. Os builds de `ops/Dockerfile.backend` e `ops/Dockerfile.caddy` passaram. Uma tentativa adicional de executar as suítes com MySQL 8.4 em contêiner não obteve conexão na janela de espera e foi encerrada. A causa não foi determinada nesta execução. Os testes locais passaram com 4, 5, 11 e 4 casos nas suítes de operação, homologação, pagamentos e estoque.

A inicialização completa do Compose e as validações físicas não foram comprovadas nesta continuação. P2, P6 e P7 seguem abertos. P8 depende da definição operacional de alterações após envio. Estoque real e conferência dos planos continuam necessários. **NÃO APROVADO PARA PRODUÇÃO**.
