import {randomInt, randomUUID} from 'node:crypto';
import {AppError as ErroDaAplicacao} from '../core/errors.js';
import {MemoryLimiter as LimitadorEmMemoria} from '../core/rateLimiter.js';
import {sha256} from '../core/security.js';
import {computeOrderTotal as calcularTotalDoPedido} from '../core/pricing.js';
import {pool as conexoes} from '../db/pool.js';
import {buildItems as calcularItens, createPickupOrder as criarPedidoParaRetirada} from './orders.js';
import {createQuotedDelivery as criarEntregaCotada, lookupServiceCep as consultarCepAtendido, quoteDelivery as cotarEntrega} from './delivery.js';
import {interpretOrder as interpretarPedido} from '../../../ai/orderInterpreter.mjs';

const interpretationPerContact=new LimitadorEmMemoria({limit:6});
const interpretationTotal=new LimitadorEmMemoria({limit:30,maxKeys:1});

const escolher = 'Olá! Atendo pedidos para Lorena e Canas (SP). Digite 1 para entrega ou 2 para retirar no balcão. Escreva ATENDENTE para ver como falar com a equipe.';
const pedirEndereco = 'Envie o endereço neste formato: CEP; número; rua (se o CEP for geral); complemento (opcional). Exemplo: 12345-678; 25; Rua das Flores.';
const pedirItens = 'Agora diga quais itens quer, com quantidades e tamanhos. Exemplo: uma pizza média de calabresa e dois refrigerantes lata. Informe apenas os itens e observações de preparo.';
const pedirListaCompleta = 'Envie o pedido completo em uma mensagem, com os nomes do cardápio. Para atualizar o endereço ou trocar a modalidade, digite RECOMEÇAR.';
const formatarReais = centavos => new Intl.NumberFormat('pt-BR', {style: 'currency',currency:'BRL'}).format(centavos/100);
const normalized = valor => valor.normalize('NFD').replace(/\p{Diacritic}/gu,'').trim().toUpperCase();
const textOnly = valor => valor.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();

async function carregarCardapio() {
  const [[produtos], [tamanhos], [bordas]] = await Promise.all([
    conexoes.query('SELECT id,name,station FROM products WHERE available=1 ORDER BY id'),
    conexoes.query('SELECT code,name,slices_count FROM global_sizes WHERE active=1 ORDER BY sort_order'),
    conexoes.query('SELECT id,name FROM crust_options WHERE active=1 ORDER BY sort_order,id'),
  ]);
  return {products: produtos, sizes: tamanhos, crusts: bordas};
}

function listaDeItens(itens, tamanhos) {
  return itens.map(item => {
    if (item.sliceCounts || item.flavorIds.length < 2) return item;
    const fatias = Number(tamanhos.find(tamanho => tamanho.code === item.sizeCode)?.slices_count);
    if (!Number.isInteger(fatias) || fatias < item.flavorIds.length) return item;
    const contagem = item.flavorIds.length;
    return {...item, sliceCounts: item.flavorIds.map((id, index) =>
      Math.floor(fatias/contagem) + Number(index < fatias%contagem))};
  });
}

function textoDaRevisao(itensCalculados, catalogo, estado, total, codigoDeConfirmacao) {
  const lines = itensCalculados.items.map(item => {
    const pizza = item.flavors[0].station === 'PIZZAIOLO';
    const tamanho = pizza ? ' '+catalogo.sizes.find(s => s.code === item.sizeCode).name : '';
    const sabores = item.flavors.map(f => item.flavors.length > 1 ? f.sliceCount+' fatias de '+f.name : f.name).join(' / ');
    return `${item.quantity}× ${sabores}${tamanho}${item.crust ? ' com borda '+item.crust.name : ''} — ${formatarReais(item.totalCents)}${item.notes ? '\n  Observação: '+item.notes : ''}`;
  });
  const destino = estado.quote
    ? `Entrega: ${estado.quote.address.formatted}${estado.quote.address.complement ? ', '+estado.quote.address.complement : ''}\nFrete: ${formatarReais(estado.quote.feeCents)}`
    : 'Retirada no balcão em Lorena';
  return ['Confira seu pedido:', ...lines, destino, 'Total: '+formatarReais(total),
    'Pagamento '+(estado.quote ? 'na entrega.' : 'na retirada.'),
    'Para enviar à pizzaria, responda CONFIRMAR '+codigoDeConfirmacao+'. Se precisar alterar, envie uma lista completa.'].join('\n');
}

async function responderNoWhatsApp(
  {text: texto, phone: telefone, name: nome, state: estado={}, env: ambiente},
  deps={}
) {
  const {catalog: catalogo=carregarCardapio, interpret=interpretarPedido, build: montar=itens=>calcularItens(conexoes,itens),
    pickup=criarPedidoParaRetirada, quoteDelivery:cotacao=cotarEntrega, cepLookup=consultarCepAtendido,
    delivery: entrega=criarEntregaCotada, now: agora=Date.now}=deps;
  const responder = (respostaAoCliente, proximo=estado) => ({reply: respostaAoCliente, state:proximo});
  if (texto == null) return responder('Envie uma mensagem de texto para fazer seu pedido.');
  const cmd = normalized(texto);
  if (cmd==='ATENDENTE') {
    const contato = ambiente.whatsapp.humanPhone ? 'https://wa.me/'+ambiente.whatsapp.humanPhone : ambiente.appOrigin+'/solucoes';
    return responder('Para falar com a equipe, acesse '+contato+'. O rascunho foi encerrado.', {});
  }
  if (['CANCELAR','RECOMECAR','INICIO'].includes(cmd)) return responder('Rascunho encerrado. '+escolher, {});
  if (cmd==='CARDAPIO') return responder('Veja os sabores e preços em '+ambiente.appOrigin+'/solucoes.');
  if (!estado.channel) {
    if (['1','ENTREGA','DELIVERY'].includes(cmd)) return responder(pedirEndereco,{channel:'DELIVERY'});
    if (['2','RETIRADA','RETIRAR','BALCAO'].includes(cmd))
      return responder('Informe o seu CEP para validar Lorena ou Canas.',{channel:'PICKUP'});
    return responder(escolher);
  }

  if (!estado.city) {
    try {
      if (estado.channel==='PICKUP') {
        const {city: cidade} = await cepLookup(texto);
        return responder(cidade+' confirmada. '+pedirItens,{channel:estado.channel,city: cidade});
      }
      const [cep,numero,rua,complement,...rest] = texto.split(';').map(piece=>piece.trim());
      if (!numero || rest.length) return responder(pedirEndereco);
      const resultado = await cotacao({cep,number: numero,street: rua,complement,env:{...ambiente,demoDelivery:false}});
      return responder(`Entrega em ${resultado.address.city} com frete de ${formatarReais(resultado.feeCents)}. `+pedirItens,{
        channel:estado.channel,city:resultado.address.city,quote:resultado,quoteUntil:agora()+resultado.expiresInSeconds*1000,
      });
    } catch (falha) {
      if (!(falha instanceof ErroDaAplicacao) || falha.status>=500) throw falha;
      return responder(falha.message+' '+(estado.channel==='PICKUP'?'Informe um CEP válido de Lorena ou Canas.':pedirEndereco));
    }
  }

  if (cmd.startsWith('CONFIRMAR')) {
    if (!estado.pending || cmd!=='CONFIRMAR '+estado.pending.code) {
      return responder('Envie o código CONFIRMAR da última revisão. '+(estado.pending?'':'Primeiro informe os itens do pedido.'));
    }
    const {payload: dadosPedido,key: chave,expiresAt: venceEm} = estado.pending;
    if (agora()>=venceEm) {
      return responder(estado.quote ? 'A cotação venceu. '+pedirEndereco : 'A revisão venceu. '+pedirItens,
        estado.quote ? {channel:estado.channel} : {channel:estado.channel,city:estado.city});
    }
    try {
      const resultado = estado.quote
        ? await entrega({quoteToken:estado.quote.quoteToken,payload: dadosPedido,idempotencyKey:chave,env: ambiente,entrySource:'WHATSAPP'})
        : await pickup({payload: dadosPedido,idempotencyKey:chave,dataKey:ambiente.dataKey,previousDataKey:ambiente.previousDataKey,entrySource:'WHATSAPP'});
      return responder(`Pedido #${resultado.orderId} recebido pela pizzaria. Total: ${formatarReais(resultado.totalCents)}. Pagamento ${estado.quote?'na entrega':'na retirada'}.`,{});
    } catch (falha) {
      if (!(falha instanceof ErroDaAplicacao) || falha.status>=500) throw falha;
      const {pending: pendente,...localizacao} = estado;
      if (['INVALID_QUOTE','QUOTE_USED'].includes(falha.code)) return responder(falha.message+' '+pedirEndereco,{channel:estado.channel});
      return responder(falha.message+' '+pedirListaCompleta,localizacao);
    }
  }

  if (estado.quote && estado.quoteUntil<=agora()) return responder('A cotação venceu. '+pedirEndereco,{channel:estado.channel});
  const {pending: pendente,...localizacao} = estado;
  if (!interpretationPerContact.hit(sha256(telefone)).allowed || !interpretationTotal.hit('whatsapp').allowed) {
    return responder('Muitas consultas agora. Aguarde um minuto e envie os itens novamente.',localizacao);
  }
  const dados = await catalogo();
  const parsed = await interpret(ambiente.whatsapp,dados,texto.replace(/\b\d{5}-?\d{3}\b|\b\d{10,13}\b/g,'[dado removido]'));
  if (parsed?.intent==='menu') return responder('Veja o cardápio em '+ambiente.appOrigin+'/solucoes. '+pedirListaCompleta,localizacao);
  if (parsed?.intent!=='order' || !Array.isArray(parsed.items) || !parsed.items.length ||
      parsed.items.length>10 || parsed.items.some(item => !Array.isArray(item?.flavorIds))) return responder(pedirListaCompleta,localizacao);

  try {
    const itens = listaDeItens(parsed.items,dados.sizes);
    const itensCalculados = await montar(itens);
    const total = calcularTotalDoPedido(itensCalculados.items,Number(estado.quote?.feeCents || 0));
    const codigo = String(randomInt(100000,1000000));
    const respostaAoCliente = textoDaRevisao(itensCalculados,dados,estado,total,codigo);
    if (respostaAoCliente.length>4000) return responder('O resumo ficou grande demais. Envie até dez itens com observações mais curtas.',localizacao);
    return responder(respostaAoCliente,{...localizacao,pending:{
      code: codigo,key:randomUUID(),expiresAt:Math.min(agora()+15*60_000,estado.quoteUntil ?? Infinity),
      payload:{items: itens,expectedTotalCents:total,customerName:textOnly(nome).slice(0,120)||'Cliente WhatsApp',customerPhone:telefone.replace(/^55(?=\d{10,11}$)/,'')},
    }});
  } catch (falha) {
    if (!(falha instanceof ErroDaAplicacao) || falha.status>=500) throw falha;
    return responder(falha.message+' '+pedirListaCompleta,localizacao);
  }
}

export { responderNoWhatsApp as respondToWhatsApp };
