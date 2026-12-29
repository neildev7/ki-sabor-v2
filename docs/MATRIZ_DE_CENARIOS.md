# Matriz de cenários

## Complemento da Missão 3

| Cenário | Resultado | Evidência e limite |
| --- | --- | --- |
| Ficha ausente | Passou | `estoque-insuficiente.mysql.test.js` recusou pagamento sem alocação. Ficha vazia explícita é permitida. |
| Saldo exato | Passou | A reposição exata permitiu uma baixa e saldo zero. |
| Vendas simultâneas | Passou | Duas vendas disputaram o mesmo saldo. Uma concluiu e a outra foi recusada. |
| Pagamento parcial sucessivo | Passou | `pagamento-parcial.mysql.test.js` (10/10): parcial mantém o pedido aberto sem tarifa nem estoque; segundo parcial quita com tarifa e baixa; idempotência e concorrência verificadas. |
| Docker completo | Pendente | Imagens construídas. Inicialização completa em produção não validada. |
| Navegador e equipamento | Pendente | Evidências abaixo pertencem à M2. Fluxo de navegador não repetido após a mudança de estoque. |

## Histórico da Missão 2

## Referências de evidência

- **Mesa** — `frontend/test/mesa-operacional.mjs`, Chrome com dois contextos independentes e API local.
- **Equipe** — `frontend/test/equipe-operacional.mjs`, telas de cozinha, pizzaiolos, expedição e garçom.
- **Caixa** — `frontend/test/caixa-operacional.mjs`, cancelamento e recebimento com impressão simulada.
- **Integração** — `backend/tests/integration/operacao.mysql.test.js`, serviços e persistência MySQL.
- **Operacional** — `backend/tests/integration/homologacao-operacional.mysql.test.js`, pedidos e pagamentos concorrentes.
- **Saldo** — `backend/tests/integration/estoque-insuficiente.mysql.test.js`, transação de venda e reposição.

## Fluxo ponta a ponta

| Cenário | Resultado | Evidência | Arquivos envolvidos | Limitação |
| --- | --- | --- | --- | --- |
| 1. Acesso pelo QR | Passou com simulação | Liberação presencial e abertura do cardápio da mesa 35 | Mesa, `frontend/src/components/TableAccess.jsx` | Link de demonstração, sem câmera física |
| 2. Pizza com sabores, tamanho e borda | Passou | Calabresa e costela, grande, borda de mussarela; detalhes visíveis na cozinha e no caixa | Mesa, Equipe, `frontend/src/components/PizzaConfigurator.jsx`, `backend/src/services/orders.js` | Um conjunto de escolhas no navegador |
| 3. Bebidas e porções | Passou | Fritas e refrigerante adicionados ao pedido | Mesa, Integração, `backend/src/services/orders.js` | Sem serviço físico |
| 4. Finalização do pedido | Passou | Navegação ao acompanhamento após confirmação | Mesa, `frontend/src/pages/ResumoPedido/index.jsx` | Ambiente local |
| 5. Recebimento na cozinha | Passou | Pré-preparo de costela e porção apareceram na fila | Equipe, Integração, `frontend/src/pages/Cozinha/index.jsx` | Filas com pedidos sintéticos |
| 6. Distribuição da produção | Passou | Pré-preparo antes da montagem; bebidas fora das filas de produção | Integração, `backend/src/services/orders.js` | Sem execução física |
| 7. Acompanhamento pelo garçom | Passou | Mesa exibida e entrega confirmada | Equipe, `frontend/src/pages/Garcom/index.jsx` | Sem dispositivo do garçom |
| 8. Expedição | Passou após correção | Tela antes falhava por referência inexistente. Após remoção, liberou pedidos | Equipe, `frontend/src/pages/Expedicao/index.jsx` | Papel e conferência física não testados |
| 9. Dois dispositivos na visita | Passou em emulação | Dois navegadores independentes receberam liberações e enviaram pedidos à mesma mesa | Mesa, `backend/src/services/tableAdmission.js` | Sem celulares físicos ou rede da pizzaria |
| 10. Divisão da conta | Passou para pedidos por pessoa | Nomes escolhidos nos dois navegadores; integração verificou subtotais e agrupamento | Mesa, Integração, `backend/src/services/tableMembers.js` | Não equivale a dividir uma única venda em parcelas |
| 11. Pagamentos parciais e fechamento | Passou | `pagamento-parcial.mysql.test.js` (10/10) e `homologacao-operacional.mysql.test.js` (5/5): parcial mantém a venda aberta sem tarifa nem estoque; quitação do restante com mesma chave não duplica recebimento; recebimento parcial persistente de uma mesma venda implementado e verificado. |
| 12. Estoque | Passou após correção | Consumo proporcional registrado ao finalizar. Saldo insuficiente bloqueia a transação e reposição permite nova tentativa | Integração, Saldo, `backend/src/services/ingredientStock.js` | Só receitas cadastradas têm baixa |
| 13. Fidelidade | Passou em integração | Crédito na venda, resgate repetido sem duplicação e expiração verificados | Integração, `backend/src/services/loyalty.js` | Não houve validação pela interface de cliente |

## Cenários negativos e limites

| Cenário | Resultado | Evidência | Arquivos envolvidos | Limitação |
| --- | --- | --- | --- | --- |
| Cancelamento | Passou | Caixa cancelou pedido elegível e ele saiu da comanda | Caixa, `backend/src/routes/pdv.js` | Não testado após pagamento |
| Alteração de pedido enviado | Não concluído | A comanda apresentou cancelamento para pedidos elegíveis, sem edição de itens | `frontend/src/pages/Caixa/index.jsx` | Não foi demonstrado fluxo de edição |
| Produto indisponível | Passou | Criação recusada sem novo pedido | Operacional, `backend/src/services/orders.js` | Alteração de catálogo apenas no banco de teste |
| Pagamento duplicado | Passou | Mesma chave retornou um recibo. Chaves distintas concorrentes produziram uma alocação | Operacional, `backend/src/services/finance.js` | Sem integração bancária externa |
| Duas pessoas na mesma conta | Passou para novos pedidos | Envios concorrentes mantiveram pedidos distintos e valores positivos | Operacional, Mesa | Não cobre edição concorrente de itens |
| Falha de rede | Passou em emulação | Navegador offline exibiu erro ao confirmar | Mesa, `frontend/src/services/api.js` | Simulação do navegador |
| Reconexão de rede | Passou em emulação | Ao voltar online, o pedido foi reenviado e abriu acompanhamento | Mesa, `frontend/test/mesa-operacional.mjs` | Não simula perda da resposta após gravação |
| Erro de banco e reconexão | Passou | `db-resiliencia.mysql.test.js` (6/6): `healthcheck` com latência, falha rápida em host inalcançável, deadlock real entre transações concorrentes (ambas concluem), repetição com `KILL CONNECTION`, número configurado de tentativas e esgotamento sem travar (`backend/src/db/pool.js`). |
| Requisição duplicada | Passou | Pedido e pagamento repetidos mantiveram os identificadores | Operacional, `backend/src/services/orders.js`, `backend/src/services/finance.js` | Chamadas de serviço sobre MySQL local |
| Usuário sem permissão | Não avaliado | Sem teste | Sem arquivos avaliados | Revisão independente necessária |
| Sessão expirada | Não avaliado | Sem teste | Sem arquivos avaliados | Revisão independente necessária |
| Estoque insuficiente | Falhou inicialmente, passou após correção | Antes a venda gerava −100 g. Depois a venda foi recusada sem alocação e passou após reposição | Saldo, `backend/src/services/ingredientStock.js` | Bloqueio ocorre na finalização |
| Manipulação de pagamentos | Não avaliado | Sem teste específico | Sem arquivos avaliados | A verificação de duplicidade é operacional |

## Infraestrutura

| Cenário | Resultado | Evidência | Arquivos envolvidos | Limitação |
| --- | --- | --- | --- | --- |
| Inicialização local limpa | Passou | Banco vazio, migrações, seed, API e Vite iniciaram | `backend/scripts/migrate.js`, `backend/scripts/seed.js`, `backend/server.js` | Ambiente de demonstração |
| Reexecução de migrações | Passou | Segunda execução sem erro em banco isolado | `backend/scripts/migrate.js`, `database/migrations/` | Sem cópia do banco real |
| Docker | Parcial | Build e MySQL passaram. Migração falhou com `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED` | `ops/compose.yml`, `ops/Dockerfile.backend`, `ops/Dockerfile.caddy` | Aplicação completa em modo de produção não validada |
| Equipamentos e serviços | Não executado | Impressão foi simulada no teste de caixa | `frontend/test/caixa-operacional.mjs` | Sem impressora PrintID ou serviço fiscal real |
