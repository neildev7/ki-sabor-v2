import {reconcileOrderStock} from '../src/services/stockReconciliation.js';
import {pool} from '../src/db/pool.js';

// Prévia por padrão. A aplicação exige a prévia revisada e identificação do operador.
const args=process.argv.slice(2);
function value(name){const i=args.indexOf(name);return i<0?undefined:args[i+1];}
try{
 const apply=args.includes('--apply');
 const result=await reconcileOrderStock({orderId:Number(value('--order')),apply,
  expectedDigest:value('--digest'),reason:value('--reason'),operatorId:Number(value('--operator'))});
 console.log(JSON.stringify(result,null,2));
}catch(e){console.error('Conciliação não realizada:',e.code||e.message);process.exitCode=1;}
finally{await pool.end();}
