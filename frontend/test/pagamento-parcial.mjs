// Requer uma mesa de teste com pedido entregue e caixa aberto em banco descartável.
import assert from 'node:assert/strict';
const base=process.env.TEST_BASE_URL||'';
if(!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(base))throw Error('Informe uma URL local de teste.');
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
try{
 const page=await browser.newPage();
 page.setDefaultTimeout(20000);
 await page.route('**/print-conference',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({printed:false,message:'Impressão simulada.'})}));
 await page.goto(base+'/login');
 await page.getByLabel('Código de funcionário').fill(process.env.TEST_CASHIER_CODE);
 await page.getByLabel('PIN',{exact:true}).fill(process.env.TEST_STAFF_PIN);
 await page.getByRole('button',{name:'Entrar',exact:true}).click();
 await page.getByLabel('Posto de caixa').selectOption('UPPER');
 await page.getByText('44',{exact:true}).click();
 const drawer=page.getByRole('dialog');
 await drawer.getByLabel('Valor a receber (R$)').fill('10,00');
 await drawer.getByRole('button',{name:'Conferir pagamento'}).click();
 await drawer.getByRole('button',{name:/Confirmar R\$/}).click();
 await page.getByText(/Recebimento parcial de/).waitFor();
 await page.getByText('44',{exact:true}).click();
 const received=drawer.getByText('Já recebido',{exact:true}).locator('..');
 assert.match(await received.innerText(),/10,00/);
 await drawer.getByRole('button',{name:'Conferir pagamento'}).click();
 await drawer.getByRole('button',{name:/Confirmar R\$/}).click();
 await page.getByText(/Quitação de/).waitFor();
 console.log('OK pagamento parcial e quitação pela interface');
}finally{await browser.close()}
