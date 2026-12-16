# Auditoria técnica — Ki Sabor V1

Data da auditoria: 09/12/2026. Escopo: inspeção estática do repositório extraído e verificações automatizadas locais. Não houve alteração de dados, execução de migrations, reset de banco ou acesso a ambiente de produção.

## Checkpoint seguro

- O diretório atual não contém `.git`; portanto, não foi possível criar commit, branch ou consultar histórico local. O pacote de origem permanece separado em `C:\Users\Pichau\Downloads\Ki-Sabor-V9-Hotfix-Dashboard-Clientes-COMPLETO.zip`.
- Antes de mudanças estruturais, copie a pasta do projeto e faça backup do volume MySQL existente. Não execute `npm run dev:reset-db` em uma base com dados que importam.
- Não há `ops/.env` versionado. O script `npm run dev` cria um arquivo local com segredos aleatórios quando necessário; os exemplos de configuração não contêm segredos reais.

## Arquitetura encontrada

| Área | Estado factual |
| --- | --- |
| Web | React 19 + Vite + React Router, com interfaces separadas de cliente, caixa, gerência, garçom, KDS, expedição e entregador. |
| API | Monólito modular Express 5 / Node 24 em `backend/`, com rotas, serviços, núcleo de regras e migrations SQL. |
| Dados | MySQL; preço em centavos inteiros e transações explícitas nas operações críticas. |
| Execução local | Docker Compose para MySQL isolado, backend em `:3000` e Vite em `:5173`. |
| Tempo real | Polling periódico nas telas; não há WebSocket, SSE nem mecanismo de replay de eventos. |
| Mobile | A experiência responsiva de garçom está disponível em `/garcom` para o papel `WAITER`. Não existe app React Native/Expo. |

## Funcionalidades preservadas e verificadas no código

- Autenticação por código/PIN, sessão HttpOnly, CSRF para mutações e autorização por função no backend.
- Comandas de mesa, pedidos assistidos, pedidos de balcão/telefone/retirada/entrega, idempotência e trilha de auditoria.
- Pizza com um a quatro sabores, fatias por sabor, borda e cálculo no servidor pelo maior preço aplicável.
- Caixa com abertura/fechamento, movimentos, pagamentos alocados, agrupamento/separação/transferência de mesas e cancelamento autorizado.
- KDS para `KITCHEN`, `PIZZAIOLO`, `BAR` e expedição, com dependência entre pré-preparo e montagem.
- Telas protegidas para garçom (`/garcom`) e expedição (`/expedicao`).
- Cardápio público com sessão de mesa por QR, disponibilidade e agenda operacional. Ele é consulta por padrão e usa `POST /api/public/call` para chamar a equipe.
- Pedido direto pelo QR somente quando `tableOrderEnabled` estiver explicitamente habilitado pela gerência; o backend também bloqueia a criação quando a opção está desligada.
- Rascunho de pedido do garçom persistido em IndexedDB, sem alegar que pedidos sejam transmitidos sem conexão.
- Entrega e rastreio, com provider de rotas bloqueado quando não há chave Google configurada.

## Lacunas relevantes para a V1 solicitada

| Prioridade | Lacuna | Evidência / impacto |
| --- | --- | --- |
| Alta | Não há aplicativo nativo do garçom | A rota responsiva `/garcom` está implementada, mas não há projeto React Native/Expo. |
| Alta | Contingência de envio ainda não está implementada | O rascunho do garçom permanece no dispositivo, mas não existe fila de transmissão, confirmação posterior ou reconciliação de pedidos. |
| Alta | Sem atualização imediata/replay | As telas usam polling de 5–20 segundos. Isso não cumpre atualização sem refresh, confirmação de recebimento ou recuperação de eventos perdidos. |
| Média | Rotas novas ainda não foram homologadas com banco | Garçom, bar e expedição existem no código, mas Docker/MySQL e E2E não foram executados no ambiente auditado. |
| Média | Cancelamento não distingue níveis de autorização | Caixa/gerência cancelam pedidos; não há fluxo explícito de aprovação para situações que requerem supervisor. |
| Média | Fiscal e integrações de pagamento não são reais | A API declara o emissor fiscal como não homologado. Não foram encontradas integrações WhatsApp, TEF, Stone ou pagamento online. Não devem ser anunciadas como implementadas. |
| Média | Gestão de estoque, fidelidade e marketing não estão implementados | Não há modelos/rotas/telas que constituam estes módulos. |

## Segurança e confiabilidade

### Pontos positivos

- Consultas SQL parametrizadas, validação de entrada, limite de corpo JSON e normalização de identificadores.
- PIN com scrypt, tokens hashados no banco, cookie `HttpOnly`/`SameSite=Strict`, rotação de CSRF e timeout menor para gerência/caixa.
- Chaves de criptografia validadas para produção, dados sensíveis de endereço/perfil cifrados e remoção de segredo da resposta persistida de idempotência.
- Políticas de autorização aplicadas nas rotas de KDS, PDV e administração; transações e `FOR UPDATE` em fluxos concorrentes críticos.
- Rate limiting, `X-Content-Type-Options`, `Referrer-Policy`, request ID, logs de erro e `audit_log` já existem.

### Riscos e melhorias necessárias

- Os limitadores são em memória; não cobrem múltiplas instâncias e reinicializações. Para V5, migrar para armazenamento compartilhado; para V1, documentar esta limitação.
- Não foram identificados cabeçalhos CSP, HSTS ou `frame-ancestors`; avaliar após validar os recursos externos necessários.
- Sessões não exibem revogação administrativa/listagem de dispositivos. Avaliar para gestão de equipe.
- Falta teste de integração com banco real, teste de permissões ponta a ponta e E2E de navegador no ambiente auditado.
- Existem credenciais de desenvolvimento documentadas (`gerente` / `123456`); a instalação de produção deve exigir substituição e bloquear seed inseguro.

## Interface e produto

- Há uma base visual de operação com navegação por perfil, mas coexistem estilos de versões diferentes e a identidade predominante atual é verde/oliva. Isso diverge da direção inicial vermelho/grafite do briefing; a mudança deve ser sistemática, sustentada por tokens e não apenas cosmética.
- Dashboard contém textos e números de apresentação em `/solucoes`; módulos externos não devem ser tratados como ativos. A página deve permanecer claramente marcada como catálogo/roadmap ou ser substituída por capacidade real.
- O checker de frontend proíbe a API de chave/valor genérica do navegador. A última validação estática passou; qualquer novo estado no cliente deve manter essa compatibilidade.

## Verificações realizadas

| Comando | Resultado |
| --- | --- |
| `npm --prefix backend test` | **Aprovado** — 73 testes, 73 aprovados. Cobertura é predominantemente unitária/estática. |
| `npm --prefix backend run check` | **Aprovado** — validação estática completa concluída sem falhas. |
| `npm --prefix frontend run build` | **Aprovado** — Vite gerou o bundle de produção. |
| Fluxo com MySQL/Docker | **Não executado** — Docker Desktop não estava disponível no ambiente auditado. |
| Histórico Git | **Indisponível** — o pacote extraído não contém `.git`. |

## Ordem recomendada de execução

1. Iniciar Docker/MySQL, executar as migrations e confirmar a migration `012_v1_bar_station.sql` em banco limpo e banco atualizado.
2. Validar em navegador os papéis `WAITER`, `BAR`, `EXPEDITION`, caixa e gerência com permissões reais.
3. Cobrir o ciclo pedido → estação correta → expedição → entrega/pagamento.
4. Implementar sincronização com reconciliação e fila de transmissão antes de anunciar funcionamento offline.
5. Validar QR de consulta, chamada à equipe e o toggle explícito de pedido direto.

## Evoluções registradas para o ciclo V1

As evoluções abaixo foram identificadas a partir do código e do briefing. Elas representam direção técnica, não conclusão antecipada:

- Homologar a experiência de garçom responsiva, o bar e a expedição com MySQL e navegador antes de mudar o status de V1.
- Validar a migration `012_v1_bar_station.sql` tanto na instalação nova quanto na atualização de uma base local existente.
- Definir um contrato de sincronização e reconciliação que mantenha o banco como fonte de verdade.
- Implementar contingência de envio com distinção explícita entre pedido apenas salvo no dispositivo, pendente de envio, confirmado pelo servidor e encaminhado à produção.
- Validar a experiência de QR já configurada para consulta por padrão e pedido direto opcional.
- Consolidar tokens visuais e componentes comuns sem tornar as estações operacionais visualmente idênticas.
- Repetir os gates estáticos, build, testes automatizados e testes integrados antes de alterar o status de V1.
