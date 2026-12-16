import {useState,useEffect} from 'react';
import api from '../services/api';
import {Dialog} from './House';
import './TableAccess.css';

export default function TableAccess({number}){
 const [ticket,setTicket]=useState(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [seconds,setSeconds]=useState(0);
 useEffect(()=>{
   if(!ticket)return;
   const timer=setInterval(()=>setSeconds(Math.max(0,Math.ceil((ticket.end-Date.now())/1000))),1000);
   return ()=>clearInterval(timer);
 },[ticket]);
 async function issue(){
   if(busy)return;
   setBusy(true);setError('');
   try{
     const {data}=await api.post('/staff/pdv/tables/'+number+'/admission',{});
     setSeconds(data.expiresIn);
     setTicket({...data,end:Date.now()+data.expiresIn*1000});
   }catch(e){setTicket(null);setError(e.message)}
   finally{setBusy(false)}
 }
 const close=()=>{setTicket(null);setError('')};
 return <div className="ks-admission">
   <button type="button" className="ks-grant" disabled={busy} onClick={issue}>{busy?'Gerando…':'Liberar celular na mesa '+number}</button>
   {!ticket&&error&&<p role="alert">{error}</p>}
   {ticket&&<Dialog label="Liberação presencial" className="ks-grant-dialog" onClose={close}>
     <h2>Mesa {number}</h2>
     {busy?<p role="status">Gerando nova liberação…</p>:seconds>0?<><p>Mostre o QR a quem está na mesa. Cada celular precisa de uma liberação.</p>
      <img src={ticket.qr} width="216" height="216" alt={'QR de uso único da mesa '+number}/>
      <small>Se o cliente já leu o QR impresso, informe</small>
      <strong>{ticket.code}</strong>
      <span>Uso único · expira em {Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</span>
      {ticket.target&&<a href={ticket.target} target="_blank" rel="noopener noreferrer">Simular leitura neste computador</a>}
     </>:<p>O prazo desta liberação terminou.</p>}
     {error&&<p role="alert">{error}</p>}
     <button type="button" className="ks-grant" disabled={busy} onClick={issue}>Gerar nova liberação</button>
     <button type="button" className="ks-grant" onClick={close}>Fechar</button>
   </Dialog>}
 </div>;
}
