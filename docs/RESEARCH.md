# Pesquisa de produto e UX — Ki Sabor V1

Data da pesquisa: 09 de dezembro de 2026.

## Método e limites

Foram consultadas documentações públicas e materiais oficiais de fornecedores de
POS/KDS, além de padrões técnicos de acessibilidade e segurança. Esta pesquisa
não afirma estatísticas de mercado nem reproduz interfaces, marcas ou código de
terceiros. Ela serve para transformar comportamentos observados em decisões de
produto verificáveis para o Ki Sabor.

Não foram entrevistados funcionários da Ki Sabor nem observada uma operação
real. Antes de ativar o sistema em produção, as decisões de fluxo abaixo devem
ser validadas em um turno de teste com gerente, caixa, pizzaiolo, cozinha e
garçons.

## Fontes consultadas

| Fonte | O que foi observado | Aplicação no Ki Sabor |
| --- | --- | --- |
| [Lightspeed — About orders](https://resto-support.lightspeedhq.com/hc/en-us/articles/226405408-About-orders) | O produto diferencia fluxo por mesas, balcão e retirada; a visão de mesas atende serviço à mesa. | O mapa de mesas é a entrada principal do garçom; canais de balcão/entrega não devem se confundir com uma mesa. |
| [Toast — Kitchen configuration](https://support.toasttab.com/en/article/Basic-Kitchen-Configuration) | Itens, cursos e opções de serviço precisam de regras explícitas para aparecerem na estação certa. | Produto precisa possuir setor de produção; o envio cria tarefas por setor a partir de dados persistidos. |
| [Toast — diagnóstico de pedidos no KDS](https://support.toasttab.com/en/article/Troubleshoot-In-House-Orders) | Falhas de chegada ao KDS normalmente envolvem estação, roteamento ou filtros; o diagnóstico deve ser rastreável. | Guardar evento de envio/recebimento e expor estado de roteamento por item, sem depender só de WebSocket. |
| [TouchBistro KDS](https://www.touchbistro.com/kitchen-display-system/) | Tickets imediatos, itens/modificadores claros, estações específicas e histórico ajudam a reduzir erro operacional. | KDS deve exibir mesa, tempo, itens, modificadores e histórico recuperável; não apenas um cartão decorativo. |
| [Square — Table management](https://squareup.com/help/us/en/article/8146-customize-table-management-settings) | Configuração de mesas faz parte do modo operacional do restaurante. | O layout de mesas precisa refletir a planta configurável, não uma lista fixa no código. |
| [W3C — WCAG 2.2](https://www.w3.org/TR/WCAG22/) | WCAG 2.2 acrescenta foco não obscurecido, tamanho mínimo de alvo, autenticação acessível e entrada redundante. | Meta de acessibilidade da V1: WCAG 2.2 AA nos fluxos de pedido, caixa, KDS e administração. |
| [Apple HIG — buttons](https://developer.apple.com/design/human-interface-guidelines/buttons) e [acessibilidade](https://developer.apple.com/design/human-interface-guidelines/accessibility) | Controles precisam ter região de toque confortável, estado de pressionado e espaçamento adequado; 44×44 pt é uma boa referência móvel. | Garçom prioriza ações com uma mão, alvo de toque ≥44 px/pt equivalente e resposta visual imediata. |
| [Apple HIG — princípios de design](https://developer.apple.com/design/human-interface-guidelines/design-principles) | Consistência, feedback explícito, transparência e recuperação de erros geram confiança. | Toda confirmação de pedido deve declarar se está local, aguardando sincronização ou recebida pelo servidor. |
| [OWASP API Security Top 10](https://devguide.owasp.org/en/07-training-education/07-api-top-ten/) e [Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) | Autorização por objeto/função e autenticação são riscos centrais; permissão deve ser validada em cada requisição. | Backend valida papel e propriedade/escopo de mesa ou pedido em toda rota, não apenas esconde botões no frontend. |
| [OWASP Input Validation Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html) | Validar sintaxe e semântica no servidor, impor limites e preferir allowlists. | Pedidos, observações, ids, modificadores e arrays são validados no backend; preço nunca é aceito do cliente. |

## Aprendizados aplicáveis

### 1. Atendimento começa pela mesa, não por um formulário genérico

Para serviço de salão, a pessoa deve localizar uma mesa rapidamente, entender o
estado dela e continuar uma comanda aberta. A V1 deve oferecer busca, filtros de
estado e uma planta configurável. Abertura, transferência, união e fechamento
precisam ser operações de domínio auditáveis e concorrentes devem resultar em
conflito explícito, nunca em sobrescrita silenciosa.

### 2. Pedido é uma revisão guiada, não uma conversa com a tela

O produto frequente deve ser incluído com poucos toques por busca e categorias;
configurações (tamanho, sabores, borda, adicionais, retirada de ingredientes,
observações) só surgem quando são necessárias. Um carrinho persistente exibe
quantidade, modificadores, subtotal calculado pelo servidor e ação inequívoca de
enviar. A futura IA/Voz apenas pode preencher o rascunho; confirmação humana e
validação no servidor continuam obrigatórias.

### 3. KDS é fluxo por setor e por item

Um pedido pode gerar tarefas para pizzaria, cozinha, bar e expedição. A origem
deve ser a configuração de setor do produto, não um `if` de interface. Cada
estação vê o recorte que lhe cabe, mas expedição visualiza dependências para
liberar o pedido. Ações de status devem ser idempotentes, registradas e
recuperáveis após recarregar a página.

### 4. Estados operacionais precisam ser honestos

"Salvo no aparelho", "aguardando envio", "recebido pelo servidor" e
"encaminhado à produção" são estados diferentes. A V1 não deve usar indicador
verde genérico como substituto de confirmação. Uma fila local persistida exige
idempotency key por intenção de envio, política de tentativas e tela de
reconciliação.

### 5. Caixa e administração exigem densidade, rastreabilidade e sobriedade

Valores financeiros, descontos, cancelamentos e divisões de conta devem revelar
responsável, horário e motivo quando aplicável. Métricas do painel só podem
mostrar dados do banco e devem indicar período/filtro. Se não há dado, o estado
vazio explica a ação seguinte em vez de preencher gráficos fictícios.

## Decisões de produto para a V1

1. **Fonte de verdade:** banco de dados. Eventos em tempo real aceleram a UI,
   mas consulta/reconciliação da API confirma estado.
2. **Roteamento:** cada produto terá um setor de produção; o pedido persiste e
   gera tarefas independentes por setor.
3. **Pizzas:** regra de preço, limite de sabores e divisão de fatias residem no
   backend e são configuráveis por estabelecimento.
4. **Garçom móvel:** mapa → comanda → busca/categorias → revisão → confirmação;
   ações principais ficam ao alcance do polegar e não há botão de microfone até
   a V2 ter captura e consentimento reais.
5. **Contingência:** pedidos pendentes têm identidade local, carimbo de hora e
   feedback de sincronização. Nenhum pedido é marcado como enviado à cozinha sem
   confirmação do servidor.
6. **KDS:** tipografia grande, contraste alto, fila organizada por tempo/status,
   modificadores destacados e histórico acessível a pessoas autorizadas.
7. **Segurança:** autorização no backend por função e objeto, validação de
   entrada, limites de taxa, auditoria de operações sensíveis e segredos apenas
   no ambiente.
8. **Pesquisa de campo antes de produção:** validar nomes dos estados, mapa,
   prioridades e o fluxo de pico com a equipe que vai operar o restaurante.

## Padrões que não serão copiados

As fontes foram usadas para entender problemas operacionais, não para copiar
identidade visual. O Ki Sabor manterá linguagem, marca e componentes próprios.
Não serão tratados como recursos reais: botões de voz sem captura, integração
fiscal/TEF sem credencial e homologação, métricas inventadas ou estados de pedido
sem persistência.
