export const channelNames={PICKUP:'Retirada no balcão',DINE_IN:'Comer na pizzaria',DELIVERY:'Delivery',TABLE:'Na mesa'};

function escolherCanal(valor) {
 if(!Object.hasOwn(channelNames,valor))throw new Error('Modalidade inválida.');
 sessionStorage.setItem('ks_channel',valor);
}

export { escolherCanal as chooseChannel };

function contextoDoPedido() {
 const canal=sessionStorage.getItem('ks_channel');
 const mesa=canal==='TABLE';
 const sessao=mesa?sessionStorage.getItem('ks_table_session'):null;
 const numeroMesa=mesa?sessionStorage.getItem('ks_table_number'):null;
 const valido=Object.hasOwn(channelNames,canal)&&(!mesa||Boolean(numeroMesa&&sessao?.startsWith('v2.')));
 return {channel: canal,table: mesa,tableNumber: numeroMesa,session: sessao,valid: valido,label:mesa?'Mesa '+numeroMesa:channelNames[canal],
   cartKey:mesa?'ks_cart':'ks_cart_'+canal,idemKey:mesa?'ks_order_idem':'ks_order_idem_'+canal};
}

export { contextoDoPedido as orderContext };

function iniciarAtendimentoNaMesa({session: sessao,tableNumber: numeroMesa}) {
 if(!sessao?.startsWith('v2.')||!numeroMesa)throw new Error('Não foi possível confirmar a mesa.');
 for(const chave of ['ks_cart','ks_order_idem','ks_dine_in_review','ks_table_people'])sessionStorage.removeItem(chave);
 sessionStorage.setItem('ks_table_number',String(numeroMesa));
 sessionStorage.setItem('ks_table_session',sessao);
 escolherCanal('TABLE');
}

export { iniciarAtendimentoNaMesa as beginTable };
export {saveDraft,readDraft,clearDraft} from './offlineDraft.js';
