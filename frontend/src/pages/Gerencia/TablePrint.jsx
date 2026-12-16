import {useState} from 'react';
import {Brand,Dialog,Icon} from '../../components/House';
import './TablePrint.css';

function TablePrint({number,onClose}) {
 const [state,setState]=useState('loading');
 const url=`/api/staff/admin/tables/${number}/qr.svg`;
 return <Dialog className="table-print" label={'QR da mesa '+number} onClose={onClose}>
  <div className="table-print-actions">
   <button className="house-link" onClick={onClose}><Icon name="back"/>Voltar</button>
   <a className="house-link" href={url} target="_blank" rel="noreferrer">Abrir SVG</a>
  </div>
  <div className="table-print-sheet">
   <div className="house-check"/>
   <Brand/>
   <h2>Mesa {String(number).padStart(2,'0')}</h2>
   {state==='loading'&&<p role="status">Preparando o código…</p>}
   {state==='error'?<p role="alert" className="house-error">Não foi possível abrir o QR. Verifique a sessão e tente novamente.</p>:
    <img src={url} alt={'QR do cardápio da mesa '+number} onLoad={()=>setState('ready')} onError={()=>setState('error')}/>}
   <p>Aponte a câmera do celular para ver o cardápio e escolher como pedir.</p>
   <div className="house-check"/>
  </div>
  <div className="table-print-tools">
   {['localhost','127.0.0.1'].includes(location.hostname)&&<p>Ambiente local. O QR desta demonstração aponta para o próprio computador. Para testar aqui, use o seletor de mesas.</p>}
   <button className="house-action" disabled={state!=='ready'} onClick={()=>window.print()}>Imprimir placa da mesa</button>
  </div>
 </Dialog>;
}
export default function TableSigns({tables}){
 const [number,setNumber]=useState(null);
 return <>
  <p className="gerencia-muted">Selecione uma mesa para ver a placa, imprimir ou abrir o QR em SVG.</p>
  <div className="sign-grid">
   {tables.map(t=><button key={t.number} onClick={()=>setNumber(t.number)} type="button">Mesa {String(t.number).padStart(2,'0')}</button>)}
  </div>
  {number!=null&&<TablePrint number={number} onClose={()=>setNumber(null)}/>}
 </>;
}
