import {useEffect,useState} from 'react';
import api from '../services/api';

// A lista de entregas não traz a estação. O nome serve apenas como legenda.
function usarRotulosDeBebidas(produtos) {
 const [catalogo,setCatalog]=useState([]);
 useEffect(()=>{
  if(produtos) return;
  let ativo=true;
  api.get('/public/menu').then(({data: dados})=>{if(ativo)setCatalog(dados.products||[])}).catch(()=>{});
  return ()=>{ativo=false};
 },[produtos]);
 return new Set((produtos||catalogo).filter(p=>p.station==='CASHIER').map(p=>p.name));
}

export { usarRotulosDeBebidas as useDrinkLabels };
