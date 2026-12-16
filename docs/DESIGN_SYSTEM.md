# Design system — Ki Sabor V1

## Propósito

O design system serve à operação de pizzaria: reduzir erro, tornar o estado
visível e permitir que cada perfil trabalhe com velocidade. Não é um catálogo de
cards decorativos. Interfaces de garçom, KDS, caixa, cliente e gestão compartilham
tokens e padrões de acessibilidade, mas têm densidade e hierarquia próprias.

## Interface em uso na demonstração de 12/12/2026

A referência implementada está em `frontend/src/house.css`. Ações em vermelho `#a32c1c`, papel `#fffaf0`, texto `#29211d`, divisórias `#e1d8ca` e confirmação `#22634b`. Fraunces identifica a pizzaria e os títulos. DM Sans serve aos formulários, às filas e aos preços. Ambas são servidas com o frontend. Os estados operacionais combinam cor e texto. O QR de impressão usa o SVG original do servidor.

## Direção visual inicial

A identidade recomendada para a V1 usa vermelho institucional e grafite como
base operacional, branco/tons neutros para leitura e dourado apenas como acento
de marca ou atenção não crítica. A paleta verde presente em versões anteriores
deve ser substituída gradualmente em superfícies administrativas; não misturar
temas na mesma tela.

| Token | Valor inicial | Uso |
| --- | --- | --- |
| `--ks-red-700` | `#9F1D22` | ação principal, marca, foco de prioridade |
| `--ks-red-800` | `#781518` | hover/ativo da ação principal |
| `--ks-ink-950` | `#161616` | KDS escuro, texto muito forte |
| `--ks-ink-800` | `#2B2B2B` | títulos e navegação |
| `--ks-surface` | `#FFFFFF` | superfícies de leitura |
| `--ks-canvas` | `#F6F5F3` | fundo administrativo |
| `--ks-line` | `#DDDAD6` | separadores, campos e tabelas |
| `--ks-muted` | `#6E6A66` | texto secundário, nunca para conteúdo crítico sem teste de contraste |
| `--ks-gold-600` | `#A87022` | acento limitado, alerta de atenção não crítica |
| `--ks-success` | `#27734A` | confirmação persistida |
| `--ks-warning` | `#9A5B13` | atraso ou atenção |
| `--ks-danger` | `#B42318` | bloqueio, erro e ação destrutiva |

Os valores são ponto de partida. Cada combinação texto/fundo usada na interface
deve ser verificada contra WCAG 2.2 AA; cor nunca será o único indicador de
estado.

## Tipografia e espaço

- Fonte: `Inter` quando disponível, seguida de fonte de sistema. Evitar fontes
  decorativas em superfícies operacionais.
- Escala: 12 px apenas para metadados; 14–16 px para texto de operação; 18–24 px
  para títulos de seção; KDS usa 18 px ou mais para linhas críticas.
- Escala de espaço: 4, 8, 12, 16, 24, 32 e 48 px. Espaço existe para separar
  decisões; não deve criar áreas vazias sem função.
- Raio: 4–8 px em controles e superfícies. Não arredondar tudo a ponto de perder
  agrupamento visual.
- Elevação: borda e contraste primeiro. Sombra curta e discreta apenas para
  sobreposições, menus e modais.

## Papéis e telas

| Perfil | Prioridade visual | Padrões essenciais |
| --- | --- | --- |
| Garçom móvel | velocidade, mesa certa, rascunho seguro | busca de mesa/produto, carrinho fixo, estado de rede, alvos ≥44 px |
| KDS | leitura à distância e fila | contraste alto, número da mesa/tempo, itens e modificadores, ações de status grandes |
| Caixa | precisão financeira | tabela legível, valores alinhados, confirmação para desconto/cancelamento/fechamento |
| Gerência | decisão e configuração | filtros claros, dados com período/origem, tabelas e estados vazios úteis |
| Cardápio QR | consulta sem conta | busca, categorias, preço/disponibilidade e acessibilidade no celular |

## Componentes

### Botões

- Uma ação primária por contexto. Secundárias usam borda ou texto, não uma
  coleção de botões igualmente chamativos.
- Ações destrutivas exigem rótulo explícito, confirmação contextual e nunca usam
  apenas ícone.
- Área clicável móvel mínima de 44×44 px/pt equivalente; `:hover`, `:active`,
  `:disabled` e `:focus-visible` fazem parte do componente.

### Formulários e busca

- Rótulo visível; placeholder não substitui rótulo.
- Erro aparece junto ao campo, explica a correção e preserva a entrada válida.
- Valores monetários são formatação de saída: a regra e o cálculo vêm do servidor.
- Busca mantém o resultado enquanto a rede responde e anuncia carregamento para
  tecnologia assistiva.

### Status e feedback

- Usar texto + ícone + cor para status. Exemplos: `Pendente de sincronização`,
  `Recebido pelo servidor`, `Em preparo`, `Pronto`.
- Toast é breve e complementar; resultados críticos ficam registrados na tela.
- Skeleton é reservado para conteúdo com forma conhecida; estado vazio e erro
  descrevem o que aconteceu e a próxima ação possível.

### Tabelas, mesas e tickets

- Tabelas financeiras mantêm cabeçalho, alinhamento numérico e linha de total.
- Mapa de mesas usa legenda textual, busca e filtros; não depende só de cor.
- Ticket KDS exibe origem, mesa/comanda, tempo, itens, modificadores, prioridade
  e última atualização. Não aninhar cards sem motivo operacional.

### Modal e confirmação

- Modal só interrompe tarefas para confirmação, edição curta ou detalhe que não
  cabe no contexto. Fechar por teclado, manter foco e devolver foco ao gatilho.
- Para cancelar pedido, liberar mesa, aplicar desconto ou fechar caixa, mostrar o
  impacto e registrar responsável/motivo quando exigido pela regra.

## Responsividade e acessibilidade

- Meta: WCAG 2.2 AA nos fluxos V1.
- Navegação por teclado, foco sempre visível e não escondido, landmarks e nomes
  acessíveis.
- Layout sem rolagem horizontal em 320 px; desktop prioriza tabelas e KDS,
  celular prioriza uma coluna e barra de ação fixa quando necessária.
- Não exigir gesto personalizado: sempre oferecer ação equivalente visível.
- Animação curta e funcional; respeitar `prefers-reduced-motion`.
- Alertas sonoros no KDS têm contraparte visual; nenhuma informação crítica
  depende de áudio, cor ou animação apenas.

## Antipadrões a evitar

- Gradiente, glassmorphism, sombra e badge usados somente para dar aparência de
  novidade.
- Dashboard com KPI ou gráfico sem dado persistido, origem e período.
- Landing-page promocional dentro de uma estação operacional.
- Ícone sem rótulo em ação que pode alterar pedido, dinheiro ou disponibilidade.
- Texto genérico como "tudo pronto" quando há sincronização, integração ou
  homologaçao pendente.

## Adoção

1. Centralizar tokens em CSS e migrar tela por tela, começando por login,
   garçom, KDS e caixa.
2. Extrair controles repetidos (botão, campo, status, modal e estado vazio) sem
   criar uma biblioteca pesada antes da necessidade.
3. Revisar contraste, foco, teclado e responsividade a cada tela alterada.
4. Registrar qualquer exceção de componente e seu motivo no PR ou na documentação.
