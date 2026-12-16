# Frontend integrado — base visual original Ki-Sabor

Esta versão usa como referência principal o frontend fornecido pelo proprietário do projeto em `ki-sabor (2).zip`. A intenção não é redesenhar a interface: a estrutura visual, cores, cards, bottom sheet do cardápio, Home, Caixa e KDS foram preservados sempre que possível.

## Alterações visuais deliberadamente pequenas

- remoção dos emojis decorativos;
- remoção do contêiner global de 480 px com sombra que fazia o site parecer um mock de celular no desktop;
- conteúdo do cliente continua compacto e confortável no celular, mas a página ocupa a viewport normalmente;
- ajustes pontuais de foco, acessibilidade, mensagens de erro e responsividade;
- nenhuma biblioteca de componentes visuais foi adicionada.

## Integração com o backend atual

O visual antigo foi conectado ao backend seguro atual. O frontend não usa PIN mestre, armazenamento persistente do navegador para autenticação, cliente HTTP externo nem preço confiado ao navegador. A equipe usa sessão HttpOnly + CSRF e as regras/preços de pedidos são validados no servidor.

Rotas principais:

- Cliente: `/`
- Cardápio: `/cardapio`
- Resumo: `/resumo-pedido`
- Status: `/status/:id_pedido`
- Conta da mesa: `/conta`
- Login: `/login`
- KDS Cozinha: `/cozinha`
- KDS Pizzaiolos: `/pizzaiolos`
- Caixa: `/caixa`
- Dashboard do gerente: `/dashboard`
- Gerência: `/gerencia`
- Motoboy: `/motoboy`
- Mapa público do motoboy: `/rastreio-motoboy`

## Cardápio da pizzaria

O seed contém 78 pizzas transcritas das duas fotos de cardápio fornecidas: 73 salgadas e 5 doces. Os nomes, ingredientes exibidos e preços-base seguem as fotos. O seed também contém as bordas recheadas mostradas no cardápio:

- Mussarela — R$ 12,00
- Cheddar — R$ 12,00
- Requeijão cremoso — R$ 12,00
- Chocolate ao Leite — R$ 20,00
- Chocolate Branco — R$ 20,00

A observação do cardápio também é exibida: “Todas as pizzas acompanham molho, orégano e azeitonas.”

As fotos não apresentam tabela de preços por tamanho. Por isso esta versão não inventa adicionais P/M/G: a instalação limpa usa um tamanho de preço-base chamado “Tradicional”.

## Mapa do motoboy

A tela de motoboy usa geolocalização do aparelho durante uma rota ativa e envia posições ao backend. A visualização utiliza OpenStreetMap. O cliente só recebe posição aproximada quando o backend permite e a rota está ativa.

### Banco de desenvolvimento já existente

O `.env.local.example` usa `SYNC_PHOTO_MENU=1`. Ao executar o seed em um banco local de versões anteriores, as 78 pizzas das fotos têm nome/descrição/preço e regras operacionais sincronizados e pizzas antigas fora desse catálogo são desativadas. Esta flag não deve ser usada automaticamente em produção.
