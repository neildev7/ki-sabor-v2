import {useEffect, useRef} from 'react';
import {Link} from 'react-router-dom';

const icons = {
 pin:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
 help:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM9 9a3 3 0 1 1 4.5 2.6Q12 12.4 12 14m0 3h.01',
 bag:'M5 8h14l2 13H3L5 8Zm4 2V6a3 3 0 0 1 6 0v4',
 eye:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
 hidden:'M3 3l18 18M9 5.5q7-2 13 6.5l-3 4M5 8l-3 4q6 9 14 6M10 10a3 3 0 0 0 4 4',
 slice:'M3 5q9-5 18 0l-9 17Zm2 3q7-4 14 0m-9 3h.01m4 2h.01',
 up:'M12 20V4m-7 7 7-7 7 7',
 arrow: 'M3 12h17m-7-7 7 7-7 7',
 back: 'M21 12H4m7-7-7 7 7 7',
 upper: 'M3 20h5v-5h5v-5h5V5h3M3 12l7-7M4 5h6v6',
 lower: 'M3 20h18M6 17V8l6-4 6 4v9M10 17v-5h4v5',
 book: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
 phone: 'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2Zm4 16h2',
 receipt: 'M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2zM9 9h6m-6 5h4',
 bell: 'M3 17h18l-2-3v-4a7 7 0 0 0-14 0v4l-2 3Zm7 3q2 3 4 0M12 2v1',
 team: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm-12 12q1-6 8-6t8 6',
 search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
 plus: 'M4 12h16M12 4v16',
 close:'M5 5l14 14M5 19 19 5',
 check:'M4 12l6 6L20 6',
 clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 6v6l4 2',
 table:'M2 8h20v3H2zM6 11l-2 9m14-9 2 9m-14-4h12'
};

function Icone({name: nome}) {
 return <svg className="house-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[nome]}/></svg>;
}

export { Icone as Icon };

function Marca() {
 return <span className="house-brand">
  <img src="/ki-sabor-chiquinho.jpg" width="1254" height="1254" alt="Ki-Sabor Chiquinho, desde 1994" decoding="async"/>
 </span>;
}

export { Marca as Brand };

function CarregamentoForno({children: filhos}) {
 return <div className="oven-loading" role="status"><Marca/><span>{filhos}</span></div>;
}

export { CarregamentoForno as OvenLoading };

function EntradaDaCasa({children: filhos,action: acao,footer,image: imagem,view: visualizacao}) {
 return (
  <main className={'casa-entry '+(visualizacao?'floor-'+visualizacao:'')}>
   <header className="casa-bar">
    <Link to="/solucoes" aria-label="Ki Sabor, cardápio"><Marca/></Link>
    {acao||<span>Lorena, SP</span>}
   </header>
   <div className="casa-room">
    {imagem&&<div className="casa-picture"><img src={'/demo/pizza-'+imagem+'.webp'} alt="" fetchPriority="high"/></div>}
    <section key={visualizacao}>{filhos}</section>
   </div>
   <footer className="casa-bar">{footer || <><Link className="house-link" to="/solucoes">Ver cardápio</Link><Link className="house-link" to="/login">Área da equipe</Link></>}</footer>
  </main>
 );
}

export { EntradaDaCasa as Front };

function Opcao({title: titulo, icon, children: filhos, ...rest}) {
 return (
  <button type="button" className="house-choice" {...rest}>
   <span className="choice-symbol"><Icone name={icon}/></span><span className="choice-title"><strong>{titulo}</strong><small>{filhos}</small></span><span className="choice-next"><Icone name="arrow"/></span>
  </button>
 );
}

export { Opcao as Choice };

function CaixaDeDialogo({children: filhos, onClose: aoFechar, label: rotulo, className}) {
 const ref=useRef(null);
 useEffect(()=>{
  const el=ref.current;
  el.showModal();
  return ()=>el.close();
 },[]);
 return (
  <dialog ref={ref} className={className} aria-label={rotulo} onCancel={aoFechar}
   onClick={e=>{if(e.target===e.currentTarget){
    const r=e.target.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)aoFechar();
   }}}>{filhos}</dialog>
 );
}

export { CaixaDeDialogo as Dialog };
