# Relatório de testes — Ki Sabor V1

Última atualização: 12/12/2026.

Este documento registra somente execuções efetivamente observadas no ambiente de trabalho. Ele não declara a V1 homologada.

## Ambiente observado

- Node.js 24 disponível.
- Frontend: Vite/React.
- Backend: Express/MySQL.
- Docker Desktop disponível para a rodada de demonstração. O banco de apresentação foi criado em projeto Compose isolado (`kisabor_demo_local`, porta `3308`); o volume local anterior não foi apagado.

## Execuções realizadas

| Data | Comando | Resultado | Evidência |
| --- | --- | --- | --- |
| 12/12/2026 | `npm --prefix backend test` | Aprovado | 74 testes aprovados, sem falhas. |
| 12/12/2026 | `npm --prefix frontend run build` | Aprovado | Bundle de produção gerado pelo Vite. |
| 12/12/2026 | `npm --prefix backend run check` | Aprovado | Gate estático de fonte, migrations, contratos, frontend e operações concluído sem falha. |
| 12/12/2026 | `npm run demo` + cenário HTTP local | Aprovado | Migrations e seed aplicados em MySQL isolado. Pedido direto da mesa com bebida `NOW` e pizza `WITH_PIZZA` passou por Bar, Garçom, Pizzaiolo, Expedição e entrega final. |
| 12/12/2026 | Revisão visual local | Aprovado parcial | Tela de escolha do QR exibiu as duas opções, com pedido pelo celular habilitado no modo de demonstração. |
| 09/12/2026 | Revisão de interface em navegador local | Parcial | A página comercial foi aberta e sua seleção local foi exercitada; não cobriu fluxos autenticados ou banco. |

## Validação do frontend de apresentação em 12/12/2026

Na base local do MySQL, o pedido 2 da mesa 5 tinha uma pizza À Moda da Família de R$ 56 e uma Coca-Cola de R$ 6. A escolha foi Junto com a pizza. O total de R$ 62 apareceu na comanda e o Caixa recebeu um aviso pelo QR. O chamado pela consulta do cardápio chegou ao Garçom. As estações de bebidas e pizza concluíram as tarefas. A Expedição só habilitou a liberação após as duas conferências. A confirmação da bebida deixou a pizza na fila. A segunda confirmação zerou as pendências e os dois itens passaram a Entregue. Nenhuma cobrança foi realizada.

Na revisão, a identificação do pedido na Expedição foi corrigida para aceitar o campo retornado pelo servidor. Foi corrigido também o baixo contraste do bilhete e removida a duplicação do aviso de chegada. O verificador de contratos inicialmente não reconheceu um endereço dinâmico escrito por concatenação. A chamada voltou ao formato de template reconhecido pelo verificador, sem mudança de URL.

Os oito perfis locais foram abertos no navegador. A revisão incluiu larguras de 320, 375, 390, 420, 1024, 1190 e 1280 pixels em telas selecionadas. A prévia da placa da mesa 5 recebeu um SVG válido e habilitou a impressão. A conferência não imprimiu papel nem testou a câmera de um aparelho físico.

## Cobertura observada nos testes automatizados

Os testes existentes cobrem, entre outros pontos:

- PIN, cifragem, normalização de origem, limites de preço e controle de sessão.
- Regras de pizza com múltiplos sabores, tamanhos, bordas e fatias.
- Idempotência, valores monetários e dados de clientes.
- Agenda operacional, roteamento de produção e pré-preparo.
- Requisitos de ambiente de produção, QR, imagens, delivery e heartbeat por papel.
- Contratos estáticos de frontend, permissões das estações, fluxo local de desenvolvimento e rotas de garçom/bar/expedição.
- Política de QR: consulta por padrão, chamada à equipe e pedido direto somente com a configuração explícita habilitada.
- Escolha de atendimento no QR, entrega `NOW`/`WITH_PIZZA`, painel de pendências por mesa e proteção para que “Levar agora” seja exclusivo de itens do Bar.

Esta cobertura é majoritariamente unitária e estática. Ela não substitui fluxos contra MySQL real nem validação E2E.

## Matriz de validação restante

| Fluxo | Estado | Motivo / próximo passo |
| --- | --- | --- |
| Login por perfil | Concluído localmente | Acesso no navegador com os oito perfis de demonstração. |
| Abertura e transferência de mesa | Pendente | Validar mudança de mesa com vários operadores. |
| Pedido assistido de pizza e bebida | Pendente | Validar UI, API, cálculo e persistência no mesmo cenário. |
| Garçom responsivo | Parcial | Rota `/garcom` e rascunho persistente existem; login, chamada e entrega validados. Falta recuperar e enviar um rascunho após interrupção. |
| KDS de cozinha/pizzaiolo | Parcial | A etapa Pizzaiolo foi concluída no cenário local e seguiu à expedição; a fila da cozinha foi aberta sem tarefas de pré-preparo. |
| KDS de bar | Parcial | A bebida `NOW` chegou ao Bar e foi liberada para entrega no cenário local; a etapa da bebida com a pizza também foi testada no navegador. |
| Expedição | Parcial | Conferência e liberação validadas via API e navegador. Falta exercitar vários pedidos simultâneos. |
| Caixa, divisão e fechamento | Pendente | Requer dados reais de uma sessão local e teste de permissão. |
| QR, pedido direto e entrega por item | Parcial | A escolha do QR, a comanda por mesa, a fila de itens e o ciclo de bebida agora/depois foram implementados; o cenário passou com MySQL local. Falta escanear o QR em celular físico. |
| Queda e retorno de conexão | Parcial | O rascunho do garçom é preservado no dispositivo; fila de envio e reconciliação continuam pendentes. |
| Permissões | Parcial | Há testes estáticos e guards no backend; falta E2E por papel. |
| Responsividade | Parcial | Tamanhos selecionados revisados no navegador. Pendente teste com os equipamentos da pizzaria. |
| Reinicialização/persistência | Pendente | Requer Docker/MySQL disponível. |
| Sugestão de bebida após pizza | Concluído (código) | Opcional, nunca adicionada automaticamente; apenas opções do cardápio (station CASHIER, categoria Bebida/Refrigerante/Suco). Build e 7 testes frontend aprovados. Validação visual no navegador real pendente. |

## Critério para atualização deste relatório

Cada novo resultado deve conter data, comando ou cenário, ambiente, resultado e qualquer falha observada. Não registrar sucesso para cenário que não foi executado.

## Execuções de 31/12/2026 (Ki Sabor V2 — ambiente de revisão, sem banco real)

| Data | Comando / cenário | Ambiente | Resultado | Observações |
|---|---|---|---|---|
| 31/12/2026 | `node --test tests/*.test.js` | backend, sem MySQL | Aprovado | 106 testes unitários, 0 falhas. Inclui `security-v1.test.js` (política HTTP em produção) e `painel-tecnico.test.js`. |
| 31/12/2026 | `node --test frontend/test/*.test.js` | frontend | Aprovado | 7 testes, 0 falhas. |
| 31/12/2026 | `npm --prefix frontend run build` | frontend, Vite | Aprovado | Build de produção gerado sem erros. |
| 31/12/2026 | `npm --prefix frontend run build` (após inclusão da sugestão opcional de bebida em `frontend/src/pages/ResumoPedido/index.jsx`) | frontend, Vite | Aprovado | Build de produção gerado sem erros, incluindo o cartão "Que tal uma bebida?" com botões por opção e "Não, obrigado". |
| 31/12/2026 | `node scripts/check-contracts.js` | backend | Parcial (sem regressão) | Rota `technical.js` (`/api/staff/technical`) mapeada corretamente. Falhas remanescentes (`/api/staff/admin/loyalty/*`, `/api/staff/admin/stock/*`) são preexistentes e não decorrem desta revisão. |
| 31/12/2026 | `node --test tests/integration/entrega-e2e.mysql.test.js` | backend + MySQL isolado | NÃO EXECUTADO | Requer `DEMO_OPERATION_READY=1` e banco `ki_sabor_test_*` com credenciais do `backend/.env` (gitignorado, indisponível neste ambiente). Suíte escrita e com verificação de sintaxe aprovada; execução pendente em ambiente com acesso ao banco. |
| 31/12/2026 | Provisionamento do usuário `dev7` (`POST /api/staff/admin/team`) | — | NÃO EXECUTADO | Mecanismo seguro existe no código (MANAGER, hash scrypt, auditoria `USER_CREATED`), mas não pôde ser executado sem credenciais do banco local. Senha `237777` nunca gravada em arquivo. Ver `docs/PENDENCIAS_PRODUCAO.md`. |
