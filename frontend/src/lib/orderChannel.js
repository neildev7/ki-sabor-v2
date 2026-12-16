export const channelNames={PICKUP:'Retirada no balcão',DINE_IN:'Comer na pizzaria',DELIVERY:'Delivery',TABLE:'Na mesa'};
export function chooseChannel(value){
 if(!Object.hasOwn(channelNames,value))throw new Error('Modalidade inválida.');
 sessionStorage.setItem('ks_channel',value);
}
export function orderContext(){
 const channel=sessionStorage.getItem('ks_channel');
 const table=channel==='TABLE';
 const session=table?sessionStorage.getItem('ks_table_session'):null;
 const tableNumber=table?sessionStorage.getItem('ks_table_number'):null;
 const valid=Object.hasOwn(channelNames,channel)&&(!table||Boolean(tableNumber&&session?.startsWith('v2.')));
 return {channel,table,tableNumber,session,valid,label:table?'Mesa '+tableNumber:channelNames[channel],
   cartKey:table?'ks_cart':'ks_cart_'+channel,idemKey:table?'ks_order_idem':'ks_order_idem_'+channel};
}
export function beginTable({session,tableNumber}){
 if(!session?.startsWith('v2.')||!tableNumber)throw new Error('Não foi possível confirmar a mesa.');
 for(const key of ['ks_cart','ks_order_idem'])sessionStorage.removeItem(key);
 sessionStorage.setItem('ks_table_number',String(tableNumber));
 sessionStorage.setItem('ks_table_session',session);
 chooseChannel('TABLE');
}
export {saveDraft,readDraft,clearDraft} from './offlineDraft.js';
