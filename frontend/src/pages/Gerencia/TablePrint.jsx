import {useState} from 'react';
import {Brand as Marca,Dialog as CaixaDeDialogo,Icon as Icone} from '../../components/House';
import './TablePrint.css';

function TablePrint({number: numero,onClose: aoFechar}) {
 const [estado,definirEstado]=useState('loading');
 const url=`/api/staff/admin/tables/${numero}/qr.svg`;
 return (
  <CaixaDeDialogo className="table-print" label={'QR da mesa '+numero} onClose={aoFechar}>
   <div className="table-print-actions">
    <button className="house-link" onClick={aoFechar}><Icone name="back"/>Voltar</button>
    <a className="house-link" href={url} target="_blank" rel="noreferrer">Abrir SVG</a>
   </div>
   <div className="table-print-sheet">
    <div className="house-check"/>
    <Marca/>
    <h2>Mesa {String(numero).padStart(2,'0')}</h2>
    {estado==='loading'&&<p role="status">Preparando o código…</p>}
    {estado==='error'?<p role="alert" className="house-error">Não foi possível abrir o QR. Verifique a sessão e tente novamente.</p>:
     <img src={url} alt={'QR do cardápio da mesa '+numero} onLoad={()=>definirEstado('ready')} onError={()=>definirEstado('error')}/>}
    <p>Aponte a câmera do celular para ver o cardápio e escolher como pedir.</p>
    <div className="house-check"/>
   </div>
   <div className="table-print-tools">
    {['localhost','127.0.0.1'].includes(location.hostname)&&<p>Ambiente local. O QR desta demonstração aponta para o próprio computador. Para testar aqui, use o seletor de mesas.</p>}
    <button className="house-action" disabled={estado!=='ready'} onClick={()=>window.print()}>Imprimir placa da mesa</button>
   </div>
  </CaixaDeDialogo>
 );
}

function PlacasDeMesa({tables: mesas}) {
 const [numero,setNumber]=useState(null);
 return (
  <>
   <p className="gerencia-muted">Selecione uma mesa para ver a placa, imprimir ou abrir o QR em SVG.</p>
   <div className="sign-grid">
    {mesas.map(t=><button key={t.number} onClick={()=>setNumber(t.number)} type="button">Mesa {String(t.number).padStart(2,'0')}</button>)}
   </div>
   {numero!=null&&<TablePrint number={numero} onClose={()=>setNumber(null)}/>}
  </>
 );
}

export { PlacasDeMesa as default };
