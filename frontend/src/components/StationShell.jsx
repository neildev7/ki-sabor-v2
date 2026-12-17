import {Brand as Marca} from './House';
import {useEffect,useState} from 'react';
import api from '../services/api';
import {useNavigate} from 'react-router-dom';
import './StationShell.css';

function EstruturaDaEstacao({user: usuario,children: filhos}) {
 const navegar=useNavigate();const [horario,definirHorario]=useState(new Date());
 useEffect(()=>{const id=setInterval(()=>definirHorario(new Date()),1000);return()=>clearInterval(id)},[]);
 const estacao={
  KITCHEN:{className:'station-kitchen',label:'Cozinha · pré-preparo'},
  PIZZAIOLO:{className:'station-pizza',label:'Pizzaiolos · montagem e forno'},
  BAR:{className:'station-bar',label:'Bebidas e apoio'},
 }[usuario.role]||{className:'station-kitchen',label:'Estação de produção'};
 async function exit(){try{await api.post('/auth/logout',{})}catch(e){if(e.status!==401){window.alert('Não foi possível encerrar a sessão. Confira a conexão e tente sair novamente.');return;}}api.clearCsrf();navegar('/login',{replace:true})}
 return (
  <div className={`station-app ${estacao.className}`}>
   <header className="station-appbar"><Marca/><div className="station-role"><span>PRODUÇÃO</span><strong>{estacao.label}</strong></div><div className="station-app-actions"><div className="station-time"><strong>{horario.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</strong><span>{horario.toLocaleDateString('pt-BR')}</span></div><span className="station-user">{usuario.name}</span><button type="button" onClick={exit}>Encerrar sessão</button></div></header>
   <div className="station-main">{filhos}</div>
  </div>
 );
}

export { EstruturaDaEstacao as default };
