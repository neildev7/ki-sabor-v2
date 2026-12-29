// Continuação de mesa-operacional.mjs no ambiente local descartável.
import assert from 'node:assert/strict';
const base = process.env.TEST_BASE_URL || '';
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(base)) throw Error('Informe TEST_BASE_URL local.');
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
  headless: true
});
const pin = process.env.TEST_STAFF_PIN;
const prefix = process.env.TEST_STAFF_PREFIX;
if (!pin || !prefix) throw Error('Informe as contas sintéticas de demonstração.');
async function login(role, path) {
  const page = await browser.newPage();
  page.setDefaultTimeout(20000);
  await page.goto(base + '/login');
  await page.getByLabel('Código de funcionário').fill(prefix + role);
  await page.getByLabel('PIN', { exact: true }).fill(pin);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await page.waitForURL('**/' + path);
  return page;
}
try {
  for (const [role, path, heading] of [
    ['kitchen', 'cozinha', 'Fila da cozinha'],
    ['pizzaiolo', 'pizzaiolos', 'Fila dos pizzaiolos']
  ]) {
    const page = await login(role, path);
    await page.getByText(heading, { exact: true }).waitFor();
    await page.locator('article.kds-card').filter({ hasText: 'Mesa 35' }).first().waitFor();
    let completed = 0;
    let idle = 0;
    for (let i = 0; i < 50; i++) {
      const cards = page.locator('article.kds-card').filter({ hasText: 'Mesa 35' });
      const action = cards.locator('button:enabled').filter({ hasText: /^(Começar|Concluir)$/i }).first();
      if (!await action.count()) {
        if (++idle >= 5) break;
        await page.waitForTimeout(600);
        continue;
      }
      idle = 0;
      const label = await action.innerText();
      await action.click();
      if (/Concluir/i.test(label)) completed++;
      await page.waitForTimeout(800);
    }
    assert.ok(completed > 0, role + ' deve concluir tarefas da mesa 35');
    console.log('OK', role, 'tarefas concluídas', completed);
    await page.close();
  }
  const dispatch = await login('expedition', 'expedicao');
  await dispatch.getByRole('heading', { name: 'Pizzas prontas' }).waitFor();
  let released = 0;
  for (let i = 0; i < 30; i++) {
    const button = dispatch.locator('article.dispatch-ticket').filter({ hasText: 'Mesa 35' })
      .getByRole('button', { name: 'Liberar para garçons' }).first();
    if (!await button.count()) break;
    await button.click();
    released++;
    await dispatch.waitForTimeout(400);
  }
  assert.ok(released > 0, 'expedição deve liberar pedidos da mesa 35');
  console.log('OK expedição liberou', released);
  await dispatch.close();
  const waiter = await login('waiter', 'garcom');
  await waiter.getByPlaceholder('Número da mesa').fill('35');
  await waiter.getByRole('button', { name: /^35/ }).click();
  await waiter.getByText('Pedidos desta mesa').waitFor();
  let delivered = 0;
  for (let i = 0; i < 30; i++) {
    const button = waiter.getByRole('button', { name: 'Entregar pedido inteiro' }).first();
    if (!await button.count()) break;
    await button.click();
    delivered++;
    await waiter.waitForTimeout(400);
  }
  assert.ok(delivered > 0, 'garçom deve confirmar a entrega');
  console.log('OK garçom confirmou', delivered);
} finally {
  await browser.close();
}
