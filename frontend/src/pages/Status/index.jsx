import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../../services/api';
import {Brand as Marca,Icon as Icone,OvenLoading as CarregamentoForno} from '../../components/House';
const etapas=['CONFIRMED','PRODUCTION','EXPEDITION','RELEASED','DELIVERED'];

const STATUS = {
  CONFIRMED: { label: 'Pedido confirmado', className: 'status-confirmado', detail: 'Seu pedido entrou na fila de produção.' },
  PRODUCTION: { label: 'Em preparo', className: 'status-preparo', detail: 'A equipe está preparando seu pedido.' },
  EXPEDITION: { label: 'Em conferência', className: 'status-pronto', detail: 'O pedido está sendo conferido antes da saída.' },
  RELEASED: { label: 'Liberado', className: 'status-pronto', detail: 'Seu pedido já saiu da produção.' },
  DELIVERED: { label: 'Entregue', className: 'status-entregue', detail: 'Pedido entregue. Obrigado pela preferência.' },
  FINALIZED: { label: 'Finalizado', className: 'status-entregue', detail: 'Pedido finalizado.' },
  CANCELLED: { label: 'Cancelado', className: 'status-cancelado', detail: 'Este pedido foi cancelado.' },
};

function Situacao() {
  const { id_pedido } = useParams();
  const navegar = useNavigate();
  const tokenRastreio = sessionStorage.getItem('ks_last_order')===String(id_pedido)?sessionStorage.getItem('ks_tracking'):null;
  const canal=sessionStorage.getItem('ks_last_channel');
  const lastTable=sessionStorage.getItem('ks_last_table');
  const [pedido, setPedido] = useState(null);
  const [erro, setErro] = useState('');
  const [nota, setNota] = useState(0);
  const [comentario, setComentario] = useState('');
  const [feedbackEnviado, setFeedbackEnviado] = useState(false);

  const carregar = useCallback(async () => {
    if (!tokenRastreio) return;
    try {
      const { data: dados } = await api.post('/public/track', { trackingToken: tokenRastreio });
      setPedido(dados);
      setErro('');
    } catch (e) { setErro(e.message); }
  }, [tokenRastreio]);

  useEffect(() => {
    if (!tokenRastreio) return;
    carregar();
    const temporizador = setInterval(carregar, 7000);
    return () => clearInterval(temporizador);
  }, [carregar, tokenRastreio]);

  async function enviarFeedback() {
    if (!nota) return;
    try {
      await api.post('/public/ratings', { trackingToken: tokenRastreio, score: nota, comment: comentario });
      setFeedbackEnviado(true);
    } catch (e) { setErro(e.message); }
  }

  if (!tokenRastreio) return <div className="guest-slip"><h2>Acompanhamento indisponível</h2><p>Abra o acompanhamento pelo mesmo navegador em que o pedido foi feito.</p><button className="house-action" onClick={() => navegar('/')}>Voltar</button></div>;
  if (!pedido && !erro) return <CarregamentoForno>Sincronizando pedido…</CarregamentoForno>;

  const baseInfo = STATUS[pedido?.status] || { label: pedido?.status || 'Aguardando', className: 'status-confirmado', detail: 'Atualizando situação do pedido.' };
  const info=pedido?.deliveryStatus==='IN_ROUTE'?{label:'A caminho',detail:'O motoboy saiu com seu pedido.'}
    :pedido?.status==='RELEASED'&&canal==='PICKUP'?{label:'Pronto para retirar',detail:'Apresente o número do pedido no caixa da frente.'}
    :pedido?.status==='RELEASED'&&canal==='DELIVERY'?{label:'Pronto para sair',detail:'Aguardando a saída do motoboy.'}:baseInfo;
  const deliveryInRoute = pedido?.channel === 'DELIVERY' && pedido?.deliveryStatus === 'IN_ROUTE' && pedido?.courierLocation;

  return (
    <div className="guest-slip">
      <header><Marca/><strong>Pedido #{id_pedido}</strong></header>
      <span className="house-label">{canal==='DELIVERY'?'Delivery':canal==='PICKUP'?'Retirada no balcão':lastTable?'Mesa '+lastTable:'Seu pedido'}</span>
      <main className="conteudo-status">
        {erro && <div className="house-error" role="alert">{erro}</div>}
        {pedido && (
          <div className="card-status">
            <h1 key={pedido.status} aria-live="polite">{info.label}</h1>
            <p className="texto-status">{info.detail}</p>
            {pedido.status!=='CANCELLED'&&<ol className="guest-path" aria-label="Etapas do pedido">
              {etapas.map((etapa,index)=>{
                const done=pedido.status==='FINALIZED'||index<=etapas.indexOf(pedido.status);
                return (
                  <li key={etapa} className={done?'done':''} aria-current={etapa===pedido.status?'step':undefined}>
                   {done?<Icone name="check"/>:<Icone name="clock"/>}{STATUS[etapa].label}
                  </li>
                );
              })}
            </ol>}

            {deliveryInRoute && (
              <button className="house-action" onClick={() => navegar('/rastreio-motoboy')}>Ver motoboy no mapa</button>
            )}

            {['DELIVERED', 'FINALIZED'].includes(pedido.status) && !feedbackEnviado && (
              <div className="container-feedback">
                <h3>Como foi seu pedido?</h3>
                <div className="escala-notas">
                  {[1, 2, 3, 4, 5].map((n) => <button key={n} aria-label={'Nota '+n+' de 5'} aria-pressed={nota===n} className={`btn-nota ${nota === n ? 'ativo' : ''}`} onClick={() => setNota(n)}>{n}</button>)}
                </div>
                <textarea className="textarea-feedback" rows="3" maxLength="500" aria-label="Comentário opcional" placeholder="Comentário opcional" value={comentario} onChange={(e) => setComentario(e.target.value)} />
                <button className="house-action" disabled={!nota} onClick={enviarFeedback}>Enviar avaliação</button>
              </div>
            )}
            {feedbackEnviado && <div className="feedback-ok" role="status"><Icone name="check"/>Obrigado pela avaliação.</div>}
            <button className="house-action" onClick={() => navegar(sessionStorage.getItem('ks_channel')===canal?'/cardapio?modo=celular':'/')}>Voltar ao cardápio</button>
            {canal==='TABLE'&&sessionStorage.getItem('ks_table_session')&&lastTable===sessionStorage.getItem('ks_table_number')&& <button className="house-link" onClick={() => navegar('/conta')}>Ver conta da mesa</button>}
          </div>
        )}
      </main>
    </div>
  );
}

export { Situacao as default };
