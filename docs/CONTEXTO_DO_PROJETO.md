# Contexto do Ki Sabor V2

## Objetivo

Sistema de operação de pizzaria para pedidos de salão e canais externos, produção, expedição, atendimento, caixa, estoque e fidelidade. O objetivo comercial é manter pedidos e valores consistentes do atendimento ao fechamento.

## Estrutura

| Pasta | Responsabilidade |
| --- | --- |
| `frontend/` | React e Vite. Cardápio, personalização, mesas, equipe e gestão. |
| `backend/` | Node.js, Express e serviços de pedidos, produção, caixa, estoque e fidelidade. |
| `database/migrations/` | Evolução do esquema MySQL. |
| `ops/` | Docker Compose, imagens e configuração de operação. |
| `scripts/` | Comandos de desenvolvimento e demonstração. |
| `docs/` | Histórico, decisões, testes e pendências. |

## Fluxo operacional

O cliente seleciona itens e confirma o pedido. A cozinha prepara os itens designados, os pizzaiolos montam as pizzas e a expedição libera para o salão. O garçom confirma a entrega. O caixa registra o recebimento. Bebidas seguem ao atendimento e não às filas de cozinha ou pizzaiolos.

Pessoas da mesma visita podem fazer pedidos separados. O serviço calcula valores em centavos. O pagamento atual exige quitação integral dos pedidos selecionados, embora o serviço aceite mais de um método na mesma quitação.

O estoque usa ingredientes em unidades base e quantidades em milésimos. Fichas por produto e tamanho são versionadas e o plano é capturado na criação do pedido. A baixa ocorre na finalização financeira.

## Estado e limites

Pedidos, filas, caixa, estoque e fidelidade têm implementação local. Pagamentos parciais sucessivos e edição de itens já enviados permanecem incompletos. A disponibilidade de equipamentos, impressão e serviços fiscais requer validação presencial. A avaliação de segurança permanece pendente.

## Execução

Consulte `README.md`, `docs/RODAR_LOCALMENTE.md` e `docs/CONFIGURACAO_E_DEPLOY.md`. Para testes de integração use uma instância descartável e banco `ki_sabor_test_*`. A sequência está em `docs/HOMOLOGACAO_INTEGRAL.md`. O build de interface usa `npm --prefix frontend run build`.
