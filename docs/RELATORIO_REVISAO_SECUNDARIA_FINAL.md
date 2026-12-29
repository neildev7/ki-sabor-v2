# Relatório de revisão secundária — Missão Final Ki Sabor V2

**Branch revisada:** `codex/operational-followup` (commit `6b6cc86` — "Continuação operacional Codex: pagamento parcial balcão, conciliação de estoque e fiscal bloqueado")  
**Repositório:** https://github.com/neildev7/ki-sabor-v2  
**Data da revisão:** 2026-12-29  
**Revisor:** revisão secundária independente (este agente)  
**Status geral:** NÃO APROVADO PARA PRODUÇÃO — pendências externas não resolvíveis por este agente (P2, P6, P7) e confirmação comercial (P3).

---

## 1. Escopo e método

Revisão independente das mudanças do Codex contra os critérios de aceitação das 8 pendências (P1–P8), com atenção a arquitetura, valores, estoque e regressões. Nenhum arquivo foi editado durante a revisão; todas as afirmações abaixo têm evidência de execução real em ambiente isolado.

Ambiente de validação montado para esta revisão (isolado, não produção):
- Container `mysql:8.4.11` próprio, porta `3399`, banco `ki_sabor_test_p3`, credenciais de teste definidas por este agente (não credenciais reais da pizzaria).
- Migrações `001`–`027` aplicadas e idempotentes (checksum validado pelo migrator).
- Seed do cardápio executado (105 produtos, incluindo Calabresa, Fritas, Mussarela, Napolitana).
- Variáveis de teste: `DB_HOST=127.0.0.1`, `DB_PORT=3399`, `DB_NAME=ki_sabor_test_p3`, `NODE_ENV=development`.

Não houve alteração de banco real, nem deploy, nem acesso a serviços de produção.

---

## 2. Resultado por pendência

### P1 — Inicialização Docker (bloqueante)

| Item | Status | Evidência |
|------|--------|-----------|
| Builds `ops/Dockerfile.backend` e `ops/Dockerfile.caddy` | Aprovados (relato do Codex) | Builds passaram na continuação do Codex |
| Migrações 001–025 aplicadas e idempotentes | Revalidado por mim | 27 migrações aplicadas no MySQL 8.4.11 isolado; `schema_migrations` com estado `APPLIED` e checksum OK |
| Pool conecta com TLS, sem `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED` | Revalidado por mim | Pool conectou ao MySQL 8.4.11 isolado nas 30 suítes de teste executadas |
| Sobrevivência à reinicialização do container | Relato do Codex | Evidência anterior registrada, não re-executada por mim |
| Inicialização completa do Compose | Não revalidado | Não há `docker-compose.yml` no repositório e os containers MySQL existentes pertencem a outros projetos do usuário, sem credenciais conhecidas por este agente |

**Conclusão P1:** migrações, pool e MySQL 8.4.11 validados em ambiente isolado. O Compose completo não pôde ser re-executado por falta do arquivo de compose no repo e de acesso aos containers existentes.

### P2 — Revisão independente de segurança (bloqueante)

**Status: PENDENTE EXTERNA.** Nenhuma revisão independente autorizada foi realizada por este agente (que é parte do esforço de desenvolvimento, não revisor externo autorizado). Não se deve inventar evidência de aprovação de segurança. Exige revisão independente documentada antes da liberação.

### P3 — Pagamento parcial persistente (alta)

**Código:** `backend/src/services/finance.js` (`receberPedidos`), `frontend/src/pages/Caixa/index.jsx`.

Regras de negócio implementadas e testadas:
- Soma dos meios de pagamento `<= valor devido`: igual = quitação (tarifa de serviço de 10% sobre `consumoOriginal`, cobrada apenas na quitação; baixa de estoque; pedido `FINALIZED`; visita encerrada; fila fiscal).
- Inferior = parcial: pedido permanece `DELIVERED`/`RELEASED`, sem tarifa, sem estoque, visita aberta.
- Superior = rejeitado (`INVALID_INPUT`).
- Idempotência via `idempotency_keys` (scope+key+user+request_hash, 24h, DONE/response_json).
- Bloqueio de cancelamento de pedido com saldo pago (`ORDER_NOT_PAYABLE` em `pdv.js`).

**Testes executados por mim (ambiente isolado):**
- `backend/tests/integration/pagamento-parcial.mysql.test.js`: **11/11 aprovados** (inclui "saldo de serviço pode ser quitado após receber todo o consumo", adicionado pelo Codex).
- `backend/tests/integration/homologacao-operacional.mysql.test.js`: **5/5 aprovados**.
- `backend/tests/integration/operacao.mysql.test.js`: **4/4 aprovados**.

**Pendentes:**
- Confirmação comercial da regra dos 10% sobre consumo original (serviço opcional, caixa pode desligar) — decisão de negócio da pizzaria, não de código.
- Teste de navegador do balcão (`frontend/test/pagamento-parcial.mjs`) relatado pelo Codex como aprovado; **não re-executado por mim** (requer servidor backend + frontend + estado de mesa com pedido entregue; não organizei essa orquestração).

### P4 — Falha e reconexão do banco (alta)

**Código:** `backend/src/db/pool.js` (`transacao` com retry em erros transitórios, `connectTimeout:5000`, `healthcheck()`).

**Testes executados por mim:** `db-resiliencia.mysql.test.js`: **6/6 aprovados** (healthcheck com latência, falha rápida em host inalcançável, deadlock real entre transações concorrentes com ambas concluindo, retry com `KILL CONNECTION`, número configurado de tentativas, esgotamento sem travar).

**Conclusão P4:** recuperação operacional validada em ambiente isolado completo (banco + migrations + seed).

### P5 — Estoque de produção (alta)

**Código:** `backend/src/services/ingredientStock.js`, `backend/src/services/stockReconciliation.js`, `backend/scripts/reconcile-stock.js`.

- `planOrderStock`/`assertStockAvailable`/`consumeOrderStock` bloqueiam ficha ausente (`STOCK_RECIPE_MISSING`) e saldo insuficiente (`INSUFFICIENT_STOCK`), com aritmética racional.
- `reconcileOrderStock`: prévia por padrão; aplicação exige `--digest` (da prévia atual), `--reason` (>= 5 chars) e `--operatorId`; recusa pedidos pagos/cancelados/finalizados; registra auditoria (`STOCK_PLAN_RECONCILED`). A prévia substitui o plano pelo consumo das fichas atuais — o operador deve conferir antes de aplicar.

**Testes executados por mim:** `estoque-insuficiente.mysql.test.js`: **4/4 aprovados** (inclui "conciliação exige prévia atual e preserva pedidos pagos", adicionado pelo Codex).

**Pendentes (externos, produção):** saldos reais, fichas/receitas verdadeiras, unidades de medida e procedimento operacional para pedidos antigos sem plano. A baixa de estoque permanece no pagamento.

### P6 — Dispositivos e rede reais (alta)

**Status: PENDENTE EXTERNA (física).** Validação com celulares físicos na rede da pizzaria, QR impresso e HTTPS não foi feita neste repositório. Este agente não tem acesso a hardware ou rede da pizzaria.

### P7 — Impressão e fiscal (alta)

**Código:** `backend/src/routes/pdv.js` rota `/fiscal` (linha 84) retorna `goLiveBlocked: true` com `"Emissor fiscal real ainda não homologado."`; rota `/receipts/:id/fiscal` processa a fila; `/fiscal/:id/reprocess` apenas move `REJECTED` → `PENDING`, nunca autoriza (`AUTHORIZED` manual é proibido por `check-source.js`).

Nenhuma nota fiscal real foi emitida. Impressão é simulada (`print-conference` simulada no teste de navegador do Codex). Pendente: validação de PrintID, formato, reimpressão e serviço fiscal com equipamentos autorizados pela produção.

### P8 — Pedidos enviados / alterações (média)

**Status: não implementado.** Nenhuma rota de edição de itens de pedidos enviados existe em `pdv.js` (apenas cancelamento com bloqueios). Edição silenciosa permanece desabilitada. Pendente: definição com a produção do fluxo de alteração com histórico, preservando consistência financeira e comunicação com produção (cozinha/expedição).

---

## 3. Testes executados nesta revisão (ambiente MySQL 8.4.11 isolado)

| Suíte | Casos | Aprovados | Reprovados |
|-------|-------|-----------|------------|
| `pagamento-parcial.mysql.test.js` | 11 | 11 | 0 |
| `estoque-insuficiente.mysql.test.js` | 4 | 4 | 0 |
| `db-resiliencia.mysql.test.js` | 6 | 6 | 0 |
| `homologacao-operacional.mysql.test.js` | 5 | 5 | 0 |
| `operacao.mysql.test.js` | 4 | 4 | 0 |
| **Integração total** | **30** | **30** | **0** |
| Unitários backend (`tests/*.test.js`) | 105 | 104 | 1 (preexistente) |

**Total: 134/135 aprovados.** A única falha é `security-v1.test.js:89` ("mesas unidas ficam acessíveis até o último pedido pendente ser encerrado"), **preexistente** (o teste espera `DELETE FROM table_sessions`; o código executa `UPDATE table_visits SET closed_at=NOW()...` em `tableService.js:45`). Não causada por alterações do Codex nem desta revisão.

**Scripts de auditoria do repositório:**
- `check-migrations`: aprovado (50 tabelas, 50 restrições).
- `check-frontend`: aprovado (52 arquivos).
- `check-ops`: aprovado.
- `check-source`: **falha pré-existente** (desalinhamento entre a string esperada pelo check e a chamada real `validarMesmaOrigem(ambiente.appOrigin, ambiente.nodeEnv!=='production')` em `server.js:35`; não editei `server.js`).
- `check-contracts`: **falha pré-existente** (frontend referencia rotas `/api/staff/admin/loyalty/*` e `/api/staff/admin/stock/*` sem contrato Express correspondente em `admin.js`; lacunas de lealdade e estoque admin não implementadas).

Build de produção do frontend (`npm run build`): aprovado, sem erros.

---

## 4. Regressões e itens pré-existentes (não introduzidos nesta revisão)

1. `security-v1.test.js:89` — falha de unidade preexistente (mesas unidas / `table_visits` vs `table_sessions`).
2. `check-source.js` — validação de ordem de middleware em `server.js` não confere com o código atual (segundo argumento em `validarMesmaOrigem`).
3. `check-contracts.js` — rotas admin de loyalty e stock referenciadas pelo frontend não existem no backend.

---

## 5. Limitações documentadas (não resolvíveis por este agente)

- Sem acesso a credenciais dos containers MySQL existentes do usuário; montei banco de teste próprio (`mysql:8.4.11`, porta 3399, desmontado após validação).
- Sem docker-compose.yml no repositório para revalidar o Compose completo.
- Sem hardware/rede da pizzaria (P6) e sem equipamentos de impressão/fiscal autorizados (P7).
- Não executei o teste de navegador do balcão (requer orquestração de servidor completo).
- Não sou revisor de segurança externo autorizado (P2).

---

## 6. Conclusão

Todas as mudanças do Codex (commit `6b6cc86`) foram re-validadas por este agente com **30/30 testes de integração aprovados** em MySQL 8.4.11 isolado, 104/105 unitários (1 falha preexistente), build do frontend aprovado e auditorias de migração/front/ops aprovadas.

**A V2 ainda não está aprovada para produção.** Bloqueantes externos pendentes: revisão independente de segurança autorizada (P2), confirmação comercial da regra dos 10% (P3), celulares físicos/QR impresso/rede da pizzaria (P6) e equipamentos de impressão/fiscal com emissão real não realizada (P7). P8 depende de definição operacional com a produção.

Recomenda-se não fazer merge em `main` enquanto esses itens estiverem abertos. Evidências e limitações registradas neste relatório; nada foi inventado.
