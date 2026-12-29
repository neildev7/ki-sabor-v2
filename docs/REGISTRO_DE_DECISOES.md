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
