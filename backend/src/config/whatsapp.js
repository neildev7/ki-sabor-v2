function configuracoesDoWhatsApp(ambiente) {
  const configuracoes={
    enabled:ambiente.WHATSAPP_ENABLED==='1',
    verifyToken:ambiente.WHATSAPP_VERIFY_TOKEN || '',
    appSecret:ambiente.WHATSAPP_APP_SECRET || '',
    accessToken:ambiente.WHATSAPP_ACCESS_TOKEN || '',
    phoneId:ambiente.WHATSAPP_PHONE_NUMBER_ID || '',
    graphVersion:ambiente.WHATSAPP_GRAPH_VERSION || '',
    humanPhone:ambiente.WHATSAPP_HUMAN_PHONE || '',
    aiKey:ambiente.OPENAI_API_KEY || '',
    model:ambiente.WHATSAPP_AI_MODEL || 'gpt-4.1-mini',
  };
  if (!configuracoes.enabled) return configuracoes;
  if (ambiente.KS_PUBLIC_DEMO==='1') throw new Error('WhatsApp indisponível na demonstração pública');
  if (configuracoes.verifyToken.length<24 || configuracoes.appSecret.length<24 || !configuracoes.accessToken || !configuracoes.aiKey ||
      !/^\d{5,30}$/.test(configuracoes.phoneId) || !/^v\d{1,2}\.\d+$/.test(configuracoes.graphVersion) ||
      (configuracoes.humanPhone && !/^55\d{10,11}$/.test(configuracoes.humanPhone))) {
    throw new Error('Configuração do WhatsApp incompleta ou inválida');
  }
  if (!ambiente.DATA_ENCRYPTION_KEY || !ambiente.SESSION_SECRET) throw new Error('WhatsApp exige proteção dos dados da fila');
  return configuracoes;
}

export { configuracoesDoWhatsApp as whatsappSettings };
