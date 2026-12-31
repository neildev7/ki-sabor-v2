import {useState,useEffect} from 'react';
import api from '../services/api';
import {Dialog as CaixaDeDialogo} from './House';
import './TableAccess.css';

function AcessoAMesa({number: numero}) {
 const [ticket,setTicket]=useState(null);
 const [ocupado,definirOcupado]=useState(false);
 const [erro,definirErro]=useState('');
 const [segundos,setSeconds]=useState(0);
 useEffect(()=>{
   if(!ticket)return;
   const temporizador=setInterval(()=>setSeconds(Math.max(0,Math.ceil((ticket.end-Date.now())/1000))),1000);
   return ()=>clearInterval(temporizador);
 },[ticket]);
 async function issue(){
   if(ocupado)return;
   definirOcupado(true);definirErro('');
   try{
     const {data: dados}=await api.post('/staff/pdv/tables/'+numero+'/admission',{origin: window.location.origin});
     setSeconds(dados.expiresIn);
     setTicket({...dados,end:Date.now()+dados.expiresIn*1000});
   }catch(e){setTicket(null);definirErro(e.message)}
   finally{definirOcupado(false)}
 }
 const fechar=()=>{setTicket(null);definirErro('')};
 return (
   <div className="ks-admission">
     <button type="button" className="ks-grant" disabled={ocupado} onClick={issue}>{ocupado?'Gerando…':'Liberar celular na mesa '+numero}</button>
     {!ticket&&erro&&<p role="alert">{erro}</p>}
     {ticket&&<CaixaDeDialogo label="Liberação presencial" className="ks-grant-dialog" onClose={fechar}>
       <h2>Mesa {numero}</h2>
       {ocupado?<p role="status">Gerando nova liberação…</p>:segundos>0?<><p>Mostre o QR a quem está na mesa. Cada celular precisa de uma liberação.</p>
        <img src={ticket.qr} width="216" height="216" alt={'QR de uso único da mesa '+numero}/>
        <small>Se o cliente já leu o QR impresso, informe</small>
        <strong>{ticket.code}</strong>
        <span>Uso único · expira em {Math.floor(segundos/60)}:{String(segundos%60).padStart(2,'0')}</span>
        {ticket.target&&<a href={ticket.target} target="_blank" rel="noopener noreferrer">Simular leitura neste computador</a>}
       </>:<p>O prazo desta liberação terminou.</p>}
       {erro&&<p role="alert">{erro}</p>}
       <button type="button" className="ks-grant" disabled={ocupado} onClick={issue}>Gerar nova liberação</button>
       <button type="button" className="ks-grant" onClick={fechar}>Fechar</button>
     </CaixaDeDialogo>}
   </div>
 );
}

export { AcessoAMesa as default };
