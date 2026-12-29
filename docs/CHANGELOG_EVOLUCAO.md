# Evolução local

## Divisão por pessoa

- A migração 024 cria visitas e participantes com IDs próprios. Pedidos novos podem apontar para o participante.
- O resumo e a conta consultam os participantes no servidor a cada oito segundos. Nomes iguais aparecem com identificadores diferentes.
- Agrupamento, separação e transferência de mesas atualizam as visitas. Na separação, os participantes com pedidos abertos na mesa retirada recebem novos IDs para essa mesa.
- Pedidos antigos sem participante vinculado continuam visíveis separadamente.

## Estoque e fidelidade

- A migração 025 acrescenta ingredientes, unidades base, fichas versionadas, planos de consumo e movimentos.
- A ficha considera tamanho, quantidade e proporção dos sabores. O plano é registrado na criação do pedido e o consumo ocorre no fechamento. Pedidos cancelados e não pagos não geram baixa automática.
- A gestão permite entradas, ajustes, consulta de saldo, limite mínimo e histórico. Pedidos sem ficha completa são sinalizados na gestão.
- A migração 026 acrescenta programa de pontos desativado por padrão, inscrição, benefícios, créditos com validade e resgates. A regra usa centavos por ponto e considera o valor dos produtos no fechamento.
- Clientes inscritos e identificados pelo telefone recebem créditos automaticamente. Créditos sem identificação podem ser vinculados pela equipe após confirmação. Resgates usam créditos válidos por ordem de vencimento e uma chave de repetição.
- O benefício é entregue pela equipe. Não há desconto automático no PDV nem emissão fiscal específica para o benefício.

## Interface e indicadores

- A tela de soluções apresenta recursos e links de acesso sem simular ativação.
- Um limite de erro de renderização oferece recuperação da página.
- O painel mostra espera e preparo por estação, tempos até entrega e quantidade de registros usados no cálculo.
- O cardápio público ganhou título principal na apresentação.
- As páginas administrativas e operacionais são carregadas sob demanda. O tamanho do arquivo JavaScript principal foi comparado entre builds.

## Arquivos principais

- Serviços em `backend/src/services/` e rotas em `backend/src/routes/`.
- Telas em `frontend/src/pages/Gerencia/`, `ContaMesa/`, `ResumoPedido/`, `Dashboard/` e `Solucoes/`.
- Migrações 024, 025 e 026 em `database/migrations/`.
- A migração 027 reconhece os nomes explícitos de carne moída para pré-preparo em catálogos existentes.
- Testes em `backend/tests/` e `backend/tests/integration/`.

As alterações locais anteriores foram preservadas. As migrações 022 e 023 e a impressão de conferência já estavam presentes na árvore de trabalho. Nenhuma dependência de execução foi acrescentada ao projeto nesta etapa. O Playwright foi instalado temporariamente fora do repositório para os testes de navegador.
