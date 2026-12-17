# Pedidos pelo WhatsApp

O canal atende em português do Brasil e aceita retirada e entrega para clientes com CEP de **Lorena ou Canas, SP**. Na entrega, o ViaCEP resolve o município e o Google Routes calcula o trajeto. O raio, a tarifa, os horários e as pausas seguem as regras já configuradas no Ki Sabor. Um CEP geral exige a rua. A retirada continua no balcão da pizzaria em Lorena.

## Como o cliente faz um pedido

1. Escolhe entrega ou retirada. Para retirada, informa o CEP. Para entrega, informa `CEP; número; rua (se o CEP for geral); complemento (opcional)`.
2. Envia os itens em texto livre. A IA interpreta nomes, quantidades, tamanhos, sabores, borda e observações usando o catálogo ativo. Ela recebe apenas o texto dessa etapa e o catálogo. Para alterar o pedido, envie a lista completa novamente.
3. Confere itens, endereço, frete e total, e responde com `CONFIRMAR` seguido do código da revisão. O servidor recalcula os preços e cria o pedido pelo mesmo serviço que atende o site.
4. Recebe o número. O pedido aparece como **WhatsApp** no caixa da frente e gera as tarefas de produção. O pagamento continua na retirada ou na entrega.

`CARDÁPIO` abre o catálogo. `RECOMEÇAR` e `CANCELAR` encerram o rascunho. Para tratar pedido já enviado, a pessoa deve falar com a equipe. `ATENDENTE` informa o contato humano configurado ou abre a página da pizzaria e encerra o rascunho. A equipe deve acompanhar o próprio canal de suporte.

## Como habilitar em uma instalação HTTPS

1. Aplique as migrações, incluindo a `019_whatsapp.sql`, e valide `/api/health/ready`.
2. Prepare o aplicativo Meta com WhatsApp Business Cloud API, o número comercial e as permissões de mensagens. Configure `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET` e a versão vigente da API em `WHATSAPP_GRAPH_VERSION`. Gere um valor aleatório de pelo menos 24 caracteres para `WHATSAPP_VERIFY_TOKEN`.
3. Configure `OPENAI_API_KEY` e, se necessário, `WHATSAPP_AI_MODEL` com um modelo disponível que aceite saídas estruturadas. O padrão é `gpt-4.1-mini`. Para atendimento humano use `WHATSAPP_HUMAN_PHONE` com 55, DDD e número. Para delivery, configure `GOOGLE_ROUTES_API_KEY` e confira origem, raio, tarifas e horários, inclusive para Canas.
4. Em homologação, defina `WHATSAPP_ENABLED=1` e reinicie o backend. Na Meta, configure `https://SEU_DOMINIO/api/webhooks/whatsapp` com o mesmo token de verificação e assine o campo `messages`. O servidor valida a assinatura de cada POST com o segredo do aplicativo.
5. Com o número de teste, confirme retirada, entrega, endereço fora da área, CEP geral, repetição de evento, alteração de preço, expiração e atendimento humano. Confira a rota física e os custos dos provedores antes de habilitar o número comercial.

Use as variáveis do servidor a partir de `ops/.env.production.example`. A ativação do canal depende das contas e das credenciais da pizzaria. O webhook fica desativado por padrão e na demonstração pública. [WhatsApp Cloud API](https://developers.facebook.com/docs/whatsapp/cloud-api/) · [Saídas estruturadas da OpenAI](https://platform.openai.com/docs/guides/structured-outputs)

## Operação da fila e dados

O webhook grava os eventos no MySQL e retorna depois da persistência. O processamento respeita a ordem da fila por contato e descarta eventos repetidos pelo identificador da Meta. A confirmação usa idempotência no serviço de pedidos. Se a resposta ficar pendente, a fila tenta enviá-la novamente. Uma interrupção entre o aceite da Meta e o registro local pode repetir a mensagem de retorno, com o mesmo número de pedido.

A conversa expira após 30 minutos de inatividade. A cotação e a revisão têm prazos próprios. A fila cifra mensagens e respostas e apaga o conteúdo ao concluir ou esgotar tentativas. A manutenção diária remove registros de deduplicação após sete dias e apaga sessões expiradas. O processamento de cada mensagem tem até quatro tentativas. Cada processo limita a interpretação a seis mensagens por contato e 30 no total por minuto. O log do backend registra falhas finais sem o conteúdo da conversa. A rotação de chaves e o manifesto de backup verificam os novos campos cifrados.

Os testes usam dados fictícios e respostas simuladas dos provedores. A operação com um número real, a entrega física e a disponibilidade de crédito ou cobrança precisam de homologação.
