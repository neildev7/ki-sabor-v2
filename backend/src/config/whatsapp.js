export function whatsappSettings(env) {
  const settings={
    enabled:env.WHATSAPP_ENABLED==='1',
    verifyToken:env.WHATSAPP_VERIFY_TOKEN || '',
    appSecret:env.WHATSAPP_APP_SECRET || '',
    accessToken:env.WHATSAPP_ACCESS_TOKEN || '',
    phoneId:env.WHATSAPP_PHONE_NUMBER_ID || '',
    graphVersion:env.WHATSAPP_GRAPH_VERSION || '',
    humanPhone:env.WHATSAPP_HUMAN_PHONE || '',
    aiKey:env.OPENAI_API_KEY || '',
    model:env.WHATSAPP_AI_MODEL || 'gpt-4.1-mini',
  };
  if (!settings.enabled) return settings;
  if (env.KS_PUBLIC_DEMO==='1') throw new Error('WhatsApp indisponível na demonstração pública');
  if (settings.verifyToken.length<24 || settings.appSecret.length<24 || !settings.accessToken || !settings.aiKey ||
      !/^\d{5,30}$/.test(settings.phoneId) || !/^v\d{1,2}\.\d+$/.test(settings.graphVersion) ||
      (settings.humanPhone && !/^55\d{10,11}$/.test(settings.humanPhone))) {
    throw new Error('Configuração do WhatsApp incompleta ou inválida');
  }
  if (!env.DATA_ENCRYPTION_KEY || !env.SESSION_SECRET) throw new Error('WhatsApp exige proteção dos dados da fila');
  return settings;
}
