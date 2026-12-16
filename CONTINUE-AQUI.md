# Ki Sabor Chiquinho | Comece aqui

**Passagem de trabalho para o próximo Codex. Revisão de 15/12/2026, Lorena, SP.**

Atualização visual de 15/12. KDS em tema escuro por padrão nas estações de produção, inclusive na visão consolidada. Estilos em `frontend/src/operations.css`, limitados a `.station-app`. O painel integrado ao PDV preserva o tema do caixa.

A V1 foi fechada para demonstração local. A árvore atual já contém a primeira etapa da V2, com pedidos pela internet e confirmação presencial. A V2 completa segue em desenvolvimento. A implantação comercial com dados reais está pendente. Este arquivo resume o histórico e as decisões do proprietário do projeto. As instruções que ele der na nova conversa têm prioridade.

## Como continuar em outra conversa

Nesta máquina, abra a pasta `C:\Users\Pichau\Documents\Codex\2026-12-01\tra`. O projeto não tinha repositório Git inicializado no momento desta entrega. Para outro computador, extraia o arquivo `Ki-Sabor-V2-Continuidade-2026-12-15.zip` em uma pasta nova e abra a pasta que contém este arquivo, `backend`, `frontend`, `ops` e `package.json`. Não trabalhe sobre as cópias antigas aninhadas em `outputs` ou `work`. O ZIP de segurança da V1 é anterior à mudança da entrada de clientes.

O pacote inclui o código, as migrações, os arquivos de exemplo, os testes e a documentação. Dados locais, uploads particulares, dependências instaladas, segredos, executáveis e túneis temporários ficam na máquina de origem. Uma instalação nova inicia outra demonstração. Para continuar com o mesmo histórico local, use a pasta original e o volume MySQL existente. Para transferir os dados, planeje uma cópia de segurança com as respectivas chaves guardadas separadamente. Não publique as chaves nem as cole no chat.

## O que o usuário quer preservar

- Produto para a Pizzaria Ki Sabor Chiquinho em Lorena, SP. Português do Brasil, reais, uso prático em horário de pico. A demonstração deve funcionar sem despesa e sem código de entrada no site. A autenticação da equipe e a confirmação de presença da mesa continuam necessárias.
- Visual de pizzaria de bairro com a marca fornecida, fundo creme, verde escuro e detalhes em tom de telha. Logo em `frontend/public/ki-sabor-chiquinho.jpg`. Evite texto publicitário genérico, emojis, travessões, efeitos decorativos, pílulas e grades de cartões desnecessárias. Mantenha a tipografia e o cardápio como estão até haver orientação diferente. As fotos de pizzas estão ocultas a pedido do usuário, pois a cobertura era incompleta.
- Cliente, garçom e motoboy têm prioridade no celular. Gerência e caixas têm prioridade no desktop. Cozinha e pizzaiolo usam tablet. Todos precisam continuar funcionais em outras larguras.
- Há três caixas independentes. Salão de baixo, mesas 1 a 15. Salão de cima, mesas 20 a 44. Os caixas dos salões cuidam do bar e trabalham junto aos garçons. O caixa da frente recebe retiradas, confere pedidos externos, encaminha entregas e faz o acerto dos motoboys. Cada posto abre e fecha o próprio turno. Não se exige um funcionário separado para expedição. Rotas legadas de bar e conferência ainda existem.
- O usuário confirmou que quem escolhe comer na pizzaria pelo site pode montar o pedido antes de chegar, mas só o envia depois de ler o QR e confirmar a presença. Não reservar mesa, iniciar preparo ou enviar à cozinha ao salvar a seleção.
- Grande com 8 fatias pelo valor de tabela. Média com 6 fatias e R$ 5 a menos. Brotinho com 4 fatias e R$ 10 a menos. Não aplicar os descontos de tamanho a bebidas, porções ou combos. O cliente ou o caixa do salão pode retirar os 10% de serviço. Manter o valor explícito na conta e no comprovante. As bebidas do salão podem ser levadas agora ou com a pizza e continuam na fila até a entrega.
- O pedido inicial citou WhatsApp com IA, garçom, Stone, motoboy, PDV, KDS, NFC-e, financeiro, estoque, Pix e cartão online, TEF, fidelidade, marketing, relatórios e balança. Isso é visão de produto. A vitrine em `/solucoes` mistura recursos disponíveis e integrações futuras. Não anunciar integrações externas, pagamentos ou equipamentos como homologados sem evidência.

## Retomada em cinco minutos

1. Verifique se o Docker Desktop está em execução e se Node.js 24 está disponível. Use o terminal na raiz, com `npm` ou `npm.cmd` no Windows. Antes de iniciar um segundo processo, abra [verificação do serviço](http://localhost:5173/api/health/ready). O resultado esperado é `{"ready":true}`. Use exatamente `localhost` no frontend.
2. Se estiver parado, rode `npm run demo`. Esse comando instala as dependências ausentes, cria ou reutiliza `ops/.env` local, prepara o MySQL isolado, executa migrações e sincroniza o catálogo de demonstração. A sincronização pode repor a configuração de demonstração. Nunca conecte esse comando à base real.
3. Abra [pedidos](http://localhost:5173/), [apresentação](http://localhost:5173/solucoes) e [equipe](http://localhost:5173/login). Veja [contas locais de demonstração](docs/RODAR_LOCALMENTE.md). Use perfis de navegador distintos para diferentes funcionários, pois o cookie e as notificações de troca de operador são compartilhados entre abas. No mesmo perfil é possível testar o cliente e a equipe.
4. A API local atende em `127.0.0.1:3000`. O Vite encaminha `/api` na porta 5173. A demonstração usa o projeto Docker `kisabor_demo_local` na porta 3308. O ambiente `npm run dev` usa outro banco, normalmente 3307. O teste integrado usa `kisabor_pdv_1412_test` em 3317. A porta 3314 foi usada por uma apresentação online anterior e não é o banco para testar.
5. `Ctrl+C` no terminal que iniciou a aplicação encerra o frontend e a API. `npm run demo:down` para os contêineres da demonstração preservando o volume. Não use reset de banco nem exclusão de volumes para atualizar o sistema.

## Como apresentar e o que está funcional

| Fluxo | Funcionamento verificado |
| --- | --- |
| Entrada sem QR | A página principal mostra Retirar no balcão, Comer na pizzaria e Delivery. As modalidades possuem carrinhos separados. Não existe escolha pública pelo número da mesa. |
| Retirada | O cliente monta os itens, informa nome e telefone e confirma. A frente acompanha a produção em Balcão, confere e recebe quando liberado. A retirada não entra na fila do motoboy. |
| Comer na pizzaria | Toque em Guardar seleção e aguarde a confirmação. Os itens e observações ficam disponíveis por 30 minutos no mesmo navegador, perfil e origem. A escolha não gera venda. Quando a mesa for validada, retome, confira e confirme. |
| Mesa presencial | Abra a mesa no perfil garçom ou no caixa do salão e toque em Liberar celular. Mostre o QR de uso único. Se o cliente já escaneou o QR impresso, informe os seis dígitos da liberação. Na demonstração local há a opção Simular leitura neste computador. |
| Atendimento | Na mesa, o cliente pode consultar o cardápio e chamar o garçom ou enviar pelo celular. Os dois canais passam pelo preparo e pela conferência da operação. |
| Cozinha e caixa | Conclua as tarefas do bar, pizzaiolo e cozinha. Em Conferência, marque os itens e libere o pedido. Registre as entregas pendentes no salão. O caixa revisa a conta, o serviço e a forma de pagamento. |
| Delivery | Na demonstração sem chave há dois destinos de teste de Lorena. Confirme frete e total. A frente vê o pedido em preparo. Após a liberação use Motoboys, selecione o entregador e atribua a rota. No perfil motoboy, inicie a saída, entregue e registre o recebimento. A frente faz o acerto. A tela de acompanhamento consulta o andamento e exibe a localização somente quando há posição durante a rota. |
| Gerência e documentos | Existem painel, clientes, equipe, produtos, operação, relatórios e documentos por posto. Comprovante de recebimento, impressão em 58/80 mm e integração fiscal estão descritos em [NFC-e](docs/NFCE.md). Sem emissor configurado, a emissão fiscal real é bloqueada. |

**Limite de presença.** O sistema depende da confirmação da equipe na mesa. Não utiliza GPS para comprovar presença. A liberação dura três minutos, serve uma vez e é substituída ao gerar outra. Cinco tentativas erradas bloqueiam aquela liberação. O QR impresso sozinho não abre a mesa. A equipe deve evitar compartilhar uma liberação válida remotamente. Sessões anteriores à mudança precisam de nova liberação. A sessão de visita vence em até quatro horas e é encerrada ao liquidar o último pedido do grupo. A seleção de posto pelo caixa filtra as operações. Uma conta de caixa ainda pode escolher outro posto.

## Mapa do código

Frontend em React 19, React Router e Vite. Backend em Express 5 e Node.js 24, MySQL 8.4 via mysql2. CSS próprio. Implantação prevista com Docker Compose e Caddy. Os nomes V7 a V9 em arquivos antigos identificam revisões anteriores do código. Não correspondem à divisão comercial V1 e V2 do Ki Sabor.

| Caminho | Responsabilidade |
| --- | --- |
| `frontend/src/App.jsx` e `services/api.js` dentro de `frontend/src` | Rotas, perfis, identificação da aba, sessão da equipe, CSRF e tratamento da visita expirada |
| `frontend/src/pages/Home`, `AtendimentoMesa`, `Cardapio`, `ResumoPedido`, `ContaMesa`, `Status` | Entrada pelo site ou QR, modalidades, configuração, resumo, cotação e acompanhamento. O formulário de retirada e delivery está em `ResumoPedido/SiteDetails.jsx` |
| `frontend/src/lib/orderChannel.js`, `offlineDraft.js`, `pizzaSizes.js` | Canal, separação de carrinhos, IndexedDB e precificação mostrada na interface. O servidor recalcula o total |
| `frontend/src/components/TableAccess.jsx`, `PizzaConfigurator.jsx`, `DeliveryBoard.jsx`, `ServiceLine.jsx` | Liberação da mesa, montagem da pizza, logística e pendências de serviço |
| `frontend/src/pages/Caixa`, `Garcom`, `Cozinha`, `Expedicao`, `RastreioMotoboy`, `Dashboard`, `Gerencia`, `Clientes` | Operação da equipe. A rota do motoboy é `/motoboy`. O link do cliente para acompanhamento da localização é `/rastreio-motoboy` |
| `backend/server.js`, `backend/src/config/env.js`, `backend/src/middleware` | Inicialização, origem, limites, proteção HTTP, autenticação, cookies e perfis |
| `backend/src/routes/public.js`, `pdv.js`, `admin.js`, `kds.js`, `delivery.js` | Endpoints do cliente, caixa, gerência, estações e motoboy |
| `backend/src/services/tableAdmission.js`, `tableService.js`, `orders.js`, `delivery.js` | Liberação em transação, grupos de mesa, criação e liberação de pedidos, cotação e assinatura do frete |
| `backend/src/services/finance.js`, `courierSettlement.js`, `receiptDocuments.js` | Postos, pagamento, baixa do motoboy e comprovantes |
| `backend/src/core` | Regras de valores em centavos, tamanhos e fatias, posto, idempotência, horários, rotas, criptografia e integração fiscal |
| `database/migrations`, `backend/scripts/seed.js` | Histórico SQL até `018_table_admissions.sql`, dados iniciais e catálogo. Adicionar migrações novas sem editar as já aplicadas |
| `scripts/dev-common.mjs`, `scripts/dev.mjs`, `scripts/demo.mjs`, `scripts/check-service.mjs` | Inicialização, configuração local e validação de ponta a ponta |
| `ops`, `.github/workflows` | Compose, Caddy, implantação, backup, restauração e verificações de qualidade |

### Contratos principais

- A equipe cria a liberação em `POST /api/staff/pdv/tables/:number/admission`. O cliente passa pelo `POST /api/public/table/session`. A leitura do QR impresso retorna a necessidade de confirmação. A opção por número em `/table/session/local` foi removida. Não reative o seletor antigo.
- O catálogo fica em `GET /api/public/menu`. O envio presencial usa `POST /api/public/orders` com sessão da mesa. Retirada usa `/api/public/orders/pickup`. Entrega usa `/api/public/delivery/quote` antes de `/api/public/orders/delivery`. O servidor confere disponibilidade, preços e cotação. Preservar a idempotência de pedidos e pagamentos.
- A frente consulta `/api/staff/pdv/counter-ready`, que distingue entradas em andamento de pedidos já liberados. A conferência cria a entrega pendente. Atribuição, rota, recebimento e acerto usam `/api/staff/delivery`. O cliente acompanha por `POST /api/public/track`.
- A sessão da equipe usa cookie HttpOnly, política de origem, CSRF nas alterações e identificação do operador. Os limites de tentativas estão em memória por processo. A demonstração usa perfis locais conhecidos. Não colocar o Vite ou a API de desenvolvimento diretamente na internet.

## Evidência da entrega atual

- Em 15/12/2026, `npm test` passou em **94 testes do backend e 7 do frontend**. Compilação e verificadores de fonte, migrações, contratos, frontend e operação passaram. O verificador contou 33 tabelas, 31 restrições e 59 caminhos do frontend correspondentes a uma API de 93 rotas. Isso não prova cobertura total.
- `npm run test:service` passou novamente após a retomada. Usou apenas o MySQL de teste. Confirmou QR impresso sem acesso automático, uso único, substituição da liberação, separação dos salões, encerramento do acesso após pagamento, prevenção de duplicação, conferência e serviço opcional. Confirmou retirada, frete simulado, atribuição ao motoboy, saída, entrega, acerto e fechamento dos três turnos sem diferença.
- O navegador foi usado em 390 × 844 para entrada, seleção, pedido presencial e delivery. A cotação demonstrativa de uma Calabresa grande a R$ 48 mais R$ 8 de frete ficou em R$ 56. Uma seleção foi recuperada na mesa 2 após a confirmação da equipe em outra aba. Foi corrigido o breve reaparecimento do QR antigo durante a geração de um novo. Falta repetir essa última troca em aparelhos físicos.
- No encerramento da V1, o npm audit de ambos os projetos retornou zero alertas conhecidos após atualização das dependências. É um resultado datado. A avaliação independente de segurança, restauração de backup em outra máquina e testes completos em uma instalação real continuam pendentes.
- A V1 de segurança está preservada em `outputs/Ki-Sabor-V1-Seguranca-2026-12-15.zip` na máquina original. O ZIP de continuidade contém as mudanças da V2. Não confundir o antigo relatório HTML da pasta de saídas com esta verificação. `MANIFEST.sha256` antigo da raiz também não cobre estas mudanças.

## Próximo trabalho recomendado

1. **Validar o cenário de apresentação no celular físico.** A execução validada é local. Não há URL pública ativa ou confirmada. A tentativa gratuita da Cloudflare sofreu limite de criação e falha de DNS. O túnel de teste alternativo ficou lento. Ambos foram encerrados. Os links antigos não devem ser enviados. Caso o usuário retome a publicação, use uma instância isolada, com HTTPS e dados fictícios, sem custo, e teste em outra rede antes de divulgar. Não apontar um celular para localhost do computador. Scripts antigos de publicação em `work` não acompanham o ZIP e referenciam versões anteriores. A nova demonstração de delivery funciona no ambiente local, não habilitar falsamente uma cotação em produção.
2. **Revisar o fluxo em aparelhos reais e as exceções.** Checar QR impresso e QR temporário, câmera que abre outro navegador, troca de mesa, expiração, perda de rede durante a confirmação, múltiplos celulares na mesa, cadastro alterado após montar a seleção, pausas e horários. Conferir turnos simultâneos, recuperação do pedido e telas de cozinha em tablets. O rastreio atual guarda a referência do último pedido no navegador. Avaliar histórico de vários pedidos apenas se o usuário solicitar.
3. **Preparar delivery real quando autorizado.** Confirmar origem, área atendida, preços e horários com a pizzaria. O código de produção consulta ViaCEP e Google Routes. A chave `GOOGLE_ROUTES_API_KEY` é configurada apenas no servidor. O usuário quer evitar custos. Não habilitar faturamento por conta própria. O mapa e a simulação local não comprovam uma rota real. Validar entrega com consentimento do motoboy, localização, sinal e acerto.
4. **Resolver os bloqueios para operação comercial.** A empresa ainda não informou o emissor fiscal nem a impressora. Validar a configuração fiscal com o emissor escolhido, certificado, homologação, DANFE, XML e bobina física. O conector opcional da Focus NFe e a impressão de comprovante não representam uma nota autorizada. O registro interno de dinheiro, Pix ou cartão não confirma liquidação bancária. Pagamento online, TEF, Stone e WhatsApp precisam de integração e credenciais próprias quando aprovados.
5. **Preparar produção separada.** Revisar perfis individuais, troca de chaves, segredos e domínio, cópias protegidas e restauração, retenção de dados, monitoramento e controle de acesso por posto se solicitado. Fazer ensaio com a equipe antes de usar dados reais. O pedido desta etapa foi preparar a arquitetura. Não ampliar a V2 indiscriminadamente.

### Fontes internas úteis

Consulte primeiro [Pedidos e arquitetura V2](docs/PEDIDOS-V2.md), [Execução local](docs/RODAR_LOCALMENTE.md), [Documentos fiscais](docs/NFCE.md) e [Operação em produção](docs/RUNBOOK_PRODUCAO.md). [Segurança da V1](docs/SEGURANCA-V1.md) e [roteiro do frontend](frontend/README.md) contêm histórico anterior. Onde houver divergência, confira o código e os testes atuais e respeite as decisões mais recentes do usuário.

## Texto pronto para iniciar a nova conversa

> Continue o Ki Sabor Chiquinho a partir da pasta ou do ZIP de continuidade que anexei. Leia CONTINUE-AQUI.md e docs/PEDIDOS-V2.md primeiro. A V1 foi encerrada para demonstração local e a primeira etapa da V2 já foi implementada. Confira se o serviço local está ativo, preserve os dados e as alterações existentes e rode os testes necessários. Mantenha os três caixas, as três modalidades de pedido e a confirmação presencial da mesa com QR de uso único. Antes de criar funcionalidades novas, priorize a validação em celular físico e a apresentação gratuita com ambiente isolado. Não invente credenciais, não exponha segredos, não ative serviços pagos e não trate demonstrações como integrações homologadas. Responda em português do Brasil. Informe o que verificou e quais limitações continuam abertas.
