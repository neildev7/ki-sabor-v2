# Ki Sabor V8 — Redesign operacional (2026-11-21)

## O que este ZIP entrega

Este pacote é uma continuação da V7 **Hotfix Cardápio / Erro 500**. Todo o backend, migrations e seed foram preservados, e os arquivos atualizados ficam nas **mesmas pastas** para sobreposição de uma instalação local da versão anterior.

### Frontend

- Layout administrativo novo e consistente: menu lateral recolhível em telas menores, cabeçalho, informações de sessão, identificação de funcionário, logout e navegação contextual.
- Dashboard reconstruído com cartões, gráfico de receita e ranking real de sabores, usando somente `/staff/dashboard` — sem inventar vendas ou pedidos.
- Gerência organizada em abas: operação/entregas, cardápio, equipe e QR de mesas. A tela suporta sucesso parcial de solicitações: falha em uma consulta não impede todas as demais áreas de aparecerem.
- Caixa redesenhado em blocos com valores reais, fluxo de pagamento, mesas, abertura, suprimento, sangria e fechamento preservados.
- Cozinha e pizzaiolos com novo board, métricas de fila e status, mantendo os comandos `start` e `complete` do backend.
- Novo pedido com fotos ilustrativas locais, preservando cálculo e validação dos preços no servidor.
- Clientes, login e elementos visuais operacionais atualizados.
- Cardápio público original preservado em conteúdo, com melhoria de fotos ilustrativas para produtos sem imagem oficial.

### Fotos fictícias

Arquivos em `frontend/public/demo/` são imagens de apresentação, não fotografias dos produtos reais. O helper `frontend/src/lib/productImages.js` sempre utiliza primeiro `product.image_path` se o produto tiver imagem cadastrada; caso contrário, seleciona uma imagem demonstrativa local. Nenhum preço, nome, ingrediente ou receita é gravado ou alterado por essas imagens. Pizzas doces recebem uma ilustração identificada, em vez de foto de pizza salgada.

### Motoboys simulados (somente para demonstração)

`http://localhost:5173/simulacao-entregas` — rota disponível **somente ao gerente**. Usa mapa OpenStreetMap incorporado mostrando Lorena/SP, com quatro nomes, pedidos e movimentos fictícios; controles para pausar, continuar e alterar velocidade. A animação é implementada em CSS, funciona sem permissão de geolocalização e não altera o banco nem chama endpoints do backend.

**Muito importante**: é uma **simulação visual** e não mostra o paradeiro real de pessoas ou entregas. A tela real `/motoboy` e o acompanhamento de pedido continuam separados e mantêm seus controles de privacidade. Para carregar a cartografia OpenStreetMap é necessária conexão à internet; sem ela, surge apenas o plano de fundo esquemático, com as animações fictícias.

## Como atualizar a última versão

1. Feche o processo `npm run dev` (`Ctrl+C`).
2. **Faça backup da pasta atual e do banco** se houver informações importantes.
3. Extraia **o conteúdo** do ZIP V8 sobre a raiz da V7 Hotfix, substituindo arquivos com os mesmos nomes. Não crie um nível adicional de pasta.
4. Preserve `ops/.env` e outros segredos locais. Este ZIP não os inclui.
5. Execute `npm run dev` a partir da raiz, com Node.js 24 e Docker Desktop.
6. Acesse `/login`, `/dashboard`, `/gerencia`, `/caixa`, `/cozinha`, `/clientes`, `/novo-pedido` e `/simulacao-entregas` conforme permissões.

**Não é necessário zerar o banco de dados para aplicar o redesign.** A nova versão não inclui migrações adicionais e preserva os dados existentes. `npm run dev:reset-db` APAGA o MySQL local de desenvolvimento, portanto **não use esse comando** sem backup e sem ter certeza de que quer descartar os dados.

## O que foi validado nesta entrega

- 64 testes do backend via `npm --prefix backend test` — sucesso;
- auditorias de código, migrations, rotas frontend/backend, frontend CSP/acessibilidade e ops via `npm --prefix backend run check` — sucesso;
- 20 arquivos JS/JSX parseados por TypeScript sem erros sintáticos;
- comparativo do seed original, contendo 78 pizzas e 5 bordas — não foi modificado.

## Limites desta validação

O ambiente de desenvolvimento disponível não permitiu `npm ci` do frontend, porque a dependência `set-cookie-parser@2.7.2` não estava no cache offline. Por isso **não foi possível executar o build do Vite nem testar visualmente as páginas em navegador com o backend e MySQL reais**. O pacote não é homologação para uso em produção. Para uso comercial real, concluir testes integrados de login, pedidos, caixa, impressões, entregas, permissões, backups, rede e LGPD, além de configurar os serviços externos exigidos. A parte de emissão fiscal continua sujeita a integração/homologação própria.

## Se ainda aparecer o erro 1045 do MySQL

Esse erro indica falha de autenticação no banco **antes** de iniciar o frontend. Ele não pode ser corrigido por uma alteração visual. Confira a senha configurada em `ops/.env` e a senha registrada no volume Docker. Não resetar um banco com dados importantes sem backup.
