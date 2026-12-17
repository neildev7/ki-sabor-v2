import {currentDesk as postoAtual} from '../lib/desk.js';
let csrfToken = null;
let operador = null;
let checkingSession = null;

function identity(usuario) {
  return usuario?.id && usuario.role ? String(usuario.id) + '/' + usuario.role : null;
}

// O token da equipe fica em memória. As abas só compartilham o aviso de troca de sessão.
const browser=typeof window!=='undefined';
const canal=browser&&typeof BroadcastChannel==='function'?new BroadcastChannel('ks-staff-session'):null;
let lastInput=0;
function resetStaff(){
  csrfToken=null;
  operador=null;
  if(!browser)return;
  for(const chave of ['ks_register','ks_waiter_floor','ks_device_id'])sessionStorage.removeItem(chave);
  if(!['/','/login','/conta','/solucoes','/cardapio','/resumo-pedido','/atendimento-mesa','/rastreio-motoboy'].includes(location.pathname)&&!location.pathname.startsWith('/status/')){
    location.replace('/login');
  }
}
if(browser){
  for(const evento of ['pointerdown','keydown','wheel','touchstart']){
    window.addEventListener(evento,e=>{if(e.isTrusted)lastInput=Date.now()},{passive:true});
  }
  canal?.addEventListener('message',()=>{if(operador)resetStaff()});
  window.addEventListener('pageshow',e=>{if(e.persisted&&operador)location.reload()});
}

function endGuestVisit(){
  for(const chave of ['ks_table_number','ks_table_session','ks_cart','ks_order_idem','ks_channel','ks_dine_in_review'])sessionStorage.removeItem(chave);
  sessionStorage.setItem('ks_visit_ended','1');
  location.replace('/');
}

// Uma revalidação não pode repetir a operação em nome de outro usuário.
async function confirmSession(esperado) {
  checkingSession ??= solicitar('GET', '/auth/session', undefined, {}, true)
    .finally(() => { checkingSession = null; });
  const {data: dados} = await checkingSession;
  if (esperado !== operador || esperado !== identity(dados.user) || !dados.csrfToken) return false;
  csrfToken = dados.csrfToken;
  return true;
}

function normalizePath(caminho) {
  return caminho.startsWith('/api/') ? caminho : `/api${caminho.startsWith('/') ? caminho : `/${caminho}`}`;
}

async function solicitar(metodo, caminho, corpo, opcoes = {}, retry = false) {
  const rota=normalizePath(caminho);
  if(!rota.startsWith('/api/')||rota.includes('\\')||rota.split(/[?#]/)[0].split('/').includes('..'))throw new Error('Rota inválida.');
  const staff=rota.startsWith('/api/staff/');
  const esperado = operador;
  const cabecalhos = { Accept: 'application/json', ...(opcoes.headers || {}) };
  if(staff&&esperado){
    cabecalhos['X-KS-Operator']=esperado;
    if(browser&&esperado.endsWith('/CASHIER')&&rota.startsWith('/api/staff/pdv/'))cabecalhos['X-KS-Register']??=postoAtual();
    if(browser&&Date.now()-lastInput<45000)cabecalhos['X-KS-Active']='1';
  }
  let dadosPedido;

  if (corpo !== undefined && corpo !== null) {
    if (corpo instanceof FormData || corpo instanceof Blob || corpo instanceof ArrayBuffer) {
      dadosPedido = corpo;
    } else {
      cabecalhos['Content-Type'] = 'application/json';
      dadosPedido = JSON.stringify(corpo);
    }
  }

  if ((staff||rota==='/api/auth/logout') && csrfToken && !['GET', 'HEAD', 'OPTIONS'].includes(metodo)) {
    cabecalhos['X-CSRF-Token'] = csrfToken;
  }

  const resposta = await fetch(rota, {
    redirect:'error',
    method: metodo,
    headers: cabecalhos,
    body: dadosPedido,
    credentials: 'same-origin',
    cache: 'no-store',
  });

  const tipo = resposta.headers.get('content-type') || '';
  const dados = tipo.includes('application/json')
    ? await resposta.json().catch(() => ({}))
    : tipo.includes('xml') ? await resposta.blob() : await resposta.text().catch(() => '');

  if (resposta.ok && !retry && dados?.csrfToken) {
    csrfToken = dados.csrfToken;
    operador = identity(dados.user);
    if(rota==='/api/auth/login')canal?.postMessage('login');
  }

  if(resposta.ok&&rota==='/api/auth/logout'){
    canal?.postMessage('logout');
    resetStaff();
  }
  if (!resposta.ok) {
    if(staff&&resposta.status===401&&esperado&&esperado===operador)resetStaff();
    if(browser&&cabecalhos['X-Table-Session']&&cabecalhos['X-Table-Session']===sessionStorage.getItem('ks_table_session')&&dados?.error==='TABLE_NOT_FOUND')endGuestVisit();
    // Só a recusa explícita do middleware permite uma nova tentativa.
    // Preserva posto, turno e chave de idempotência. Nunca repete após falha de rede.
    if (!retry && esperado && esperado === operador && cabecalhos['X-CSRF-Token'] &&
        resposta.status === 403 && dados?.error === 'FORBIDDEN' && dados.message === 'Origem não permitida.' &&
        /^\/api\/staff\/(pdv|expedition|kds)\//.test(rota) &&
        (await confirmSession(esperado))) {
      return solicitar(metodo, caminho, corpo, opcoes, true);
    }
    const erro = new Error(dados?.message || 'Não foi possível concluir a operação.');
    erro.status = resposta.status;
    erro.code = dados?.error;
    erro.data = dados;
    throw erro;
  }

  return { data: dados, status: resposta.status };
}

const api = {
  get: (caminho, opcoes) => solicitar('GET', caminho, undefined, opcoes),
  post: (caminho, corpo, opcoes) => solicitar('POST', caminho, corpo, opcoes),
  put: (caminho, corpo, opcoes) => solicitar('PUT', caminho, corpo, opcoes),
  delete: (caminho, opcoes) => solicitar('DELETE', caminho, undefined, opcoes),
  request: solicitar,
  clearCsrf: () => { csrfToken = null; operador = null; },
};

export default api;
