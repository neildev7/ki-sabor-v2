import {Brand} from './House';
import {useEffect,useState} from 'react';
import api from '../services/api';
import {useNavigate} from 'react-router-dom';
import './StationShell.css';
export default function StationShell({user,children}) {
 const navigate=useNavigate();const [time,setTime]=useState(new Date());
 useEffect(()=>{const id=setInterval(()=>setTime(new Date()),1000);return()=>clearInterval(id)},[]);
 const station={
  KITCHEN:{className:'station-kitchen',label:'Cozinha · pré-preparo'},
  PIZZAIOLO:{className:'station-pizza',label:'Pizzaiolos · montagem e forno'},
  BAR:{className:'station-bar',label:'Bebidas e apoio'},
 }[user.role]||{className:'station-kitchen',label:'Estação de produção'};
 async function exit(){try{await api.post('/auth/logout',{})}catch(e){if(e.status!==401){window.alert('Não foi possível encerrar a sessão. Confira a conexão e tente sair novamente.');return;}}api.clearCsrf();navigate('/login',{replace:true})}
 return <div className={`station-app ${station.className}`}>
  <header className="station-appbar"><Brand/><div className="station-role"><span>PRODUÇÃO</span><strong>{station.label}</strong></div><div className="station-app-actions"><div className="station-time"><strong>{time.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</strong><span>{time.toLocaleDateString('pt-BR')}</span></div><span className="station-user">{user.name}</span><button type="button" onClick={exit}>Encerrar sessão</button></div></header>
  <div className="station-main">{children}</div>
 </div>;
}
