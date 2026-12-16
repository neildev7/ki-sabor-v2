# 50 verificações essenciais para o site

A coluna **Aplicação no Ki Sabor** registra a verificação ou a correção correspondente. Onde a evidência depende do ambiente de destino, a verificação continua pendente para uso comercial. Os testes automatizados cobrem regras e cenários representativos.

| Nº | Verificação | Aplicação no Ki Sabor |
|---|---|---|
| 1 | A entrada explica o que o visitante pode fazer | A página inicial oferece retirada, salão e delivery. |
| 2 | A navegação principal é fácil de encontrar | Cardápio, equipe e privacidade têm acesso pela entrada. |
| 3 | URLs inválidas explicam a saída | A SPA agora mostra uma página de erro com retorno ao início. |
| 4 | Cada página tem título que identifica a tarefa | A navegação atualiza o título de pedido, conta, equipe e operação. |
| 5 | O idioma e o conteúdo de busca identificam o site | HTML em `pt-BR` e descrição de cardápio e cobertura local. |
| 6 | A interface cabe em celular, tablet e desktop | Estilos responsivos existentes. Fluxo do cliente verificado em tela móvel emulada. Tablet da cozinha e aparelhos físicos ficam para o ensaio da loja. |
| 7 | O fluxo pode ser usado com teclado | Link de salto agora foca o conteúdo visível. Formulários e ações mantêm controles nativos. |
| 8 | Diálogos têm nome e comportamento de foco | Diálogos nativos com nome acessível e fechamento por Escape. |
| 9 | Campos, botões e imagens têm nomes claros | Revisados labels do checkout, texto da rua e nomes das ações. |
| 10 | Erros e sucesso aparecem de forma perceptível | Alertas de erro, mensagens de carregamento e status de pedido na interface. |
| 11 | Contraste e tamanho de toque permitem uso confortável | Estilos da interface e da marca preservados. A auditoria visual completa de contraste e toque fica pendente. |
| 12 | Movimento respeita a preferência do usuário | O CSS trata `prefers-reduced-motion` nas animações e na navegação do cardápio. |
| 13 | O build de produção compila sem falhas | Verificação pelo `npm test`, que inclui build do Vite. |
| 14 | Imagens e fontes carregam de forma previsível | Marca pré-carregada, dimensões declaradas e fontes versionadas. |
| 15 | Arquivos estáticos usam cache apropriado | Caddy envia cache longo para assets com hash e `no-store` nas áreas sensíveis. |
| 16 | A experiência em conexões lentas é medida | Build inspecionado. Core Web Vitals em dispositivo e conexão reais ficam para a implantação. |
| 17 | Campos são validados no navegador e no servidor | Checkout valida contato e formato. A API valida itens, disponibilidade e endereço. |
| 18 | A busca retorna resultados pertinentes | A busca de clientes por nome agora impede que um filtro de telefone vazio aceite todos os cadastros. |
| 19 | Catálogo mostra preços e tamanhos coerentes | Preço calculado pelo servidor em centavos, com tamanho, fatias, borda e sabores. |
| 20 | Carrinho guarda contexto sem expor credenciais | Carrinhos separados por modalidade. Rascunho do salão em IndexedDB sem autorização da mesa. |
| 21 | O total é mostrado antes de registrar o pedido | Checkout e WhatsApp exibem itens, total e frete antes da confirmação. |
| 22 | Reenvios não geram vendas duplicadas | Idempotência de pedidos e pagamentos. O WhatsApp também deduplica eventos recebidos. |
| 23 | Cotação vencida ou usada tem caminho de recuperação | O checkout limpa a cotação e pede novo cálculo. O WhatsApp volta à etapa de endereço. |
| 24 | Entrega aplica cobertura geográfica no servidor | CEP validado em Lorena ou Canas, SP. O cálculo mantém o raio e os horários da loja. |
| 25 | Endereços incompletos podem ser corrigidos | Um CEP geral exige rua. O formulário e a conversa permitem informar esse campo. |
| 26 | Atendimento de mesa exige a autorização correta | QR impresso pede liberação presencial de uso único e a visita expira. |
| 27 | Produção recebe tarefas por estação | A criação do pedido gera tarefas de bar, cozinha e pizzaiolo. |
| 28 | Caixa sabe o canal de entrada do pedido | Pedidos do WhatsApp são identificados no caixa da frente e no despacho. |
| 29 | O fechamento contabiliza pedidos e recebimentos | Turnos separados e encerramento bloqueado com pendências. |
| 30 | Acompanhamento mostra apenas o dado necessário | Rastreio por token e GPS somente durante a rota. |
| 31 | A integração com IA tem limites de ação | Saída estruturada a partir do catálogo. Confirmação e gravação são decisões do código do servidor. |
| 32 | A conversa oferece saída e atendimento humano | Comandos de recomeço, cancelamento de rascunho e contato da equipe. |
| 33 | O sistema lida com indisponibilidade externa | Prazos de rede, circuit breaker no frete e repetição controlada da fila. O ensaio dos provedores reais fica pendente. |
| 34 | Aplicação e sessões de produção usam HTTPS | Compose e Caddy configurados. O domínio e o certificado reais exigem validação no destino. |
| 35 | Permissões são verificadas na API | Endpoints da equipe verificam sessão, papel e posto operacional. |
| 36 | Alterações do navegador verificam origem e CSRF | Controles existentes mantidos. A entrada separada da Meta exige assinatura HMAC. |
| 37 | Webhooks autenticam origem e tratam duplicidade | Assinatura validada sobre o corpo original, verificação de número comercial e índice único de evento. |
| 38 | Requisições têm limites de tamanho e frequência | Limites de JSON, texto de pedido, tamanho e frequência no backend. |
| 39 | Tokens e senhas ficam no servidor | Variáveis de exemplo sem valores reais. Integração explícita e desativada por padrão. |
| 40 | Áreas privadas evitam indexação e cache | Cabeçalhos do Caddy ampliados para telas de equipe e rastreio. |
| 41 | O cliente encontra informações sobre privacidade | Página de privacidade ligada à entrada e ao checkout, com prazo e contato do servidor. |
| 42 | Dados coletados são limitados e têm prazo | Endereço e conversa cifrados, exclusão de conteúdo processado e limpeza diária de autorizações e rascunhos vencidos. |
| 43 | Logs dão contexto sem copiar segredos | API tem ID de requisição. Falhas da fila registram o identificador interno, sem texto ou telefone. |
| 44 | Dependências são reproduzíveis e monitoradas | Lockfiles e verificações de dependências nos workflows. Ausência de alertas pode mudar a cada atualização. |
| 45 | Migrações são incrementais | Migração 019 adiciona origem e fila, preservando os pedidos anteriores. |
| 46 | Backup contempla o banco e as chaves usadas | Os campos do WhatsApp entram na rotação e verificação das chaves. Restauração externa permanece pendente. |
| 47 | Alarmes e prontidão são observáveis | `/api/health/ready` confere migrations e banco. Alertas ativos para fila e provedores ficam para o destino. |
| 48 | Cenários críticos têm testes integrados | `npm run test:service` percorre salão, retirada, entrega, caixa e fila do WhatsApp com provedores simulados. |
| 49 | Pagamentos e emissão fiscal têm homologação separada | Recebimento registrado no caixa. Pagamento online, emissão real e impressão física ficam para homologação comercial. |
| 50 | Ativação e procedimento de suporte estão documentados | Guia do WhatsApp, runbook de produção e checklist mantidos no repositório. Ensaio com a equipe antes da ativação. |
