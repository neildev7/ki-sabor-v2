// Optional browser test. Run against an isolated, seeded development environment.
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const browser=await chromium.launch({
  ...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),
  headless:true
});
const base=process.env.TEST_BASE_URL||'http://127.0.0.1:5173';
let failures=0;
try{
  for(const [width,height] of [[360,800],[390,844],[768,1024],[1024,768],[1366,768],[1920,1080]]){
    const page=await browser.newPage({viewport:{width,height}});
    page.setDefaultTimeout(10000);
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    for(const path of ['/','/solucoes','/atendimento-mesa']){
      try{
        await page.goto(base+path,{waitUntil:'networkidle'});
        await page.locator('h1').first().waitFor();
        if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))throw Error('Rolagem horizontal');
        console.log('OK',width,path);
      }catch(e){failures++;console.error('Falhou',width,path,e.message)}
    }
    try{
      await page.goto(base+'/');
      await page.getByText('Retirar no balcão',{exact:true}).click();
      await page.getByText('Calabresa',{exact:true}).click();
      await page.getByRole('dialog').getByRole('button',{name:/Média/}).click();
      await page.getByRole('button',{name:/Adicionar ao pedido/}).click();
      await page.getByRole('button',{name:/Ver pedido/}).click();
      await page.getByRole('heading',{name:'Seu pedido'}).waitFor();
      console.log('OK',width,'personalização e carrinho');
    }catch(e){failures++;console.error('Falhou',width,'carrinho',e.message)}
    if(errors.length){failures++;console.error('Erros de página',width,errors)}
    await page.close();
  }
}finally{await browser.close()}
process.exitCode=failures?1:0;
