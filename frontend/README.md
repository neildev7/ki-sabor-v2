# Ki Sabor Lorena | V1 encerrada para demonstração local

Atualização de 15 de dezembro de 2026. Use a base local de demonstração. Os pedidos feitos durante a apresentação ficam gravados nessa base.

Na apresentação, abra `/solucoes` para consultar os sabores, ingredientes e preços do cadastro. As fotos de produtos estão ocultas. Os arquivos foram preservados. O botão **Sistema** mostra os recursos e as integrações. Para testar, use **Fazer pedido** e escolha uma das três modalidades. Veja o [fluxo presencial](../docs/PEDIDOS-V2.md).

O painel da gerência separa as vendas do período e a operação atual. As tarefas em produção são contadas por etapa de preparo. Um pedido pode gerar várias tarefas. O filtro de datas altera somente a consulta financeira. A aba Mesas do garçom organiza a grade por salão e mantém um atalho para os itens que precisam ser servidos.

## Antes da reunião

1. Extraia o ZIP em uma pasta própria. Inicie o Docker Desktop e use Node.js 24. A primeira instalação precisa de internet para obter os pacotes e a imagem do MySQL.
2. No terminal, entre na pasta que contém `package.json`, `frontend` e `backend`. Execute `npm run demo`. Se reutilizar uma instalação que já possui dependências antigas, execute `npm --prefix frontend ci` antes do primeiro início desta versão.
3. Aguarde os serviços locais nas portas 5173 e 3000. O banco da demonstração usa a porta 3308. A configuração interna é gerada pelo inicializador. As contas de demonstração estão em [Rodar localmente](../docs/RODAR_LOCALMENTE.md).
4. Abra a [apresentação](http://localhost:5173/solucoes), o [salão](http://localhost:5173/) e a [área da equipe](http://localhost:5173/login). Use perfis de navegador separados para manter dois funcionários conectados ao mesmo tempo. Abas comuns compartilham a sessão da equipe.

## Marca, catálogo e recebimentos

O cardápio reúne 78 pizzas, 11 porções, quatro combos, oito sucos e quatro refrigerantes. A marca é o arquivo original da pizzaria. Os preços digitados a partir das fotos devem ser conferidos pela casa antes do uso comercial.

Após abrir a mesa, **Com o garçom** mostra o cardápio e o botão de chamada. **Pelo celular** permite montar, conferir e enviar ao caixa. Os preços da lista correspondem à grande de oito fatias. A média tem seis fatias e custa R$ 5 a menos. A brotinho tem quatro e custa R$ 10 a menos. O desconto é aplicado por pizza sobre o sabor mais caro. Borda e demais itens são cobrados separadamente. A migração 017 cadastra os tamanhos no banco.

Abra **Caixa > Documentos**, escolha o recebimento, o tamanho da bobina e a via. Use **Baixar PDF** ou **Imprimir comprovante**. A demonstração trabalha apenas com comprovantes sem valor fiscal. Consulte o [guia de NFC-e](../docs/NFCE.md) para homologação e restrições.

## Conta da mesa e serviço opcional

A migração 015 guarda a escolha na comanda e registra o serviço no recibo. O cliente em **Ver conta** e o caixa na comanda podem retirar ou incluir os 10% para toda a mesa. O pagamento considera os pedidos entregues e arredonda o serviço para centavos sobre o consumo a receber. O resumo do turno inclui o serviço nos recebimentos e mostra seu valor em separado. Os relatórios de vendas de produtos usam apenas o consumo. O balcão e a entrega não recebem a taxa.

## Como usar os três caixas

Use o perfil `caixa` e confira o **Posto de caixa** antes de abrir um turno. A escolha vale para a aba e começa no salão de baixo. Os operadores podem trocar de posto pelo seletor. Cada posto mantém saldo, vendas, suprimentos, sangrias, recebimentos e fechamento próprios. Os três podem funcionar ao mesmo tempo.

| Posto | Responsabilidades |
| --- | --- |
| Salão de baixo | Mesas 1 a 15, chamados, pedidos QR, bebidas, conferência e pagamentos dessas mesas |
| Salão de cima | Mesas 20 a 44 e as mesmas tarefas do outro salão, junto aos garçons |
| Caixa da frente | Balcão, telefone, retiradas, bebidas, conferência, rotas e acertos dos motoboys |

No mapa, digite o número da mesa e pressione Enter. Abra **Lançar pedido** para montar uma pizza e escolher quando servir a bebida. Em **Para levar às mesas**, confirme cada entrega. Na comanda, use **Conferir pagamento** para revisar a mesa, o salão, a forma de recebimento e o valor antes de confirmar.

**Bebidas** fica no próprio caixa. Em **Conferência**, marque cada item pronto e libere o pedido. Essa etapa substitui a necessidade de um operador separado de expedição. Os perfis antigos continuam disponíveis para compatibilidade. O garçom pode filtrar o salão no celular. Cozinha e pizzaiolo trabalham em filas distintas no tablet. A gerência vê quais postos estão abertos.

Se o banco anterior tinha um turno em andamento, a migração 014 o atribui ao salão de baixo e preserva os lançamentos. Turnos antigos encerrados ficam no histórico anterior. Faça uma cópia do banco antes de atualizar uma instalação em uso e preserve `ops/.env`. Não redefina a base para instalar esta versão.

## Como demonstrar as entregas

1. Com `npm run demo` ativo, execute **`npm run demo:rota`** em outro terminal da mesma pasta se quiser dois exemplos prontos para envio. Eles ficam gravados no banco de demonstração e entram nos totais locais quando recebidos. Não prepare nem entregue esses pedidos. O comando evita repetir exemplos ainda em aberto.
2. No caixa da frente, abra **Motoboys**, selecione até três pedidos de um mesmo bairro na ordem das paradas, escolha o motoboy e envie. Abra o turno da frente antes de receber os acertos.
3. Em outro perfil de navegador, entre com `motoboy`. Em **Minha rota**, confira os endereços e inicie a rota. Confirme o valor e a forma de recebimento de cada entrega. Em **Acertos**, acompanhe o que falta conferir. Retorne ao caixa da frente e confirme cada valor.
4. O botão do [Google Maps](https://developers.google.com/maps/documentation/urls/get-started) abre o trajeto sem chave. Respeita a sequência escolhida pelo caixa. Os exemplos usam endereços ilustrativos, sem GPS. Nenhuma cobrança externa é feita ao registrar pagamentos locais.

Para calcular a distância e o tempo em entregas reais, defina `GOOGLE_ROUTES_API_KEY` em `ops/.env`, confira `DELIVERY_ORIGIN` e reinicie a aplicação. A chave fica no servidor. O cálculo depende da [API Google Routes](https://developers.google.com/maps/documentation/routes/compute_route_directions) ativa na conta do estabelecimento. Confirme as condições de uso e cobrança do provedor. Para localização real, teste a permissão e o HTTPS no aparelho.

## Roteiro de cinco minutos

- **Comece na mesa.** Na tela do garçom, escolha a mesa, use **Liberar celular** e abra a opção de simular a leitura. No estabelecimento, mostre o QR à pessoa que está na mesa.
- **Mostre o atendimento humano.** Em Cardápio digital, consulte ingredientes e chame o garçom. Abra o chamado no perfil de garçom. Ele pode consultar a comanda e registrar o pedido ali.
- **Mostre o autoatendimento.** Volte a Atendimento e escolha Pedir pelo celular. Monte uma pizza com os sabores desejados. Inclua um refrigerante e escolha Levar agora ou Junto com a pizza. Confira o total e a mesa antes de enviar.
- **Passe ao caixa.** Entre no Caixa antes de confirmar o pedido para ver o aviso de chegada. O painel consulta o servidor a cada 10 segundos. O garçom atualiza a cada 15 segundos. Quem abre depois pode consultar as mesas ocupadas e a fila de itens.
- **Finalize o preparo.** Em Bebidas e Pizzaiolos, inicie e conclua as tarefas. Se houver pré-preparo, conclua primeiro a tarefa da Cozinha. Em Conferência, no caixa responsável, confira os itens e libere o pedido.
- **Mostre o controle de entrega.** No Caixa ou em Garçom, confirme apenas um item na fila. Mostre que o outro continua pendente. Confirme o restante e confira a comanda. Não é necessário processar um pagamento para demonstrar este percurso.

Na Gerência, a aba **QR das mesas** abre a placa de cada mesa com acesso ao SVG original e à impressão. Para apresentar em outro dispositivo, é preciso configurar uma origem acessível, conexão apropriada e testar a leitura em rede. O teste local não valida esse acesso.

## Fechamento e revisão de 15 de dezembro

A **V1 está encerrada para demonstração local**. O pacote Ki-Sabor-Lorena-V1-Servico-2026-12-14.zip é a referência inicial para a V2. A execução do sistema na pizzaria ainda depende de validação no ambiente físico. A base local continua no volume do MySQL da máquina. O ZIP contém o projeto, sem o histórico do banco, uploads locais ou arquivos de ambiente privados.

### Validação final

| Área | Resultado |
| --- | --- |
| Cliente no celular | Concluído no navegador. Seleção de mesa, dois modos de atendimento, ingredientes, busca, categorias, segundo sabor, fatias, borda, bebida, quantidade, revisão, remoção, envio e conta. A consulta com garçom foi aberta sem gerar outro chamado. |
| Gerência desktop | Concluído nos fluxos verificados. Indicadores por período, tabela de produtos, busca, abertura do editor, cancelamento, equipe e navegação. |
| Gerência móvel | Concluído nos fluxos verificados. Seletor de seção, lista adaptada, formulários de produto e cliente, prévia do QR da mesa 44 e painel. As alterações de cadastro foram canceladas. |
| Integração local | Concluída no cenário descrito abaixo. O pedido foi recebido pelo caixa e passou pelo monitor dos pizzaiolos, bebidas, expedição e entrega por item. |
| Turnos por posto | MySQL isolado com três turnos simultâneos. Abertura duplicada, turno desatualizado e pagamento no posto errado foram recusados. Uma conta pendente de salão não impediu o fechamento da frente. Saldos conferidos. |
| Motoboy | Duas paradas, envio pela frente e troca da primeira entrega por acerto no navegador. A API local foi testada com dinheiro e Pix fictícios. Resposta de distância e tempo simulada em teste automatizado. |
| Testes automatizados | 94 testes de backend e quatro de sessão aprovados. Verificações de fontes, migrações, contratos, frontend e operação aprovadas. Compilação do frontend concluída. |
| Pendências para operação real | Leitura do QR em aparelho físico na rede do salão, impressão em equipamento real, pagamentos e integrações externas. Valores de teste foram registrados somente em ambiente local. |

O pedido de teste **#4, mesa 44**, registrou cinco fatias de Quatro Queijos, três de À Moda da Família e uma água com a pizza. O caixa mostrou o aviso de novo pedido QR e o mesmo total de R$ 64,00 da conta do cliente. Após a entrega da pizza, a água permaneceu pendente. Após as duas confirmações a conta mostrou “Entregue”. O pedido ficou sem pagamento na base de demonstração deste computador. Para uma nova demonstração, selecione uma mesa livre no PDV.

Foram inspecionadas larguras de 320, 360, 390, 412, 740, 768, 1024, 1280, 1366 e 1920 pixels, distribuídas entre as jornadas. A largura de 740 pixels incluiu a montagem de pizza em paisagem. O navegador simula o espaço disponível na tela. A ergonomia com o polegar, o teclado do sistema e a velocidade em aparelhos físicos ainda precisam de observação presencial.

### Referência para a V2

- `pages/Cardapio/MenuBook`, `components/PizzaConfigurator.jsx`, `pages/ResumoPedido/index.jsx`, `guest.css` e `motion.css`, dentro de `src`, concentram as alterações do cliente. A busca é limpa quando há troca de categoria. O total acompanha a revisão de pedidos longos.
- `src/management.css` adapta as páginas de Dashboard, Gerência e Clientes à largura útil do painel. Em uma área estreita, a linha de produto exibe os controles abaixo do preço. A tela de edição recebe foco ao abrir e devolve o foco à linha ao cancelar.
- A migração 014 separa os turnos. A API financeira do PDV recebe o posto em `X-KS-Register` e o frontend identifica o turno em `X-KS-Shift` nas operações de um caixa já aberto. A conferência e a fila de bebidas são filtradas por posto.

## Revisão visual anterior de 12 de dezembro

A entrada do salão usa um cartaz com fotografia do acervo, moldura de forno e a assinatura Ki Sabor Lorena. As cores principais são o verde `#087A3D`, o verde profundo `#064D2C`, o creme `#F4EBDD` e o amarelo `#F2B544`. A interface respeita a preferência de redução de movimento. A marca, a paleta e as fotos ilustrativas desta versão são uma proposta para validar com a pizzaria.

| Área | Resultado desta revisão |
| --- | --- |
| Entrada e QR | Concluído. A mesa aparece antes da escolha entre consulta com garçom e pedido pelo celular. |
| Cardápio e rascunho | Concluído. Busca sem acento, categorias, resultados vazios, revisão de fatias e preço, opção de bebida agora ou com a pizza. A foto do cadastro tem prioridade. As ilustrações locais de pizza correspondem ao nome do sabor. |
| Atendimento e caixa | Concluído para a interface. O garçom pode ir à revisão e voltar aos produtos. A comanda do caixa abre em uma janela que aceita Esc e devolve o foco à mesa. A fila separa itens prontos e aguardando. |
| Gerência e cozinha | Concluído para as telas verificadas. Painel, carregamento, abas da unidade, acesso móvel e leitura das filas. |
| Teste em equipamentos da pizzaria | Pendente. Validar o QR impresso, os telefones, a rede e os terminais antes de operar no salão. |

A suíte da raiz passou com 74 testes, as verificações estáticas e o build de produção. A inspeção por navegador incluiu larguras de 320, 390, 768, 1024, 1280, 1366, 1440 e 1920 pixels, distribuídas entre os fluxos. O pedido de teste com 5 e 3 fatias e uma água totalizou R$ 64,00. Nesta revisão visual, os rascunhos de teste foram descartados sem envio à produção. Foram consultadas comandas existentes da base local. Nenhum recebimento foi realizado.

A revisão de 12 de dezembro tratou da interface. As alterações de banco e API para os três postos fazem parte do fechamento de 14 de dezembro.

## Estado acumulado da V1, incluindo as verificações anteriores

| Frente | Estado nesta demonstração |
| --- | --- |
| Escolha do atendimento e chamada do garçom | Concluída no navegador com servidor local |
| Pedido pelo celular, PDV e comanda | Concluída no navegador com o MySQL da demonstração |
| Bebidas e entrega por item | Concluída localmente nos dois momentos de serviço, por API e navegador |
| Produção e Expedição | Concluída para o cenário de pizza e refrigerante. Pré-preparo em cenário separado continua pendente |
| Gerência, clientes e entregador | Parcial. Acesso, visualização e navegação revisados. Falta validar todos os cadastros e uma rota em campo |
| Caixa financeiro e fechamento | Abertura e fechamento independentes verificados em base isolada. Recebimento por Pix no salão de baixo e em dinheiro no de cima, ambos simulados. Divisão de conta pendente |
| Impressão e leitura em celular físico | Pendente. SVG e dimensões da prévia conferidos |
| Uso sem conexão | Parcial. Rascunho do garçom no dispositivo. Sem garantia de transmissão offline |
| Integrações externas e automação por IA | Pendentes de desenvolvimento, configuração ou homologação com os fornecedores |

## Organização do frontend

O React e o Vite permanecem na aplicação. O servidor continua validando sessão, preços, pedidos e entregas. Os contratos de caixa desta versão incluem o posto selecionado. O painel de apresentação só seleciona assuntos para a conversa comercial.

- `src/components/House.jsx`, `src/house.css` e `src/guest.css` definem marca, ações, diálogos, cardápio e comanda. O componente `Brand` usa `public/ki-sabor-chiquinho.jpg`. DM Sans e Fraunces também são empacotadas localmente.
- `src/motion.css` reúne transições de entrada, carregamento, imagens e confirmações. `src/lib/menuSearch.js` centraliza a busca e `src/lib/productImages.js` seleciona as fotos. A configuração da marca também está em `index.html`, `public/ki-sabor-chiquinho.jpg` e `public/manifest.webmanifest`.
- `src/pages/Cardapio/MenuBook.jsx` reúne busca, categorias e preços nos dois tipos de atendimento. `src/components/PizzaConfigurator.jsx` concentra opções de tamanho, sabores, borda, quantidade e momento da bebida.
- `src/components/DeliveryBoard.jsx` é compartilhado por Caixa e Garçom. O estado da entrega vem do servidor. A associação pelo nome do produto serve apenas para a legenda de bebida quando a resposta não informa a estação.
- `src/operations.css` reúne os ajustes de legibilidade do PDV, garçom, gerência, clientes, produção, expedição e entregas. `Gerencia/TablePrint.jsx` usa o SVG protegido da mesa.
- A expedição passou a ler o identificador recebido da API. A comanda diferencia itens entregues de itens prontos. A troca de mesa no app do garçom avisa se houver rascunho aberto.

Veja o [relatório de testes](../docs/TEST_REPORT.md), a [auditoria](../docs/AUDIT.md), a [pesquisa](../docs/RESEARCH.md) e o [planejamento das próximas versões](../docs/ROADMAP.md). Para repetir os testes automáticos, execute `npm test` na raiz. Para encerrar os serviços, use Ctrl+C no terminal da demonstração.
