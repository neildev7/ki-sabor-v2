import {currentDesk} from '../lib/desk.js';
let csrfToken = null;
let operator = null;
let checkingSession = null;

function identity(user) {
  return user?.id && user.role ? String(user.id) + '/' + user.role : null;
}

// O token da equipe fica em memória. As abas só compartilham o aviso de troca de sessão.
const browser=typeof window!=='undefined';
const channel=browser&&typeof BroadcastChannel==='function'?new BroadcastChannel('ks-staff-session'):null;
let lastInput=0;
function resetStaff(){
  csrfToken=null;
  operator=null;
  if(!browser)return;
  for(const key of ['ks_register','ks_waiter_floor','ks_device_id'])sessionStorage.removeItem(key);
  if(!['/','/login','/conta','/solucoes','/cardapio','/resumo-pedido','/atendimento-mesa','/rastreio-motoboy'].includes(location.pathname)&&!location.pathname.startsWith('/status/')){
    location.replace('/login');
  }
}
if(browser){
  for(const event of ['pointerdown','keydown','wheel','touchstart']){
    window.addEventListener(event,e=>{if(e.isTrusted)lastInput=Date.now()},{passive:true});
  }
  channel?.addEventListener('message',()=>{if(operator)resetStaff()});
  window.addEventListener('pageshow',e=>{if(e.persisted&&operator)location.reload()});
}

function endGuestVisit(){
  for(const key of ['ks_table_number','ks_table_session','ks_cart','ks_order_idem','ks_channel'])sessionStorage.removeItem(key);
  sessionStorage.setItem('ks_visit_ended','1');
  location.replace('/');
}

// Uma revalidação não pode repetir a operação em nome de outro usuário.
async function confirmSession(expected) {
  checkingSession ??= request('GET', '/auth/session', undefined, {}, true)
    .finally(() => { checkingSession = null; });
  const {data} = await checkingSession;
  if (expected !== operator || expected !== identity(data.user) || !data.csrfToken) return false;
  csrfToken = data.csrfToken;
  return true;
}

function normalizePath(path) {
  return path.startsWith('/api/') ? path : `/api${path.startsWith('/') ? path : `/${path}`}`;
}

async function request(method, path, body, options = {}, retry = false) {
  const route=normalizePath(path);
  if(!route.startsWith('/api/')||route.includes('\\')||route.split(/[?#]/)[0].split('/').includes('..'))throw new Error('Rota inválida.');
  const staff=route.startsWith('/api/staff/');
  const expected = operator;
  const headers = { Accept: 'application/json', ...(options.headers || {}) };
  if(staff&&expected){
    headers['X-KS-Operator']=expected;
    if(browser&&expected.endsWith('/CASHIER')&&route.startsWith('/api/staff/pdv/'))headers['X-KS-Register']??=currentDesk();
    if(browser&&Date.now()-lastInput<45000)headers['X-KS-Active']='1';
  }
  let payload;

  if (body !== undefined && body !== null) {
    if (body instanceof FormData || body instanceof Blob || body instanceof ArrayBuffer) {
      payload = body;
    } else {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
  }

  if ((staff||route==='/api/auth/logout') && csrfToken && !['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    headers['X-CSRF-Token'] = csrfToken;
  }

  const response = await fetch(route, {
    redirect:'error',
    method,
    headers,
    body: payload,
    credentials: 'same-origin',
    cache: 'no-store',
  });

  const type = response.headers.get('content-type') || '';
  const data = type.includes('application/json')
    ? await response.json().catch(() => ({}))
    : type.includes('xml') ? await response.blob() : await response.text().catch(() => '');

  if (response.ok && !retry && data?.csrfToken) {
    csrfToken = data.csrfToken;
    operator = identity(data.user);
    if(route==='/api/auth/login')channel?.postMessage('login');
  }

  if(response.ok&&route==='/api/auth/logout'){
    channel?.postMessage('logout');
    resetStaff();
  }
  if (!response.ok) {
    if(staff&&response.status===401&&expected&&expected===operator)resetStaff();
    if(browser&&headers['X-Table-Session']&&headers['X-Table-Session']===sessionStorage.getItem('ks_table_session')&&data?.error==='TABLE_NOT_FOUND')endGuestVisit();
    // Só a recusa explícita do middleware permite uma nova tentativa.
    // Preserva posto, turno e chave de idempotência. Nunca repete após falha de rede.
    if (!retry && expected && expected === operator && headers['X-CSRF-Token'] &&
        response.status === 403 && data?.error === 'FORBIDDEN' && data.message === 'Origem não permitida.' &&
        /^\/api\/staff\/(pdv|expedition|kds)\//.test(route) &&
        await confirmSession(expected)) {
      return request(method, path, body, options, true);
    }
    const error = new Error(data?.message || 'Não foi possível concluir a operação.');
    error.status = response.status;
    error.code = data?.error;
    error.data = data;
    throw error;
  }

  return { data, status: response.status };
}

const api = {
  get: (path, options) => request('GET', path, undefined, options),
  post: (path, body, options) => request('POST', path, body, options),
  put: (path, body, options) => request('PUT', path, body, options),
  delete: (path, options) => request('DELETE', path, undefined, options),
  request,
  clearCsrf: () => { csrfToken = null; operator = null; },
};

export default api;
