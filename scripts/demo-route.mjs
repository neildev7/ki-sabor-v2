// Dados fictícios para ensaiar o fluxo de entregas localmente.
import {encryptJson as cifrarJson} from '../backend/src/core/security.js';

const checking=process.argv.includes('--test-db');
const port=checking?3311:3308;
process.env.KS_DEV_PROJECT=checking?'kisabor_register_check':'kisabor_demo_local';
process.env.KS_DEV_MYSQL_PORT=String(port);
if(process.env.NODE_ENV==='production')throw new Error('Use somente o ambiente local de demonstração.');
const {ensureOpsEnv: prepararAmbienteLocal,command: executarComando,composeArgs: argumentosDoCompose}=await import('./dev-common.mjs');
const local=prepararAmbienteLocal();
const bound=executarComando('docker',argumentosDoCompose(['port','mysql','3306']),{env:{...process.env,...local},stdio:'pipe'});
if(bound.stdout.toString().trim()!=='127.0.0.1:'+port || local.DEMO_SEED_USERS==='0'){
  throw new Error('Inicie a demonstração local com npm run demo em outro terminal.');
}
Object.assign(process.env,local,{DB_HOST:'127.0.0.1',DB_PORT:String(port),DB_NAME:'ki_sabor',
  DB_USER:'ki_sabor_app',DB_PASSWORD:local.MYSQL_APP_PASSWORD,NODE_ENV:'development'});
const {pool: conexoes}=await import('../backend/src/db/pool.js');
const examples=['Praça da Matriz','Praça da Estação'];
const bloqueio=await conexoes.getConnection();
try{
  const [[linha]]=await bloqueio.query("SELECT GET_LOCK('ki_sabor_demo_route',2) acquired");
  if(!linha.acquired)throw new Error('Outra demonstração está sendo gerada.');
  const [[pizza]]=await bloqueio.query(`SELECT p.id,p.price_cents+s.extra_cents price,s.slices_count,s.code
    FROM products p JOIN global_sizes s ON s.active=1
    WHERE p.name='Calabresa' AND p.available=1 AND p.station='PIZZAIOLO' ORDER BY s.sort_order LIMIT 1`);
  if(!pizza)throw new Error('A pizza Calabresa precisa estar disponível no cardápio local.');
  await bloqueio.beginTransaction();
  for(const [index,rua] of examples.entries()){
    const nomeCliente='Demonstração de rota '+(index+1);
    const [[existente]]=await bloqueio.execute("SELECT id FROM orders WHERE customer_name=? AND channel='DELIVERY' AND status NOT IN ('FINALIZED','CANCELLED') LIMIT 1",[nomeCliente]);
    if(existente){console.log('Pedido #'+existente.id+' já faz parte do ensaio.');continue}
    const endereco={demo:true,street: rua,number:'s/n',neighborhood:'Centro',city:'Lorena',state:'SP',reference:'Apenas para demonstração. Não realizar entrega.'};
    // A amostra começa pronta para sair e não altera a agenda ou as regras de venda.
    const [pedido]=await bloqueio.execute(`INSERT INTO orders(channel,status,total_cents,customer_name,address_cipher,created_at,released_at)
      VALUES('DELIVERY','RELEASED',?,?,?,NOW(),NOW())`,[pizza.price,nomeCliente,cifrarJson(endereco,local.DATA_ENCRYPTION_KEY)]);
    const [item]=await bloqueio.execute(`INSERT INTO order_items(order_id,quantity,size_code,unit_cents,total_cents,notes,service_status,service_ready_at)
      VALUES(?,1,?,?,?,'Demonstração. Não preparar nem entregar.','READY',NOW())`,[pedido.insertId,pizza.code,pizza.price,pizza.price]);
    await bloqueio.execute('INSERT INTO order_item_flavors(order_item_id,product_id,position,slice_count) VALUES(?,?,1,?)',[item.insertId,pizza.id,pizza.slices_count]);
    await bloqueio.execute("INSERT INTO deliveries(order_id,status) VALUES(?,'WAITING')",[pedido.insertId]);
  }
  await bloqueio.commit();
  console.log('Exemplos disponíveis em Caixa da frente > Motoboys. Não realizar entregas reais.');
}catch(erro){
  await bloqueio.rollback();throw erro;
}finally{
  await bloqueio.query("SELECT RELEASE_LOCK('ki_sabor_demo_route')");
  bloqueio.release();
  await conexoes.end();
}
