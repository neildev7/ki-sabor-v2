const DB_NAME = 'ki-sabor-offline-v1';
const STORE_NAME = 'drafts';
const WAITER_DRAFT_ID = 'waiter-current-draft';

function openDatabase() {
  return new Promise((resolver, rejeitar) => {
    if (!('indexedDB' in window)) {
      rejeitar(new Error('Este navegador não oferece armazenamento local para rascunhos.'));
      return;
    }
    const solicitar = window.indexedDB.open(DB_NAME, 1);
    solicitar.onupgradeneeded = () => {
      if (!solicitar.result.objectStoreNames.contains(STORE_NAME)) solicitar.result.createObjectStore(STORE_NAME);
    };
    solicitar.onsuccess = () => resolver(solicitar.result);
    solicitar.onerror = () => rejeitar(solicitar.error || new Error('Não foi possível abrir o armazenamento local.'));
  });
}

async function withStore(mode, operacao) {
  const database = await openDatabase();
  return new Promise((resolver, rejeitar) => {
    const transaction = database.transaction(STORE_NAME, mode);
    const armazenamento = transaction.objectStore(STORE_NAME);
    let resultado;
    try { resultado = operacao(armazenamento); } catch (erro) { database.close(); rejeitar(erro); return; }
    transaction.oncomplete = () => { database.close(); resolver(resultado?.result); };
    transaction.onerror = () => { database.close(); rejeitar(transaction.error || resultado?.error || new Error('Não foi possível salvar o rascunho.')); };
    transaction.onabort = () => { database.close(); rejeitar(transaction.error || new Error('Operação de rascunho cancelada.')); };
  });
}

async function carregarRascunhoDoGarcom(usuarioId) {
  try {
    const chave=WAITER_DRAFT_ID+':'+usuarioId;
    const resultado=await withStore('readwrite',armazenamento=>{
      armazenamento.delete(WAITER_DRAFT_ID);
      const solicitar=armazenamento.get(chave);
      solicitar.onsuccess=()=>{if(solicitar.result&&!(Date.parse(solicitar.result.savedAt)>Date.now()-12*3600000))armazenamento.delete(chave)};
      return solicitar;
    });
    return resultado && Date.parse(resultado.savedAt)>Date.now()-12*3600000 && Array.isArray(resultado.items) ? resultado : { tableNumber: null, items: [], intentKey: null };
  } catch { return { tableNumber: null, items: [], intentKey: null }; }
}

export { carregarRascunhoDoGarcom as loadWaiterDraft };

async function salvarRascunhoDoGarcom(rascunho, usuarioId) {
  const chave=WAITER_DRAFT_ID+':'+usuarioId;
  if(!rascunho.items?.length&&!rascunho.tableNumber)return withStore('readwrite',armazenamento=>armazenamento.delete(chave));
  return withStore('readwrite', (armazenamento) => armazenamento.put({
    tableNumber: Number.isInteger(Number(rascunho.tableNumber)) ? Number(rascunho.tableNumber) : null,
    items: Array.isArray(rascunho.items) ? rascunho.items : [],
    intentKey: rascunho.intentKey || null,
    savedAt: new Date().toISOString(),
  }, chave));
}

export { salvarRascunhoDoGarcom as saveWaiterDraft };

// O rascunho guarda os itens e a identificação cifrada pelo servidor. A liberação da mesa é independente.
const dineKey='dine-selection-v2';

function salvarRascunho(itens,dineContactToken) {
 const produtos=itens.map(({id,flavorIds,flavorNames: nomesDosSabores,sizeCode: codigoTamanho,sizeName,sliceCounts: quantidadesDeFatias,crustId: bordaId,crustName,quantity: quantidade,unitEstimateCents,isPizza: ehPizza,isDrink,serviceTiming: momentoDeServir,notes: observacoes})=>({
   id,flavorIds,flavorNames: nomesDosSabores,sizeCode: codigoTamanho,sizeName,sliceCounts: quantidadesDeFatias,crustId: bordaId,crustName,quantity: quantidade,unitEstimateCents,isPizza: ehPizza,isDrink,serviceTiming: momentoDeServir,notes: observacoes
 }));
 return withStore('readwrite',armazenamento=>armazenamento.put({items:produtos,dineContactToken,expires:Date.now()+1800000},dineKey));
}

export { salvarRascunho as saveDraft };

async function limparRascunho() {
 try{await withStore('readwrite',armazenamento=>armazenamento.delete(dineKey))}catch{}
}

export { limparRascunho as clearDraft };

async function lerRascunho() {
 try{
   const saved=await withStore('readwrite',armazenamento=>{
     const requisicao=armazenamento.get(dineKey);
     requisicao.onsuccess=()=>{if(requisicao.result&&!(requisicao.result.expires>Date.now()))armazenamento.delete(dineKey)};
     return requisicao;
   });
   if(saved?.expires>Date.now()&&Array.isArray(saved.items)){
     return {items:saved.items,dineContactToken:typeof saved.dineContactToken==='string'?saved.dineContactToken:null};
   }
 }catch{}
 return {items:[],dineContactToken:null};
}

export { lerRascunho as readDraft };
