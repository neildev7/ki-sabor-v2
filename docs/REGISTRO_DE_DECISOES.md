# Registro de decisões

## M3 — Momento da baixa

Mantida a baixa na finalização financeira. Isso evita consumir novamente em tentativas de pagamento e evita baixa automática em pedidos cancelados antes da venda. O custo operacional é descobrir falta de saldo após a produção ou entrega. A conferência antecipada e uma eventual reserva exigem regras próprias para cancelamento, perdas e estornos. Esses fluxos seguem pendentes.

## M3 — Fichas ausentes

Uma ficha vazia cadastrada explicitamente representa produto sem consumo controlado. Ausência de ficha bloqueia a finalização, inclusive quando não há plano para pedidos antigos. O plano capturado não é recalculado silenciosamente. Pedidos já criados com fichas ausentes precisam de conciliação operacional antes de uma solução de reprocessamento. Essa ferramenta ainda não existe.

## M3 — Concorrência de estoque

O pagamento e as saídas manuais verificam o saldo sob bloqueio do ingrediente. A transação de venda é revertida quando falta saldo. Testes com saldo exato e vendas concorrentes verificaram uma única baixa.

## M3 — Pagamento em etapas

A regra comercial está condicionada à aprovação. A implementação atual fecha os pedidos selecionados em uma única transação. Para etapas sucessivas será necessário definir alocação por pedido, serviço opcional, saldo em aberto, fechamento do turno e estornos. Cada recebimento precisará de registro próprio e repetição idempotente. A finalização e a baixa só ocorreriam na quitação. Nenhuma regra nova de pagamento parcial foi ativada.

## M3 — Revisão independente

Claude Code não estava disponível no ambiente consultado. Não houve revisão independente. A classificação permanece bloqueada.

---

## V2 — Taxa de serviço opcional de 10% (decisões comerciais da pizzaria, 2026-12-29)

1. Taxa de 10% utilizada, mas opcional para o cliente.
2. Em contas divididas por subperfis, os 10% são calculados uma única vez sobre o total da mesa (não por subperfil).
3. No celular (ResumoPedido), mostra o total sem taxa e o total com taxa para o cliente comparar; a taxa é confirmada no caixa ao pagar a conta.
4. No caixa, o cliente pode pedir para retirar a taxa; se aceitar, cobre uma única vez sobre o total da mesa.
5. Pagamento parcial preservado: não há cobrança de tarifa em pagamentos parciais, evitando duplicação da taxa em pagamentos sucessivos; a tarifa é cobrada apenas na quitação.
6. Testes de integração cobrem: conta sem subperfis com taxa retirada, mesas agrupadas (taxa uma vez), pagamento parcial seguido de quitação sem duplicar taxa, e taxa não cobrada mais de uma vez em pagamentos sucessivos — `backend/tests/integration/pagamento-parcial.mysql.test.js`: 15/15 aprovados em MySQL 8.4.11 isolado (`ki_sabor_test_p3`, porta 3399).
7. Documentação atualizada: esta entrada, `docs/PENDENCIAS_PRODUCAO.md` (P3) e `docs/RELATORIO_REVISAO_SECUNDARIA_FINAL.md` (seção 7).

P8 (corrigir pedidos já enviados) permanece ADIADA — não implementar.
Nenhuma alteração de banco real nem de `.env` foi feita.
