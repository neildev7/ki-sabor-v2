async function enviarTextoNoWhatsApp(configuracoes, destino, texto, solicitar=fetch) {
  const resposta = await solicitar(`https://graph.facebook.com/${configuracoes.graphVersion}/${configuracoes.phoneId}/messages`, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
    headers: {Authorization: 'Bearer '+configuracoes.accessToken, 'Content-Type': 'application/json'},
    body: JSON.stringify({
      messaging_product: 'whatsapp', to: destino, type: 'text',
      text: {preview_url: false, body: texto},
    }),
  });
  if (!resposta.ok) throw new Error('Falha no envio via WhatsApp');
  await resposta.body?.cancel();
}

export { enviarTextoNoWhatsApp as sendWhatsAppText };
