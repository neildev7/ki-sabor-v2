import {useEffect,useRef,useState} from 'react';
import {desks} from '../../lib/desk';
import {parseMoneyToCents} from '../../lib/money';
import api from '../../services/api';

const labels={OPEN:'Abrir caixa',CLOSE:'Fechar caixa',SUPPLY:'Registrar suprimento',WITHDRAWAL:'Registrar sangria'};
const money=c=>(Number(c)/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
export default function ShiftDialog({desk,action,onCancel,onDone}){
  const dialog=useRef(null),key=useRef(null);
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const {type,id}=action;
  const movement=['SUPPLY','WITHDRAWAL'].includes(type);
  useEffect(()=>{dialog.current.showModal()},[]);
  async function submit(event){
    event.preventDefault();
    if(busy)return;
    const values=new FormData(event.currentTarget);
    const cents=parseMoneyToCents(values.get('amount'));
    const reason=String(values.get('reason')||'').trim();
    if(!String(values.get('amount')).trim()||!Number.isSafeInteger(cents)||cents<(movement?1:0))return setError('Confira o valor informado.');
    if(movement&&reason.length<3)return setError('Descreva o motivo da movimentação.');
    const body=movement?{type,amountCents:cents,reason}:type==='OPEN'?{openingCents:cents}:{countedCents:cents};
    const payload=JSON.stringify(body);
    if(key.current?.payload!==payload)key.current={payload,token:crypto.randomUUID()};
    setBusy(true);setError('');
    try{
      const headers={'X-KS-Register':desk,'Idempotency-Key':key.current.token};
      if(id)headers['X-KS-Shift']=String(id);
      const {data}=await api.post(`/staff/pdv/cash/${movement?'movement':type.toLowerCase()}`,body,{headers});
      onDone(desks[desk]+' · '+(type==='CLOSE'?'Fechado. Esperado '+money(data.expectedCents)+' · Contado '+money(data.countedCents)+' · Diferença '+money(data.differenceCents):type==='OPEN'?'Turno aberto com '+money(cents):'Movimento registrado de '+money(cents)));
    }catch(e){setError(e.message);setBusy(false)}
  }
  return <dialog className="pos-dialog" ref={dialog} aria-labelledby="shift-title" onCancel={e=>{e.preventDefault();if(!busy)onCancel()}}>
    <form onSubmit={submit}>
      <div><small>{desks[desk]}{id?' · Turno #'+id:''}</small><h2 id="shift-title">{labels[type]}</h2></div>
      <label>{type==='OPEN'?'Fundo inicial':type==='CLOSE'?'Dinheiro contado':'Valor'} (R$)
        <input autoFocus name="amount" inputMode="decimal" required placeholder="0,00" autoComplete="off" maxLength={14}/>
      </label>
      {movement&&<label>Motivo<input name="reason" required minLength={3} maxLength={200}/></label>}
      {type==='CLOSE'&&<p>Conte todo o dinheiro da gaveta. O fechamento vale só para este posto.</p>}
      {error&&<p className="house-error" role="alert">{error}</p>}
      <footer><button type="button" onClick={onCancel} disabled={busy}>Cancelar</button><button disabled={busy} className="pos-primary">{busy?'Salvando…':labels[type]}</button></footer>
    </form>
  </dialog>;
}
