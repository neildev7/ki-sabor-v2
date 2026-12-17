# Ki Sabor V9 — estações independentes, pedido guiado e entregas na gerência

## Escopo e decisões

Continuação integral da V8, mantendo React/Vite, Express/MySQL, a identidade Ki Sabor e a rotina original de seed com **78 pizzas**. O código do seed e os dados oficiais de nome, ingrediente e preço não foram substituídos por material de demonstração. Fotografias locais ilustrativas são utilizadas apenas quando não há fotografia oficial; jamais alteram o produto no banco.

### Ambientes por perfil

| Perfil autorizado | URL de entrada | Interface |
| --- | --- | --- |
| MANAGER | `/dashboard` | Indicadores exclusivamente de gerência; `/gerencia` e `/clientes` |
| CASHIER | `/caixa` | Atendimento, recebimentos e `/novo-pedido` |
| KITCHEN | `/cozinha` | KDS dedicado de cozinha, sem navegação administrativa |
| PIZZAIOLO | `/pizzaiolos` | KDS exclusivo da estação de pizzaiolo, sem navegação administrativa |
| COURIER | `/motoboy` | Tela de entregas do entregador cadastrado, independente da gerência |

A UI não concede acesso cruzado. As rotas protegidas conferem o papel. O backend também valida papel por endpoint, incluindo separação entre os dois KDS.

**Atenção:** cada estação é uma interface e uma sessão separada, não um executável nativo distinto. Mesmo servidor e banco central permitem pedidos sincronizados entre departamentos.

### Pedido guiado do cliente e do caixa

- O mesmo componente `PizzaConfigurator` foi implantado em `/cardapio` e `/novo-pedido` para impedir divergência visual/comercial.
- Fluxo: **tamanho → 1 a 4 sabores → quantidades de fatias por sabor → borda opcional → quantidade/observação → botão fixo para adicionar**.
- No meio a meio ou com três/quatro sabores, o preço unitário é o **maior valor completo de sabor no tamanho** entre os escolhidos, **mais borda opcional**. Não se somam preços de todos os sabores, nem se calculam médias.
- O backend repete esse cálculo e rejeita sabores repetidos, combinações incompatíveis, excesso de sabores e soma incorreta de fatias.
- Cada sabor aparece no item do pedido com suas fatias, incluindo informações entregues ao KDS de pizzaiolo.
- A quantidade de fatias é configurada por tamanho na seção **Gerência → Cardápio → Tamanhos e divisão de fatias**.

**Antes de colocar em operação:** confirmar com o responsável o número correto de fatias de cada tamanho. A migration define **8** como valor inicial de compatibilidade; isto **não** representa uma alegação de que todas as pizzas da Ki Sabor têm oito fatias.

### Banco de dados e compatibilidade

- Nova migration `database/migrations/010_flavor_portions.sql` adiciona `global_sizes.slices_count` e `order_item_flavors.slice_count`.
- Pedidos anteriores de um ou dois sabores continuam aceitos quando não enviam `sliceCounts`; pedidos novos com três ou quatro sabores devem enviar a divisão completa.
- O seed não foi convertido em demonstração. Usuários, pedidos, caixa, clientes e entregas reais permanecem no MySQL.
- **Não executar `npm run dev:reset-db` para atualizar**: esse comando apaga o banco local de desenvolvimento.

### Entregas e demonstração de Lorena/SP

- **Gerência → Motoboys e entregas** une uma lista de entregas **reais do banco** e seu despacho com um mapa de **treinamento** independente.
- Endpoint novo: `GET /api/staff/delivery/active`, restrito à gerência. Mostra entregas atribuídas/em rota e nome do motoboy, sem inventar coordenadas de GPS.
- Mapa de demonstração sobre OpenStreetMap em Lorena/SP, quatro personagens e pedidos fictícios, animação, rotas visuais, seleção de entregador, filtros, velocidade, pausa/reinício e detalhes do percurso. **Velocidade e posições são simuladas; não há rastreamento nem tempo real.**
- `/simulacao-entregas` só redireciona para `/gerencia?aba=motoboys`, que requer sessão de gerente.

### Aplicativos para PC e tablets Android — base inicial

- Manifesto web e ícones 192/512 incluídos em `frontend/public`. A interface pode ser usada no navegador em modo responsivo e preparada para instalação no formato **PWA** em ambiente HTTPS ou `localhost`, quando o navegador oferecer a opção de instalação.
- **Não** foi implementado service worker, sincronização offline, notificações push, instalador Windows, APK Android nem distribuição nas lojas. A instalação PWA depende de HTTPS, permissões do navegador e infraestrutura de hospedagem.
- Para um projeto de implantação, fixar os tablets em modo quiosque e considerar a restrição de permissões e a reconexão dos KDS.

## Instalação sobre a V8

1. Pare o processo (`Ctrl+C`) e faça backup da pasta e de qualquer banco importante.
2. Extraia o ZIP V9 sobre o projeto antigo, substituindo arquivos existentes, **sem sobrescrever o arquivo `ops/.env`**.
3. Verifique Node.js 24 e Docker Desktop.
4. Na raiz, execute `npm run dev`. O script prepara o banco e executa as migrações sequenciais. **Não faça reset do banco.**
5. Entre como usuários com papéis correspondentes para verificar cada estação.
6. Na gerência, ajuste as fatias por tamanho antes de receber pedidos.

## Testes e limites da entrega

- `npm --prefix backend test`: testes unitários/de contrato executados sem falhas no ambiente disponível.
- `npm --prefix backend run check`: auditorias estáticas e de rotas, migrations, permissões e frontend executadas sem falhas.
- Arquivos JSX passaram por verificação sintática com TypeScript transpileModule.
- **Não foi possível rodar o build final do Vite nem a homologação integrada no navegador com MySQL/Docker** neste ambiente: Node instalado é 22 e cache offline de dependências é incompleto. Esses passos precisam ser concluídos na máquina de implantação.
- Não considerar a V9 homologada para operação comercial sem teste real de fluxo completo, regras fiscais, backups, acesso por função e falhas de conectividade.
