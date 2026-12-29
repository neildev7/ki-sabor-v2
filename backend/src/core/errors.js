class ErroDaAplicacao extends Error {
  constructor(codigo, status, mensagem, detalhes = undefined) {
    super(mensagem);
    this.name = 'AppError';
    this.code = codigo;
    this.status = status;
    this.details = detalhes;
  }
}

export { ErroDaAplicacao as AppError };

const MESSAGES = {
  PRESENCE_INVALID: 'Liberação inválida ou vencida. Peça uma nova ao garçom.',
  PRICE_CHANGED: 'O preço mudou. Confira os valores no cardápio antes de enviar.',
  INVALID_INPUT: 'Confira os dados informados.',
  INVALID_CUSTOMER_NAME: 'Informe seu nome.',
  INVALID_CUSTOMER_PHONE: 'Informe um telefone brasileiro válido com DDD.',
  INVALID_CUSTOMER_CPF: 'Informe um CPF válido.',
  DINE_CONTACT_EXPIRED: 'Confirme seus dados novamente para enviar o pedido à mesa.',
  UNAUTHORIZED: 'Sua sessão expirou. Entre novamente.',
  FORBIDDEN: 'Você não tem permissão para esta ação.',
  INVALID_PIN: 'PIN inválido.',
  WEAK_PIN: 'Escolha um PIN sem sequências nem blocos repetidos.',
  RATE_LIMITED: 'Muitas tentativas. Aguarde um pouco e tente novamente.',
  TABLE_NOT_FOUND: 'Acesso à mesa encerrado ou inválido. Leia o QR da mesa novamente.',
  TABLE_QR_PAUSED: 'Pedidos pelo QR estão temporariamente pausados. Chame a equipe.',
  MENU_CLOSED: 'A pizzaria está fechada para este canal no momento.',
  PRODUCT_UNAVAILABLE: 'Um item do pedido está indisponível.',
  HALF_HALF_INCOMPATIBLE: 'Essa combinação não é permitida no meio a meio.',
  SIZE_UNAVAILABLE: 'O tamanho escolhido não está disponível para os dois sabores.',
  INVALID_QUOTE: 'A cotação de entrega não é mais válida. Calcule novamente.',
  QUOTE_USED: 'Esta cotação de entrega já foi utilizada.',
  DELIVERY_OUT_OF_RANGE: 'O endereço está fora da área de entrega.',
  DELIVERY_CITY: 'Atendemos apenas Lorena e Canas, em São Paulo.',
  DELIVERY_STREET_REQUIRED: 'Informe o nome da rua para este CEP.',
  ACCOUNT_CHANGED: 'A conta ou o serviço mudou. Confira o total novamente.',
  ORDER_NOT_PAYABLE: 'Este pedido não está disponível para pagamento.',
  ORDER_CHANNEL_INVALID: 'Este pedido deve ser concluído pelo fluxo correto do canal.',
  EXPEDITION_REQUIRED: 'Confira e libere o pedido no caixa antes da entrega.',
  KDS_DEPENDENCY: 'Esta tarefa depende de outra etapa da produção.',
  REGISTER_REQUIRED: 'Selecione o posto de caixa.',
  WRONG_REGISTER: 'Use o caixa responsável pelas mesas ou pelo balcão deste pedido.',
  SHIFT_CHANGED: 'O turno mudou. Atualize o caixa e confira os valores antes de continuar.',
  CASH_SHIFT_REQUIRED: 'Abra o caixa antes de registrar pagamentos.',
  CASH_SHIFT_BLOCKED: 'Existem pendências operacionais que impedem o fechamento do caixa.',
  IDEMPOTENCY_CONFLICT: 'Esta operação já foi enviada com dados diferentes.',
  DUPLICATE: 'Este registro já existe.',
  INSUFFICIENT_POINTS: 'O saldo de pontos disponível é insuficiente.',
  INSUFFICIENT_STOCK: 'O saldo de um ingrediente é insuficiente. Confira o estoque antes de finalizar a venda.',
  STOCK_RECIPE_MISSING: 'Há itens sem ficha de estoque. Solicite a conferência da gerência antes de finalizar.',
  MIGRATION_NOT_READY: 'O banco de dados não está compatível com esta versão.',
  INVALID_JSON: 'O conteúdo enviado não é um JSON válido.',
  PAYLOAD_TOO_LARGE: 'O conteúdo enviado ultrapassa o limite permitido.',
  UNSUPPORTED_BODY: 'O formato do conteúdo enviado não é suportado.',
  INTERNAL: 'Não foi possível concluir a operação. Tente novamente ou chame o responsável.'
};

function falhar(codigo, status = 400, detalhes) {
  throw new ErroDaAplicacao(codigo, status, MESSAGES[codigo] ?? MESSAGES.INVALID_INPUT, detalhes);
}

export { falhar as fail };

function formatarErroPublico(falha) {
  if (falha instanceof ErroDaAplicacao) return { status: falha.status, body: { error: falha.code, message: falha.message, details: falha.details } };
  if(falha?.code==='ER_DUP_ENTRY')return{status:409,body:{error:'DUPLICATE',message:MESSAGES.DUPLICATE}};
  return { status: 500, body: { error: 'INTERNAL', message: MESSAGES.INTERNAL } };
}

export { formatarErroPublico as asPublicError };
