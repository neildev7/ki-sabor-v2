import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../../services/api';
import {Brand,Icon,OvenLoading} from '../../components/House';
const stages=['CONFIRMED','PRODUCTION','EXPEDITION','RELEASED','DELIVERED'];

const STATUS = {
  CONFIRMED: { label: 'Pedido confirmado', className: 'status-confirmado', detail: 'Seu pedido entrou na fila de produção.' },
  PRODUCTION: { label: 'Em preparo', className: 'status-preparo', detail: 'A equipe está preparando seu pedido.' },
  EXPEDITION: { label: 'Em conferência', className: 'status-pronto', detail: 'O pedido está sendo conferido antes da saída.' },
  RELEASED: { label: 'Liberado', className: 'status-pronto', detail: 'Seu pedido já saiu da produção.' },
  DELIVERED: { label: 'Entregue', className: 'status-entregue', detail: 'Pedido entregue. Obrigado pela preferência.' },
  FINALIZED: { label: 'Finalizado', className: 'status-entregue', detail: 'Pedido finalizado.' },
  CANCELLED: { label: 'Cancelado', className: 'status-cancelado', detail: 'Este pedido foi cancelado.' },
};

export default function Status() {
  const { id_pedido } = useParams();
  const navigate = useNavigate();
  const trackingToken = sessionStorage.getItem('ks_last_order')===String(id_pedido)?sessionStorage.getItem('ks_tracking'):null;
  const channel=sessionStorage.getItem('ks_last_channel');
  const lastTable=sessionStorage.getItem('ks_last_table');
  const [pedido, setPedido] = useState(null);
  const [erro, setErro] = useState('');
  const [nota, setNota] = useState(0);
  const [comentario, setComentario] = useState('');
  const [feedbackEnviado, setFeedbackEnviado] = useState(false);

  const carregar = useCallback(async () => {
    if (!trackingToken) return;
    try {
      const { data } = await api.post('/public/track', { trackingToken });
      setPedido(data);
      setErro('');
    } catch (e) { setErro(e.message); }
  }, [trackingToken]);

  useEffect(() => {
    if (!trackingToken) return;
    carregar();
    const timer = setInterval(carregar, 7000);
    return () => clearInterval(timer);
  }, [carregar, trackingToken]);

  async function enviarFeedback() {
    if (!nota) return;
    try {
      await api.post('/public/ratings', { trackingToken, score: nota, comment: comentario });
      setFeedbackEnviado(true);
    } catch (e) { setErro(e.message); }
  }

  if (!trackingToken) return <div className="guest-slip"><h2>Acompanhamento indisponível</h2><p>Abra o acompanhamento pelo mesmo navegador em que o pedido foi feito.</p><button className="house-action" onClick={() => navigate('/')}>Voltar</button></div>;
  if (!pedido && !erro) return <OvenLoading>Sincronizando pedido…</OvenLoading>;

  const baseInfo = STATUS[pedido?.status] || { label: pedido?.status || 'Aguardando', className: 'status-confirmado', detail: 'Atualizando situação do pedido.' };
  const info=pedido?.deliveryStatus==='IN_ROUTE'?{label:'A caminho',detail:'O motoboy saiu com seu pedido.'}
    :pedido?.status==='RELEASED'&&channel==='PICKUP'?{label:'Pronto para retirar',detail:'Apresente o número do pedido no caixa da frente.'}
    :pedido?.status==='RELEASED'&&channel==='DELIVERY'?{label:'Pronto para sair',detail:'Aguardando a saída do motoboy.'}:baseInfo;
  const deliveryInRoute = pedido?.channel === 'DELIVERY' && pedido?.deliveryStatus === 'IN_ROUTE' && pedido?.courierLocation;

  return (
    <div className="guest-slip">
      <header><Brand/><strong>Pedido #{id_pedido}</strong></header>
      <span className="house-label">{channel==='DELIVERY'?'Delivery':channel==='PICKUP'?'Retirada no balcão':lastTable?'Mesa '+lastTable:'Seu pedido'}</span>
      <main className="conteudo-status">
        {erro && <div className="house-error" role="alert">{erro}</div>}
        {pedido && (
          <div className="card-status">
            <h1 key={pedido.status} aria-live="polite">{info.label}</h1>
            <p className="texto-status">{info.detail}</p>
            {pedido.status!=='CANCELLED'&&<ol className="guest-path" aria-label="Etapas do pedido">
              {stages.map((step,index)=>{
                const done=pedido.status==='FINALIZED'||index<=stages.indexOf(pedido.status);
                return <li key={step} className={done?'done':''} aria-current={step===pedido.status?'step':undefined}>
                 {done?<Icon name="check"/>:<Icon name="clock"/>}{STATUS[step].label}
                </li>
              })}
            </ol>}

            {deliveryInRoute && (
              <button className="house-action" onClick={() => navigate('/rastreio-motoboy')}>Ver motoboy no mapa</button>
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
            {feedbackEnviado && <div className="feedback-ok" role="status"><Icon name="check"/>Obrigado pela avaliação.</div>}
            <button className="house-action" onClick={() => navigate(sessionStorage.getItem('ks_channel')===channel?'/cardapio?modo=celular':'/')}>Voltar ao cardápio</button>
            {channel==='TABLE'&&sessionStorage.getItem('ks_table_session')&&lastTable===sessionStorage.getItem('ks_table_number')&& <button className="house-link" onClick={() => navigate('/conta')}>Ver conta da mesa</button>}
          </div>
        )}
      </main>
    </div>
  );
}
