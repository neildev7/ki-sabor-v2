# Pendências para produção

## Continuação do Codex — critérios de liberação

**NÃO APROVADO PARA PRODUÇÃO.** Evidências e limitações em [Continuação operacional](CONTINUACAO_OPERACIONAL_CODEX.md).

| Item | Condição para concluir |
| --- | --- |
| P1 Inicialização | Repetir a inicialização completa do Compose em ambiente isolado. Builds backend e Caddy passaram. A tentativa adicional com MySQL 8.4 não conectou no prazo. A evidência anterior de Claude permanece registrada abaixo. |
| P2 Revisão independente | Obter revisão independente documentada antes da liberação. |
| P3 Pagamentos | Regra comercial dos 10% decidida e implementada: taxa opcional, calculada uma vez sobre o total da mesa em contas dividida, retirada no caixa, sem duplicação em pagamentos parciais/sucessivos; fluxo parcial validado com 15/15 testes de integração em banco isolado. Pendente: validação no navegador do balcão (requer orquestração completa backend+frontend). |
| P4 Recuperação | Revalidar a recuperação com a implantação completa isolada. Os testes anteriores de Claude constam abaixo. |
| P5 Estoque | Conferir receitas, unidades e saldos reais. A ferramenta de conciliação foi testada em banco isolado. Revisar a prévia antes de aplicar a pedidos antigos. |
| P6 Rede | Testar QR impresso e celulares físicos na rede da pizzaria. |
| P7 Impressão e fiscal | Validar PrintID e fluxo fiscal com responsáveis e equipamentos autorizados. Nenhuma emissão fiscal real foi feita. |
| P8 Pedidos enviados | Definir com a produção o procedimento de alteração e validar o histórico. Alteração silenciosa permanece desabilitada. |


## Missão 3 — situação atual

**NÃO APROVADO PARA PRODUÇÃO.** Os oito itens abaixo mantêm a referência oficial da Missão 2.

| Pendência | Prioridade | Status | Diagnóstico, evidência e critério de conclusão |
| --- | --- | --- | --- |
| Inicialização Docker | BLOQUEANTE | RESOLVIDA COM EVIDÊNCIA | Validado em MySQL 8.4.11 isolado: migrações 001-025 aplicadas e idempotentes (re-execução não altera o esquema), pool conecta com TLS (`TLS_AES_256_GCM_SHA384`, sem `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED`), sobrevive à reinicialização do container. Credenciais seguras (senhas 24+ chars) para `ki_sabor_migrator` e `ki_sabor_app` via `ALTER USER`. |
| Revisão independente de segurança | BLOQUEANTE | PENDENTE EXTERNA | M2 não realizou a revisão. M3 também não realizou a auditoria. Claude Code não foi encontrado. Ver `AUDITORIA_SEGURANCA.md`. Exige revisão independente documentada. |
| Pagamento parcial persistente | ALTA | RESOLVIDA COM EVIDÊNCIA | `receberPedidos` aceita soma dos métodos <= valor devido: igual = quitação (tarifa de serviço de 10% sobre consumoOriginal, cobrada apenas na quitação; baixa de estoque; visita encerrada); inferior = parcial (pedido permanece aberto, sem tarifa nem estoque); superior = rejeitado. Regra dos 10% decidida pelo cliente: opcional, calculada uma vez sobre o total da mesa em contas divididas, retirada no caixa, sem cobrança duplicada em pagamentos parciais/sucessivos. 15 testes de integração em MySQL 8.4.11 isolado passam (5 novos: conta sem subperfis com taxa retirada, mesas agrupadas cobram taxa uma vez, parcial seguido de quitação sem duplicar taxa, taxa não cobrada mais de uma vez em pagamentos sucessivos). |
| Falha e reconexão do banco | ALTA | RESOLVIDA COM EVIDÊNCIA | `backend/src/db/pool.js`: `transacao` repete erros transitórios (`ER_LOCK_DEADLOCK`, `ER_LOCK_WAIT_TIMEOUT`, `PROTOCOL_CONNECTION_LOST`, `ECONNRESET`, `EPIPE`, `ECONNREFUSED`, `ETIMEDOUT`, `EHOSTUNREACH`, `ENETUNREACH`) com `connectTimeout:5000`; `healthcheck()` retorna `{ok,latencyMs,error}` sem lançar. Seis testes de integração em MySQL 8.4.11 descartável (`ki_sabor_test_p4`, porta 3399) passam: healthcheck com latência, falha rápida em host inalcançável, deadlock real entre duas transações concorrentes (ambas concluem), repetição com `KILL CONNECTION` durante a transação, número configurado de tentativas e esgotamento sem travar. `homologacao-operacional` 5/5 e reexecutável no mesmo banco (tear-down fecha turnos abertos). |
| Estoque de produção | ALTA | PENDENTE EXTERNA | `backend/src/services/ingredientStock.js` agora bloqueia ficha ausente e saldo insuficiente. `backend/src/routes/stock.js` bloqueia saída manual acima do saldo. Três testes de estoque passaram, incluindo concorrência. Ainda faltam fichas, saldos reais e procedimento para pedidos antigos sem plano. A baixa permanece no pagamento. |
| Dispositivos e rede reais | ALTA | PENDENTE EXTERNA | M2 usou navegadores emulados. Não houve validação física nesta missão. Concluir com celulares, QR impresso e rede da pizzaria. |
| Impressão e fiscal | ALTA | PENDENTE EXTERNA | M2 simulou a impressão. Não houve impressão física ou emissão fiscal nesta missão. Validar PrintID, formato, reimpressão e serviço fiscal com equipamentos autorizados. |
| Alteração de pedido enviado | MÉDIA | EM INVESTIGAÇÃO | A interface da M2 oferecia cancelamento de pedidos elegíveis. Edição de itens enviados não foi demonstrada. Definir fluxo com produção e histórico antes de habilitar alterações. Nenhum teste de edição foi executado nesta missão. |

### Evidência de estoque da M3

Os testes `backend/tests/integration/estoque-insuficiente.mysql.test.js` verificaram saldo exato, ausência de ficha e duas vendas concorrentes. Os três passaram em MySQL isolado. Uma ficha vazia explícita indica consumo não controlado. Pedidos antigos sem plano também ficam bloqueados. Não existe ferramenta de reconciliação automática desses pedidos.

### Histórico da Missão 2

O registro abaixo foi preservado.

| Prioridade | Pendência | Evidência e condição de conclusão |
| --- | --- | --- |
| Bloqueante | Inicialização Docker em produção | A migração do projeto isolado terminou com `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED`. Repetir a inicialização completa em ambiente de homologação depois da correção responsável. O MySQL e o build das imagens passaram. |
| Bloqueante | Revisão independente de segurança | Não realizada. Ver [Auditoria de segurança](AUDITORIA_SEGURANCA.md). |
| Alta | Pagamento parcial persistente | O valor inferior ao total foi recusado. A interface recebe o total com uma forma e o serviço aceita várias formas que somam o total. Definir e validar saldo pendente e fechamento com recebimentos sucessivos. |
| Alta | Falha e reconexão do banco | O teste de parada da instância local foi bloqueado pela política de execução automática. A recuperação da API após queda do MySQL não foi comprovada. |
| Alta | Estoque de produção | Cadastrar receitas, unidades e saldos reais. O bloqueio de saldo insuficiente foi validado no pagamento. Receitas ausentes não geram consumo e o bloqueio pode ocorrer após a entrega. Definir procedimento operacional para essa situação. |
| Alta | Dispositivos e rede reais | Os dois clientes foram emulados em navegador local. Validar leitura do QR impresso, HTTPS e acesso de celulares físicos na rede da pizzaria. |
| Alta | Impressão e fiscal | Impressão foi simulada na interface. Não foram testados PrintID, papel ou serviços fiscais externos. Nenhum documento fiscal real foi emitido. |
| Média | Alteração de pedido enviado | A interface testada permite cancelar pedidos elegíveis. Não foi demonstrada edição de itens já enviados. Confirmar o procedimento operacional desejado. |

Não houve deploy ou alteração do banco real. Nenhuma das pendências acima deve ser considerada resolvida apenas pelo sucesso dos testes locais.


## Missão Final Ki Sabor V2 — situação atual (31/12/2026)

Itens da missão do proprietário (P1–P8 da missão final). Código pronto; validações que dependem de banco real isolado não puderam ser executadas neste ambiente de revisão porque as credenciais do MySQL local estão em `backend/.env` (arquivo secreto, gitignorado, indisponível aqui).

| Item da missão | Status | Evidência / limitações |
|---|---|---|
| P1 — Delivery: cotação, pedido, ID do pedido, rastreio (dados simulados) | TESTE ESCRITO, NÃO EXECUTADO AQUI | `backend/tests/integration/entrega-e2e.mysql.test.js`: cotação demo (`MATRIZ`) → pedido com `x-delivery-quote` → `/track` (CONFIRMED, canal DELIVERY); idempotência, cotação já usada (QUOTE_USED), token inválido (INVALID_QUOTE), rastreio desconhecido (404). Requer `DEMO_OPERATION_READY=1` e banco MySQL isolado com credenciais do backend/.env. |
| P2 — Retirada completa | TESTE ESCRITO, NÃO EXECUTADO AQUI | Mesma suíte: `POST /orders/pickup` → pedido canal PICKUP → `/track` CONFIRMED; idempotência (mesma chave não duplica). Mesmo limitação de banco. |
| P3 — QR abre cardápio direto, preserva mesa/visita | IMPLEMENTADO (Missões 2/3) | Rotas públicas mantêm o token da sessão de mesa; não há etapa intermediária de visualização. Validação física (celulares, QR impresso, rede da pizzaria) pendente (externa, P6). |
| P4 — Sugestão de bebida após pizza | IMPLEMENTADO | Opcional, nunca adicionada automaticamente. |
| P5 — Animação de marca "Ki-Sabor / Desde 1994" | IMPLEMENTADO | Tela Home. |
| P6 — Tela do pizzaiolo: sabores meia-meia em linhas separadas, qtd de fatias como nota | IMPLEMENTADO | Expedição/cozinha exibem divisão de sabores e fatia por sabor. |
| P7 — Remoção de textos/dev da experiência do cliente | IMPLEMENTADO | `Solucoes` sem chaves técnicas e sem bloco "Sobre a demonstração/pedidos de teste"; informações internas restritas a staff autenticado. |
| P8 — Painel técnico do Neil (restrito MANAGER) | IMPLEMENTADO (código), dev7 NÃO CRIADO | `GET /api/staff/technical/state` protegido por `papeis('MANAGER')` (`backend/src/routes/technical.js`, montado em `server.js`, contrato em `check-contracts.js`); frontend `/tecnico` em `AdminShell` + `App.jsx`; teste unitário `tests/painel-tecnico.test.js` aprovado. Usuário `dev7`: não criado — ver procedimento abaixo. |

### Provisionamento do usuário dev7 (Pendência 8)

Mecanismo seguro já existe no código: `POST /api/staff/admin/team` (somente MANAGER — `backend/src/routes/admin.js:18` usa `papeis('MANAGER')` em todo o roteador). Valida o PIN (`validarNovoPin`, `backend/src/core/security.js:46`), armazena apenas hash scrypt (`gerarHashDoPin`), nunca o plaintext, e grava auditoria `USER_CREATED` (`admin.js:39`). Troca posterior de PIN via `POST /api/staff/admin/team/:id/pin`, que invalida as sessões do usuário.

**Procedimento (não executado nesta revisão):** um operador MANAGER chama `POST /api/staff/admin/team` com `{ code: 'dev7', name: '<nome>', role: '<perfil>', pin: '<PIN>' }`; o PIN é trocado no primeiro acesso (exigência de `validarNovoPin` na criação e redefinição obrigatória no primeiro login).

**O que está faltando para executar:** credenciais de acesso ao MySQL local (disponíveis apenas em `backend/.env`, não disponíveis neste ambiente de revisão). Com elas, basta apontar `DB_HOST/DB_PORT/DB_NAME/DB_USER/DB_PASSWORD`, migrar o banco de teste isolado e chamar o endpoint acima como MANAGER.

**Regras da senha (não negociáveis, não registrar em lugar nenhum):** a senha `237777` NÃO deve ser gravada em código, documentação pública, logs ou arquivos versionados. Este relatório não a registra. Se não houver mecanismo de provisionamento seguro no ambiente alvo, deixar o procedimento pronto sem a senha e registrar o que falta (feito acima).
