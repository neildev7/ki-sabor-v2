const DB_NAME = 'ki-sabor-offline-v1';
const STORE_NAME = 'drafts';
const WAITER_DRAFT_ID = 'waiter-current-draft';

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('Este navegador não oferece armazenamento local para rascunhos.'));
      return;
    }
    const request = window.indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Não foi possível abrir o armazenamento local.'));
  });
}

async function withStore(mode, operation) {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, mode);
    const store = transaction.objectStore(STORE_NAME);
    let result;
    try { result = operation(store); } catch (error) { database.close(); reject(error); return; }
    transaction.oncomplete = () => { database.close(); resolve(result?.result); };
    transaction.onerror = () => { database.close(); reject(transaction.error || result?.error || new Error('Não foi possível salvar o rascunho.')); };
    transaction.onabort = () => { database.close(); reject(transaction.error || new Error('Operação de rascunho cancelada.')); };
  });
}

export async function loadWaiterDraft(userId) {
  try {
    const key=WAITER_DRAFT_ID+':'+userId;
    const result=await withStore('readwrite',store=>{
      store.delete(WAITER_DRAFT_ID);
      const request=store.get(key);
      request.onsuccess=()=>{if(request.result&&!(Date.parse(request.result.savedAt)>Date.now()-12*3600000))store.delete(key)};
      return request;
    });
    return result && Date.parse(result.savedAt)>Date.now()-12*3600000 && Array.isArray(result.items) ? result : { tableNumber: null, items: [], intentKey: null };
  } catch { return { tableNumber: null, items: [], intentKey: null }; }
}

export async function saveWaiterDraft(draft,userId) {
  const key=WAITER_DRAFT_ID+':'+userId;
  if(!draft.items?.length&&!draft.tableNumber)return withStore('readwrite',store=>store.delete(key));
  return withStore('readwrite', (store) => store.put({
    tableNumber: Number.isInteger(Number(draft.tableNumber)) ? Number(draft.tableNumber) : null,
    items: Array.isArray(draft.items) ? draft.items : [],
    intentKey: draft.intentKey || null,
    savedAt: new Date().toISOString(),
  }, key));
}

// Entre abas, salve apenas a seleção de produtos. Nunca salve autorizações, contatos ou endereço.
const dineKey='dine-selection-v2';
export function saveDraft(items){
 const products=items.map(({id,flavorIds,flavorNames,sizeCode,sizeName,sliceCounts,crustId,crustName,quantity,unitEstimateCents,isPizza,isDrink,serviceTiming,notes})=>({
   id,flavorIds,flavorNames,sizeCode,sizeName,sliceCounts,crustId,crustName,quantity,unitEstimateCents,isPizza,isDrink,serviceTiming,notes
 }));
 return withStore('readwrite',store=>store.put({items:products,expires:Date.now()+1800000},dineKey));
}
export async function clearDraft(){
 try{await withStore('readwrite',store=>store.delete(dineKey))}catch{}
}
export async function readDraft(){
 try{
   const saved=await withStore('readwrite',store=>{
     const req=store.get(dineKey);
     req.onsuccess=()=>{if(req.result&&!(req.result.expires>Date.now()))store.delete(dineKey)};
     return req;
   });
   if(saved?.expires>Date.now()&&Array.isArray(saved.items))return saved.items;
 }catch{}
 return [];
}
