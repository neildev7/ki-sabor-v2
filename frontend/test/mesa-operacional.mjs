// Execute somente com a API de demonstração ligada a um banco descartável.
// A demonstração local precisa oferecer a leitura simulada do QR.
import assert from 'node:assert/strict';
const base = process.env.TEST_BASE_URL || '';
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(base)) throw Error('Informe TEST_BASE_URL local.');
if (!process.env.TEST_STAFF_CODE || !process.env.TEST_STAFF_PIN) throw Error('Informe a conta de demonstração.');
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
  headless: true
});
const log = label => console.log('OK', label);
const run = Date.now().toString().slice(-7);
try {
  const staff = await browser.newPage();
  staff.setDefaultTimeout(20000);
  await staff.goto(base + '/login');
  await staff.getByLabel('Código de funcionário').fill(process.env.TEST_STAFF_CODE);
  await staff.getByLabel('PIN', { exact: true }).fill(process.env.TEST_STAFF_PIN);
  await staff.getByRole('button', { name: 'Entrar', exact: true }).click();
  await staff.getByPlaceholder('Número da mesa').fill('35');
  await staff.getByRole('button', { name: /^35/ }).click();
  await staff.getByRole('button', { name: /Liberar celular na mesa/ }).click();
  const link = staff.getByText('Simular leitura neste computador');
  await link.waitFor();
  const firstLink = await link.getAttribute('href');
  const first = await browser.newPage();
  first.setDefaultTimeout(20000);
  await first.goto(firstLink);
  await first.getByText('Adicionar pessoas').click();
  log('liberação presencial e abertura do cardápio');

  await first.getByText('Calabresa', { exact: true }).click();
  const dialog = first.getByRole('dialog');
  await dialog.getByRole('button', { name: /Grande/ }).click();
  await dialog.getByRole('button', { name: /meio a meio/i }).click();
  await dialog.getByPlaceholder('Buscar sabor ou ingrediente').fill('Costela');
  await dialog.getByRole('button', { name: /^Costela/ }).click();
  await dialog.getByRole('button', { name: /Com borda/ }).click();
  const crust = dialog.getByLabel('Recheio da borda');
  await crust.selectOption(await crust.locator('option').nth(1).getAttribute('value'));
  await dialog.getByRole('button', { name: /Adicionar ao pedido|Adicionar item/ }).click();
  for (const name of ['Fritas', 'Refrigerante lata 350 ml']) {
    await first.getByText(name, { exact: true }).click();
    const item = first.getByRole('dialog');
    const size = item.getByRole('button', { name: /Grande/ });
    if (await size.count()) await size.first().click();
    await item.getByRole('button', { name: /Adicionar ao pedido|Adicionar item/ }).click();
  }
  await first.getByRole('button', { name: /Ver pedido/ }).click();
  const ana = 'Ana Homologação ' + run;
  await first.getByLabel('Nome da pessoa').fill(ana);
  await first.getByRole('button', { name: 'Adicionar', exact: true }).click();
  const firstMember = first.getByLabel('Quem está fazendo este pedido');
  await firstMember.selectOption(await firstMember.locator('option').filter({ hasText: ana }).getAttribute('value'));
  const confirm = first.getByRole('button', { name: /Confirmar · Mesa/ });
  await confirm.waitFor();
  await first.context().setOffline(true);
  await confirm.click();
  await first.getByRole('alert').waitFor();
  await first.context().setOffline(false);
  await confirm.click();
  await first.waitForURL('**/status/**');
  log('pedido misto com borda, falha de rede e reenvio');

  await staff.getByRole('button', { name: 'Fechar', exact: true }).click();
  await staff.getByRole('button', { name: /Liberar celular na mesa/ }).click();
  await link.waitFor();
  const second = await browser.newPage();
  second.setDefaultTimeout(20000);
  await second.goto(await link.getAttribute('href'));
  await second.getByText('Adicionar pessoas').click();
  await second.getByText('Calabresa', { exact: true }).click();
  await second.getByRole('dialog').getByRole('button', { name: /Média/ }).click();
  await second.getByRole('dialog').getByRole('button', { name: /Adicionar ao pedido|Adicionar item/ }).click();
  await second.getByRole('button', { name: /Ver pedido/ }).click();
  const bruno = 'Bruno Homologação ' + run;
  await second.getByLabel('Nome da pessoa').fill(bruno);
  await second.getByRole('button', { name: 'Adicionar', exact: true }).click();
  const secondMember = second.getByLabel('Quem está fazendo este pedido');
  await secondMember.selectOption(await secondMember.locator('option').filter({ hasText: bruno }).getAttribute('value'));
  await second.getByRole('button', { name: /Confirmar · Mesa/ }).click();
  await second.waitForURL('**/status/**');
  log('segundo navegador e pedido por participante');
} finally {
  await browser.close();
}
