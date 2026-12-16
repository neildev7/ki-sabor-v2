import {useEffect,useState} from 'react';
import api from '../services/api';

// A lista de entregas não traz a estação. O nome serve só para a legenda exibida.
export function useDrinkLabels(products){
 const [catalog,setCatalog]=useState([]);
 useEffect(()=>{
  if(products) return;
  let active=true;
  api.get('/public/menu').then(({data})=>{if(active)setCatalog(data.products||[])}).catch(()=>{});
  return ()=>{active=false};
 },[products]);
 return new Set((products||catalog).filter(p=>p.station==='BAR').map(p=>p.name));
}
