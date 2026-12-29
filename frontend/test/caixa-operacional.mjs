// Requer pedidos preparados pelos testes de integração e pelo fluxo da mesa 35.
import assert from 'node:assert/strict';
const base = process.env.TEST_BASE_URL || '';
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(base)) throw Error('Informe TEST_BASE_URL local.');
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
  headless: true
});
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(20000);
  // A impressão física fica substituída durante este teste de interface.
  await page.route('**/print-conference', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ printed: false, message: 'Impressão simulada.' })
  }));
  await page.goto(base + '/login');
  await page.getByLabel('Código de funcionário').fill(process.env.TEST_CASHIER_CODE);
  await page.getByLabel('PIN', { exact: true }).fill(process.env.TEST_STAFF_PIN);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await page.getByLabel('Posto de caixa').selectOption('UPPER');
  await page.getByText('32', { exact: true }).click();
  const drawer = page.getByRole('dialog');
  await drawer.getByRole('button', { name: 'Cancelar', exact: true }).first().waitFor();
  const firstOrder = drawer.locator('.order-detailed').first();
  const orderLabel = (await firstOrder.innerText()).match(/Pedido #\d+/)?.[0];
  assert.ok(orderLabel);
  page.once('dialog', dialog => dialog.accept('Cancelamento de homologação'));
  const cancelled = page.waitForResponse(r => /\/order\/\d+\/cancel$/.test(r.url()));
  await drawer.getByRole('button', { name: 'Cancelar', exact: true }).first().click();
  assert.ok((await cancelled).ok());
  await drawer.locator('.order-detailed').filter({ hasText: orderLabel }).waitFor({ state: 'hidden' });
  await page.keyboard.press('Escape');
  console.log('OK cancelamento pela interface');
  await page.getByText('35', { exact: true }).click();
  await drawer.getByRole('button', { name: 'Conferir pagamento' }).click();
  const confirm = drawer.getByRole('button', { name: /Confirmar R\$/ });
  await confirm.click();
  await page.getByText(/Recebimento de .* registrado em/i).waitFor();
  assert.ok(await page.getByText(/Recebimento de .* registrado em/i).count());
  console.log('OK recebimento integral pela interface, impressão simulada');
} finally {
  await browser.close();
}
