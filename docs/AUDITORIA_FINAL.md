# Auditoria funcional da evolução

## Prontidão

O sistema está apto a continuar em homologação local. A liberação comercial ainda depende de testes na instalação da pizzaria e das integrações externas. A nota funcional estimada passou de 4/10 para 7/10. A nota anterior é uma estimativa baseada no backlog recebido, sem medição histórica comparável. A nota atual considera os fluxos executados e as pendências abaixo. Ela não representa certificação fiscal ou de segurança.

## Situação do backlog

| Item | Situação e evidência |
| --- | --- |
| P0 1 | Migrações executadas em MySQL 9.4 isolado. Docker indisponível neste computador durante a verificação. |
| P0 2 | Pedido misto, produção, expedição, entrega e caixa executados por serviços com banco real de teste. Fluxo completo pela interface ainda parcial. |
| P0 3 | Adaptador fiscal anterior permanece dependente de credenciais e homologação. Nenhuma nota real emitida. |
| P0 4 | 022 e 023 aplicadas em bancos novos de teste. Estado do banco da pizzaria não consultado. |
| P0 5 | Teste de integração cobre pizza direta, pizza com pré-preparo, porção e bebida. A bebida não gera tarefa de produção para a mesa. |
| P1 6–7 | IDs por visita e consulta compartilhada no servidor. Dois clientes simulados no teste unitário. A divisão entre celulares reais segue pendente. |
| P1 8 | A apresentação de soluções mostra disponibilidade e navegação sem alternar estados fictícios. |
| P1 9 | Fluxo operacional misto aprovado pelos serviços. Impressão física e entrega no salão exigem homologação local. |
| P1 10 | Playwright verificou páginas públicas e personalização até o carrinho em seis tamanhos. Administração e celulares físicos pendentes. |
| P1 11 | Limite de erro de renderização acrescentado. Falhas de rede em todos os módulos ainda precisam de ensaios. |
| P1 12 | Repetição do pedido e do resgate testadas. Cancelamentos, alterações e concorrência em carga ainda precisam de cobertura integrada adicional. |
| P2 13–15 | Novos serviços e telas de estoque e fidelidade separados. Arquivos legados extensos permanecem. Estados de erro e carregamento melhorados nas telas alteradas. |
| P2 16 | Fotos reais dependem de material aprovado pela casa. Nenhuma foto externa foi substituída. |
| P2 17–18 | Build e verificações de largura executados. Rotas administrativas passaram a carregar sob demanda. O JavaScript principal caiu de 138,70 para 99,53 kB gzip. Lighthouse e métricas de campo permanecem pendentes. |
| P3 19 | Fidelidade implementada com inscrição, regra, validade, benefícios e resgates. Programa inicia desativado. |
| P3 20 | Estoque implementado com fichas versionadas, entradas, ajustes, consumo no fechamento e alertas. A casa precisa cadastrar as fichas reais. |
| P3 21–22 | Painel apresenta tempos por estação e período com quantidade de amostras. Relatórios comerciais existentes continuam disponíveis. |

## Limites

A auditoria de segurança solicitada não foi executada. Requer avaliação independente antes da liberação. Também faltam validação de impressora PRINTID física, homologação fiscal, testes em rede real, entrega externa e confirmação do funcionamento do ambiente Docker.

Os testes usam dados sintéticos. O banco existente da pizzaria não foi alterado. Não houve publicação, implantação ou commit.

Consulte [testes e homologação](TESTES_E_HOMOLOGACAO.md) e [configuração](CONFIGURACAO_E_DEPLOY.md).
