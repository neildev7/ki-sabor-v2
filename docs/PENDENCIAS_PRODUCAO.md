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
