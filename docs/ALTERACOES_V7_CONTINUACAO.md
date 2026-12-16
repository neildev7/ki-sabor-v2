# Ki-Sabor — continuação da V7 (entrega incremental)

Este pacote foi produzido a partir do ZIP **Ki-Sabor-V7-DEV-UM-COMANDO.zip** recebido. O frontend original, as rotas existentes, a estrutura Docker/Caddy e a stack React/Express/MySQL foram mantidos. Não foram inseridos produtos, sabores, preços ou indicadores falsos.

## Implementado nesta continuação

1. **Dashboard com períodos e comparação**: hoje, ontem, semana atual, mês atual e intervalo personalizado de até 90 dias; receita de pedidos finalizados e pagos, ticket médio, período anterior, série diária e sabores presentes nos pedidos. Filas, entregas, serviços e caixa continuam mostrando informações operacionais em tempo real independentemente do filtro.
2. **Produtos na gerência**: cadastro e edição com categoria, descrição, preço-base, ingredientes, alérgenos, estação, meio a meio, disponibilidade e destaque. Upload de imagem PNG/JPEG/WebP de até 5 MB usando rota protegida já existente. Pausar/ativar produtos preservado. Cadastro e edição dependem de confirmação do backend.
3. **Gestão de funcionários**: visualização completa e ativação/desativação de acessos através da API, com proteção para a própria conta e a última conta gerente no backend.
4. **Caixa**: resumo das formas de pagamento, valor em espécie esperado, sangria, suprimento, histórico de fechamentos, fechamento com contagem de dinheiro e bloqueio de fechamento quando existem pedidos/acertos em aberto. Incluído pagamento de pedidos liberados do balcão/retirada.
5. **Pedidos internos**: rota `/novo-pedido`, acessível a gerente e caixa, com seleção de produtos reais do cardápio, tamanhos, combinações compatíveis, bordas, quantidades, observações, canal de pedido, cliente opcional (obrigatório para telefone), busca de nome no cadastro por telefone e criação idempotente via API. O servidor calcula o valor definitivo.
6. **Clientes**: rota `/clientes`, exclusiva da gerência, com criação, edição, busca, exclusão de cadastro, endereço opcional, observações e histórico de até 100 pedidos associados ao telefone. A tabela `customers` é criada pela migration `009_customers.sql`. Endereço e observações são criptografados usando a chave já existente do backend. O cadastro não é criado automaticamente ao receber um pedido; requer ação do gerente. O histórico continua armazenado segundo as regras de retenção do sistema.
7. **Retenção**: a rotina de manutenção remove cadastros antigos e sem pedidos recentes conforme `retentionDays` configurado, antes de anonimizar os pedidos antigos.

## Testes efetivamente executados neste ambiente

- `npm --prefix backend test`: **58 testes aprovados**, 0 falhas; testes adicionais cobrem validação de períodos financeiros e de dados cadastrais.
- `npm --prefix backend run check`: auditorias de código-fonte, migrations, contratos frontend/backend, frontend estático e arquivos de operação aprovadas.
- Parsing de **15 arquivos JSX** com o compilador TypeScript: 0 erros de sintaxe.
- Verificação de sintaxe Node.js dos arquivos backend alterados: aprovada.

**Limites importantes:** aqui havia Node.js 22 em vez de Node.js 24, o Docker/MySQL local não estava disponível e a instalação offline do frontend falhou por dependência ausente do cache npm; a tentativa de instalar o backend também não se completou (pasta `node_modules` incompleta), impedindo o teste de inicialização da API. Portanto não foram executados build Vite, testes manuais em navegador, migrations num MySQL real, pedidos de ponta a ponta, emissão fiscal ou geolocalização real. Não considerar o sistema homologado para produção apenas com essas verificações.

## Como validar no ambiente de desenvolvimento (Windows/Docker)

1. Instale Node.js 24 e inicie o Docker Desktop.
2. Extraia este ZIP para uma pasta própria; não sobreponha a instalação operacional ou os arquivos de dados em produção.
3. Execute `npm run dev` na raiz. O fluxo cria MySQL **de desenvolvimento** isolado, instala dependências, aplica migrations e seed.
4. Abra `http://localhost:5173`, entre com o usuário gerente de desenvolvimento documentado no README e altere o PIN antes de qualquer uso real.
5. Exercite: login, cadastro/edição de produtos, cadastro de clientes, pedido interno, fluxo da cozinha, liberação, pagamento, sangria, suprimento, fechamento, visualização do dashboard e histórico do cliente.
6. Em banco já existente, faça backup e revise a migration `009_customers.sql` e o comportamento do seed antes de executar. **Nunca** use `dev:reset-db` em uma base com dados que precisam ser preservados.

## Ainda não concluído / dependências externas

- Não há garantia de autenticação, pagamento, fechamento ou persistência em banco real sem execução de integração.
- Emissor fiscal de NFC-e exige homologação e integração com provedor externo; a fila interna não autoriza nota fiscal.
- Cotação e despacho de entregas dependem de configuração da API Google Routes; o rastreamento requer autorização de localização e condições reais de dispositivo.
- Cadastro de clientes possui histórico vinculado a telefone, não relacionamento formal `customer_id`; alterações de telefone poderão deixar pedidos anteriores vinculados ao número antigo. Um fluxo completo de privacidade/portabilidade/exclusão de dados históricos precisa de validação LGPD.
- Os tamanhos e adicionais por produto contam com backend, mas ainda não receberam uma interface dedicada de manutenção nesta entrega.
- Não foram implementados meios de pagamento online nem integração com impressora fiscal.
- Revisar fuso horário de operação (`CURRENT_DATE()` do MySQL) com a configuração do servidor antes de homologar os relatórios diários em produção.

O objetivo deste pacote é uma **evolução utilizável e testável da V7**, não uma declaração de que todos os critérios de produção do briefing já estão satisfeitos.
