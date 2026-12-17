# Ki Sabor | Pedidos pelo site e no salão

## Entrada e destino dos pedidos

| Entrada | O cliente faz | A equipe recebe |
| --- | --- | --- |
| Retirar no balcão | Escolhe os itens, informa nome, telefone com DDD e CPF, confirma e acompanha o preparo | O caixa da frente acompanha o pedido, confere e recebe no balcão |
| Comer na pizzaria | Escolhe os itens, informa nome, telefone com DDD e CPF e toca em **Guardar seleção** | Nada chega à produção antes da liberação presencial e do envio explícito |
| Delivery | Informa nome, telefone com DDD e CPF, confere o endereço, calcula o frete e confirma o total | O caixa da frente acompanha a produção, confere os itens e atribui a entrega ao motoboy |
| QR de mesa | Confirma a presença, retoma os itens se desejar e escolhe o atendimento | O salão da mesa recebe as chamadas e pedidos. O cliente ainda pode consultar o cardápio e pedir ao garçom |

## Como demonstrar

1. Rode `npm run demo` e abra [Pedir pelo site](http://localhost:5173/). Escolha **Comer na pizzaria**, monte o pedido, use dados fictícios de teste e toque em **Guardar seleção**. Aguarde a confirmação. A seleção guardada inclui as observações dos itens. Pode ser recuperada por 30 minutos no mesmo navegador e perfil. Não informe dados pessoais nas observações.
2. Abra [Equipe](http://localhost:5173/login) em outra aba. Entre como garçom ou caixa do salão e abra a mesa. Toque em **Liberar celular**. Na demonstração local, clique em **Simular leitura neste computador**. A nova aba deve oferecer **Revisar pedido**. Confira os itens antes de confirmar. Para usar várias contas da equipe simultaneamente, separe os perfis do navegador.
3. Para retirada, abra o turno do **Caixa da frente**. Faça o pedido pelo site, acompanhe o preparo, conclua as tarefas das estações e confira os itens. O pedido liberado aparece em **Balcão** para recebimento.
4. Para delivery, use dados fictícios e um destino de teste. Calcule o frete e confira o total. Após o preparo e a conferência, abra **Motoboys** no caixa da frente, escolha a entrega, atribua ao entregador e confira a rota no perfil dele. O motoboy inicia a saída, registra a entrega e o recebimento. A frente faz o acerto. Uma retirada nunca vai para essa fila.

## Controle da mesa

A confirmação depende da equipe no salão. Gere a liberação somente ao lado do cliente. Não a envie por mensagem. O QR gerado pelo atendente vale para um aparelho por três minutos. Se o cliente já leu o QR impresso da mesa, ele pode digitar os seis números mostrados pelo atendente. As duas formas consomem a mesma liberação. Gerar outra substitui a anterior. Cinco erros invalidam a tentativa.

Uma foto do QR impresso ou um número de mesa não abrem a conta. Não há verificação automática de GPS. Se a equipe compartilhar uma liberação válida com alguém de fora, o sistema não consegue comprovar a localização dessa pessoa. A visita já liberada dura até quatro horas ou até encerrar a última comanda do grupo. Na troca de cliente, confira o encerramento antes de reutilizar a mesa.

A leitura física em outro aparelho requer um endereço HTTPS que leve à instalação da pizzaria. O endereço localhost funciona apenas no computador que está executando o sistema. Configure o domínio da instalação antes de imprimir os QR.

## Arquitetura e implantação

- O site separa carrinhos e chaves de envio por modalidade. O rascunho de consumo no salão fica no IndexedDB. A recuperação exige o mesmo navegador e origem. A sessão e as credenciais de acesso não fazem parte do rascunho.
- A migração `018_table_admissions.sql` cria a tabela de liberações. O servidor guarda identificadores protegidos, bloqueia a mesa durante o consumo da liberação e registra o operador. A API recusará visitas antigas. Atualize em período sem atendimento e faça backup antes da migração.
- A migração `020_order_identities.sql` guarda o CPF cifrado em uma tabela vinculada ao pedido. O backend verifica os dígitos do CPF. Essa validação não consulta a Receita Federal nem comprova a titularidade. O CPF não é exibido à equipe ou ao cliente e é removido conforme o prazo configurado para os contatos. A identificação preservada no rascunho da mesa é cifrada e vale por 30 minutos.
- O valor é recalculado no servidor. Na entrega, a cotação é assinada, tem prazo e vincula o endereço ao frete. Alterar o endereço exige nova cotação. A atribuição ao motoboy ocorre após a conferência da equipe.
- A demonstração de desenvolvimento sem chave usa dois destinos de teste, distâncias simuladas e a tarifa configurada. O fluxo de produção usa o CEP, o endereço e o provedor de rotas. Configure a chave do Google Routes no servidor, o endereço de origem, os horários e o raio de entrega antes de ativar delivery real. Não há cobrança online nesta alteração.
- Execute `npm test` para verificar o código e o build. O comando `npm run test:service` usa um MySQL separado na porta 3317. Ele testa QR, troca de liberação, segregação de postos, recebimento no balcão, entrega, acerto e fechamento dos três turnos. Não chama o provedor de rotas.
