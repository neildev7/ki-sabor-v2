import {useEffect,useRef,useState} from 'react';
import {desks as postos} from '../../lib/desk';
import {parseMoneyToCents as converterReaisEmCentavos} from '../../lib/money';
import api from '../../services/api';

const rotulos={OPEN:'Abrir caixa',CLOSE:'Fechar caixa',SUPPLY:'Registrar suprimento',WITHDRAWAL:'Registrar sangria'};
const formatarReais=c=>(Number(c)/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});

function DialogoDeTurno({desk: posto,action: acao,onCancel,onDone}) {
  const dialog=useRef(null),chave=useRef(null);
  const [ocupado,definirOcupado]=useState(false),[erro,definirErro]=useState('');
  const {type: tipo,id}=acao;
  const movement=['SUPPLY','WITHDRAWAL'].includes(tipo);
  useEffect(()=>{dialog.current.showModal()},[]);
  async function enviarFormulario(evento){
    evento.preventDefault();
    if(ocupado)return;
    const valores=new FormData(evento.currentTarget);
    const centavos=converterReaisEmCentavos(valores.get('amount'));
    const motivo=String(valores.get('reason')||'').trim();
    if(!String(valores.get('amount')).trim()||!Number.isSafeInteger(centavos)||centavos<(movement?1:0))return definirErro('Confira o valor informado.');
    if(movement&&motivo.length<3)return definirErro('Descreva o motivo da movimentação.');
    const corpo=movement?{type: tipo,amountCents:centavos,reason: motivo}:tipo==='OPEN'?{openingCents:centavos}:{countedCents:centavos};
    const dadosPedido=JSON.stringify(corpo);
    if(chave.current?.payload!==dadosPedido)chave.current={payload: dadosPedido,token:crypto.randomUUID()};
    definirOcupado(true);definirErro('');
    try{
      const cabecalhos={'X-KS-Register':posto,'Idempotency-Key':chave.current.token};
      if(id)cabecalhos['X-KS-Shift']=String(id);
      const {data: dados}=await api.post(`/staff/pdv/cash/${movement?'movement':tipo.toLowerCase()}`,corpo,{headers: cabecalhos});
      onDone(postos[posto]+' · '+(tipo==='CLOSE'?'Fechado. Esperado '+formatarReais(dados.expectedCents)+' · Contado '+formatarReais(dados.countedCents)+' · Diferença '+formatarReais(dados.differenceCents):tipo==='OPEN'?'Turno aberto com '+formatarReais(centavos):'Movimento registrado de '+formatarReais(centavos)));
    }catch(e){definirErro(e.message);definirOcupado(false)}
  }
  return (
    <dialog className="pos-dialog" ref={dialog} aria-labelledby="shift-title" onCancel={e=>{e.preventDefault();if(!ocupado)onCancel()}}>
      <form onSubmit={enviarFormulario}>
        <div><small>{postos[posto]}{id?' · Turno #'+id:''}</small><h2 id="shift-title">{rotulos[tipo]}</h2></div>
        <label>{tipo==='OPEN'?'Fundo inicial':tipo==='CLOSE'?'Dinheiro contado':'Valor'} (R$)
          <input autoFocus name="amount" inputMode="decimal" required placeholder="0,00" autoComplete="off" maxLength={14}/>
        </label>
        {movement&&<label>Motivo<input name="reason" required minLength={3} maxLength={200}/></label>}
        {tipo==='CLOSE'&&<p>Conte todo o dinheiro da gaveta. O fechamento vale só para este posto.</p>}
        {erro&&<p className="house-error" role="alert">{erro}</p>}
        <footer><button type="button" onClick={onCancel} disabled={ocupado}>Cancelar</button><button disabled={ocupado} className="pos-primary">{ocupado?'Salvando…':rotulos[tipo]}</button></footer>
      </form>
    </dialog>
  );
}

export { DialogoDeTurno as default };
