export async function sendWhatsAppText(settings, to, text, request=fetch) {
  const response = await request(`https://graph.facebook.com/${settings.graphVersion}/${settings.phoneId}/messages`, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
    headers: {Authorization: 'Bearer '+settings.accessToken, 'Content-Type': 'application/json'},
    body: JSON.stringify({
      messaging_product: 'whatsapp', to, type: 'text',
      text: {preview_url: false, body: text},
    }),
  });
  if (!response.ok) throw new Error('Falha no envio via WhatsApp');
  await response.body?.cancel();
}
