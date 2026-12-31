import {useMemo, useState} from 'react';
import {Brand as Marca,Dialog as CaixaDeDialogo,Icon as Icone} from '../../components/House';
import './TablePrint.css';

const qrUrl = numero => `/api/staff/admin/tables/${numero}/qr.svg?origin=${encodeURIComponent(window.location.origin)}`;

function TablePrint({number: numero,onClose: aoFechar}) {
 const [estado,definirEstado]=useState('loading');
 const url=qrUrl(numero);
 return (
  <CaixaDeDialogo className="table-print" label={'QR da mesa '+numero} onClose={aoFechar}>
   <div className="table-print-actions">
    <button className="house-link" onClick={aoFechar}><Icone name="back"/>Voltar</button>
    <a className="house-link" href={url} target="_blank" rel="noreferrer">Abrir SVG</a>
   </div>
   <div className="table-print-sheet">
    <div className="house-check"/><Marca/>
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

function PrintBatch({tables: mesas,onClose: aoFechar}) {
 const [inicio,setInicio]=useState('20');
 const [fim,setFim]=useState('44');
 const [falhas,setFalhas]=useState([]);
 const [carregados,setCarregados]=useState([]);
 const selecionadas=useMemo(()=>{
  const a=Number(inicio),b=Number(fim);
  if(!Number.isInteger(a)||!Number.isInteger(b)||a>b)return [];
  return mesas.filter(m=>Number(m.number)>=a&&Number(m.number)<=b).map(m=>Number(m.number));
 },[inicio,fim,mesas]);
 const invalido=!selecionadas.length||selecionadas.length>40||falhas.length>0||selecionadas.some(n=>!carregados.includes(n));
 const paginas=useMemo(()=>Array.from({length:Math.ceil(selecionadas.length/9)},(_,i)=>selecionadas.slice(i*9,i*9+9)),[selecionadas]);
 function alterarFaixa(setter,valor){setter(valor);setFalhas([]);setCarregados([]);}
 function imagemFalhou(numero){setFalhas(anterior=>anterior.includes(numero)?anterior:[...anterior,numero]);}
 return (
  <CaixaDeDialogo className="table-print table-print-batch" label="Imprimir adesivos de mesa" onClose={aoFechar}>
   <div className="table-print-actions no-print">
    <button className="house-link" onClick={aoFechar}><Icone name="back"/>Voltar</button>
    <span>{selecionadas.length} {selecionadas.length===1?'mesa selecionada':'mesas selecionadas'}</span>
   </div>
   <div className="batch-controls no-print">
    <label>Da mesa<input type="number" min="1" max="999" value={inicio} onChange={e=>alterarFaixa(setInicio,e.target.value)}/></label>
    <label>Até a mesa<input type="number" min="1" max="999" value={fim} onChange={e=>alterarFaixa(setFim,e.target.value)}/></label>
    <p>Os códigos são carregados da sessão da gerência. Confirme a faixa e imprima em papel A4.</p>
    {falhas.length>0&&<p className="house-error" role="alert">Falha ao carregar QR das mesas {falhas.join(', ')}. Confira se elas estão ativas e tente novamente.</p>}
    <button className="house-action" disabled={invalido} onClick={()=>window.print()}>Imprimir folha de adesivos</button>
   </div>
   <div className="table-print-pages" aria-label="Prévia da folha de adesivos">
    {paginas.map((numeros,pagina)=><div className="table-print-grid" key={pagina}>
     {numeros.map(numero=><article className="table-print-card" key={`${numero}-${inicio}-${fim}`}>
      <span className="table-print-card-number">{String(numero).padStart(2,'0')}</span>
      <img src={qrUrl(numero)} alt={'QR do cardápio da mesa '+numero} onLoad={()=>setCarregados(anterior=>anterior.includes(numero)?anterior:[...anterior,numero])} onError={()=>imagemFalhou(numero)}/>
     </article>)}
    </div>)}
   </div>
  </CaixaDeDialogo>
 );
}

function PlacasDeMesa({tables: mesas}) {
 const [numero,setNumber]=useState(null);
 const [lote,setLote]=useState(false);
 return (
  <>
   <div className="table-print-heading">
    <p className="gerencia-muted">Veja ou imprima o QR de uma mesa ou gere uma folha para várias mesas.</p>
    <button className="house-action" type="button" onClick={()=>setLote(true)}>Imprimir folha por faixa</button>
   </div>
   <div className="sign-grid">
    {mesas.map(t=><button key={t.number} onClick={()=>setNumber(t.number)} type="button">Mesa {String(t.number).padStart(2,'0')}</button>)}
   </div>
   {numero!=null&&<TablePrint number={numero} onClose={()=>setNumber(null)}/>}
   {lote&&<PrintBatch tables={mesas} onClose={()=>setLote(false)}/>}
  </>
 );
}

export { PlacasDeMesa as default };
