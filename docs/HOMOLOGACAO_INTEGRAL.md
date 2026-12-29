# Homologação operacional da V2

## Complemento da Missão 3

Os builds locais de frontend e das duas imagens Docker passaram. Migração em banco MySQL isolado e sua reexecução passaram. Os testes de integração passaram com 4, 5 e 3 casos nos arquivos `operacao.mysql.test.js`, `homologacao-operacional.mysql.test.js` e `estoque-insuficiente.mysql.test.js`. Também passaram 14 testes unitários selecionados.

A nova cobertura exige fichas explícitas e verifica saldo exato, ficha ausente e concorrência. Os testes usam fichas vazias sintéticas para produtos sem consumo controlado. O fluxo de navegador da M2 não foi repetido após a alteração de estoque.

A inicialização completa do Compose, a recuperação após queda do banco, a revisão independente e as validações físicas seguem pendentes. A falha de migração registrada na M2 permanece aberta. Classificação atual **NÃO APROVADO PARA PRODUÇÃO**.

## Resultado

**Ainda não liberada para produção.** O fluxo de salão foi exercitado em navegador e MySQL isolados. A inicialização Docker em configuração de produção parou na migração. Pagamento parcial de uma mesma venda, indisponibilidade do banco e equipamentos físicos continuam pendentes. A revisão de segurança não foi realizada, conforme registrado em [Auditoria de segurança](AUDITORIA_SEGURANCA.md).

## Preservação e ambiente

- Branch `evolution/operacao`. Havia alterações rastreadas e arquivos novos antes desta missão. Foram preservados.
- Nenhum commit, publicação ou deploy foi realizado. O banco real e os arquivos `.env` existentes não foram alterados.
- MySQL 9.4 local em diretório temporário e porta exclusiva, com bancos de nome `ki_sabor_test_*`. Dados e contas usados nos testes são sintéticos.
- Chrome via Playwright, API e Vite em loopback. Os dois clientes do salão usaram contextos independentes do navegador.
- Docker Compose 5.4, projeto exclusivo `ki-homol-4212a6347d`, volumes próprios e MySQL 8.4. A publicação local foi limitada a loopback. O ambiente não foi promovido a produção.

## Evidências executadas

| Verificação | Resultado e evidência |
| --- | --- |
| Migrações | Aplicadas em banco local vazio e repetidas sem erro. `backend/scripts/migrate.js` e `database/migrations/`. |
| Dados de demonstração | Seed concluído com 105 produtos no catálogo local. `backend/scripts/seed.js`. |
| Integração MySQL | 10 testes passaram em execução sequencial sobre banco novo. Incluem roteamento, pedidos, divisão, estoque, fidelidade e concorrência financeira. |
| Navegador | Fluxo de dois clientes, produção, expedição, garçom, cancelamento e recebimento integral concluído. Os scripts de equipe dependem dos pedidos preparados pelos testes anteriores. |
| Interface pública | 24 verificações em seis larguras passaram em `frontend/test/public-ui.mjs`. São emulações de viewport, sem celular físico. |
| Testes unitários selecionados | 14 passaram para quantidades, valores, tamanhos e participantes. São verificações de código, separadas dos fluxos de navegador e banco. |
| Build | `npm --prefix frontend run build` concluído após a correção de renderização da expedição. |
| Docker | Imagens construídas e MySQL saudável. A preparação teve falhas iniciais por valores sintéticos de configuração. Após ajustá-los, a migração em modo de produção falhou com `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED`. A aplicação completa em Docker não foi validada. |

## Correções e limites

Na primeira execução do teste de estoque, uma receita sem saldo permitiu finalizar a venda e registrar saldo de −100 g. A finalização passou a conferir o saldo sob bloqueio por ingrediente, dentro da transação de pagamento. O teste passou após a correção e também verificou a reposição e a nova tentativa. A conferência ocorre na finalização, após a entrega. Receitas ausentes continuam sem baixa automática e exigem cadastro.

A tela de expedição apresentou erro de renderização por referência a uma função inexistente. A referência sem uso foi removida. A tela e a liberação foram testadas no navegador após a correção.

O serviço aceita múltiplas formas de pagamento cuja soma cobre a venda. O teste com valor inferior foi recusado. Não foi validado recebimento parcial persistente de uma mesma venda, pois o fluxo atual não o oferece.

Consulte a [matriz de cenários](MATRIZ_DE_CENARIOS.md) e as [pendências de produção](PENDENCIAS_PRODUCAO.md) para os limites por cenário.

## Reprodução

Prepare uma instância MySQL descartável e um banco `ki_sabor_test_*`. Configure as variáveis de conexão apenas no processo de teste e execute migração e seed. Rode, nesta ordem, os arquivos abaixo, individualmente, no diretório `backend`.

1. `node --test tests/integration/operacao.mysql.test.js`
2. `node --test tests/integration/homologacao-operacional.mysql.test.js`
3. `node --test tests/integration/estoque-insuficiente.mysql.test.js`

Para os testes de navegador, use a API de demonstração conectada ao banco descartável, Vite local, contas sintéticas de equipe e Playwright. `frontend/test/mesa-operacional.mjs` prepara a mesa 35. `frontend/test/equipe-operacional.mjs` processa seus pedidos. `frontend/test/caixa-operacional.mjs` usa também pedidos da mesa 32 preparados pela integração e um turno aberto. O último script simula a impressão. As variáveis necessárias estão no início de cada script. Não execute esses testes contra dados reais.
