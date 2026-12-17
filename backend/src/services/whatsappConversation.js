import {randomInt, randomUUID} from 'node:crypto';
import {AppError} from '../core/errors.js';
import {MemoryLimiter} from '../core/rateLimiter.js';
import {sha256} from '../core/security.js';
import {computeOrderTotal} from '../core/pricing.js';
import {pool} from '../db/pool.js';
import {buildItems, createPickupOrder} from './orders.js';
import {createQuotedDelivery, lookupServiceCep, quoteDelivery} from './delivery.js';
import {interpretOrder} from '../../../ai/orderInterpreter.mjs';

const interpretationPerContact=new MemoryLimiter({limit:6});
const interpretationTotal=new MemoryLimiter({limit:30,maxKeys:1});

const choose = 'Olá! Atendo pedidos para Lorena e Canas (SP). Digite 1 para entrega ou 2 para retirar no balcão. Escreva ATENDENTE para ver como falar com a equipe.';
const askAddress = 'Envie o endereço neste formato: CEP; número; rua (se o CEP for geral); complemento (opcional). Exemplo: 12345-678; 25; Rua das Flores.';
const askItems = 'Agora diga quais itens quer, com quantidades e tamanhos. Exemplo: uma pizza média de calabresa e dois refrigerantes lata. Informe apenas os itens e observações de preparo.';
const repeatItems = 'Envie o pedido completo em uma mensagem, com os nomes do cardápio. Para atualizar o endereço ou trocar a modalidade, digite RECOMEÇAR.';
const money = cents => new Intl.NumberFormat('pt-BR', {style: 'currency',currency:'BRL'}).format(cents/100);
const normalized = value => value.normalize('NFD').replace(/\p{Diacritic}/gu,'').trim().toUpperCase();
const textOnly = value => value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();

async function loadCatalog() {
  const [[products], [sizes], [crusts]] = await Promise.all([
    pool.query('SELECT id,name,station FROM products WHERE available=1 ORDER BY id'),
    pool.query('SELECT code,name,slices_count FROM global_sizes WHERE active=1 ORDER BY sort_order'),
    pool.query('SELECT id,name FROM crust_options WHERE active=1 ORDER BY sort_order,id'),
  ]);
  return {products, sizes, crusts};
}

function itemList(items, sizes) {
  return items.map(item => {
    if (item.sliceCounts || item.flavorIds.length < 2) return item;
    const slices = Number(sizes.find(size => size.code === item.sizeCode)?.slices_count);
    if (!Number.isInteger(slices) || slices < item.flavorIds.length) return item;
    const count = item.flavorIds.length;
    return {...item, sliceCounts: item.flavorIds.map((id, index) =>
      Math.floor(slices/count) + Number(index < slices%count))};
  });
}

function reviewText(built, catalog, state, total, confirmCode) {
  const lines = built.items.map(item => {
    const pizza = item.flavors[0].station === 'PIZZAIOLO';
    const size = pizza ? ' '+catalog.sizes.find(s => s.code === item.sizeCode).name : '';
    const flavors = item.flavors.map(f => item.flavors.length > 1 ? f.sliceCount+' fatias de '+f.name : f.name).join(' / ');
    return `${item.quantity}× ${flavors}${size}${item.crust ? ' com borda '+item.crust.name : ''} — ${money(item.totalCents)}${item.notes ? '\n  Observação: '+item.notes : ''}`;
  });
  const destination = state.quote
    ? `Entrega: ${state.quote.address.formatted}${state.quote.address.complement ? ', '+state.quote.address.complement : ''}\nFrete: ${money(state.quote.feeCents)}`
    : 'Retirada no balcão em Lorena';
  return ['Confira seu pedido:', ...lines, destination, 'Total: '+money(total),
    'Pagamento '+(state.quote ? 'na entrega.' : 'na retirada.'),
    'Para enviar à pizzaria, responda CONFIRMAR '+confirmCode+'. Se precisar alterar, envie uma lista completa.'].join('\n');
}

export async function respondToWhatsApp({text, phone, name, state={}, env}, deps={}) {
  const {catalog=loadCatalog, interpret=interpretOrder, build=items=>buildItems(pool,items),
    pickup=createPickupOrder, quoteDelivery:quote=quoteDelivery, cepLookup=lookupServiceCep,
    delivery=createQuotedDelivery, now=Date.now}=deps;
  const answer = (reply, next=state) => ({reply, state:next});
  if (text == null) return answer('Envie uma mensagem de texto para fazer seu pedido.');
  const cmd = normalized(text);
  if (cmd==='ATENDENTE') {
    const contact = env.whatsapp.humanPhone ? 'https://wa.me/'+env.whatsapp.humanPhone : env.appOrigin+'/solucoes';
    return answer('Para falar com a equipe, acesse '+contact+'. O rascunho foi encerrado.', {});
  }
  if (['CANCELAR','RECOMECAR','INICIO'].includes(cmd)) return answer('Rascunho encerrado. '+choose, {});
  if (cmd==='CARDAPIO') return answer('Veja os sabores e preços em '+env.appOrigin+'/solucoes.');
  if (!state.channel) {
    if (['1','ENTREGA','DELIVERY'].includes(cmd)) return answer(askAddress,{channel:'DELIVERY'});
    if (['2','RETIRADA','RETIRAR','BALCAO'].includes(cmd))
      return answer('Informe o seu CEP para validar Lorena ou Canas.',{channel:'PICKUP'});
    return answer(choose);
  }

  if (!state.city) {
    try {
      if (state.channel==='PICKUP') {
        const {city} = await cepLookup(text);
        return answer(city+' confirmada. '+askItems,{channel:state.channel,city});
      }
      const [cep,number,street,complement,...rest] = text.split(';').map(piece=>piece.trim());
      if (!number || rest.length) return answer(askAddress);
      const result = await quote({cep,number,street,complement,env:{...env,demoDelivery:false}});
      return answer(`Entrega em ${result.address.city} com frete de ${money(result.feeCents)}. `+askItems,{
        channel:state.channel,city:result.address.city,quote:result,quoteUntil:now()+result.expiresInSeconds*1000,
      });
    } catch (err) {
      if (!(err instanceof AppError) || err.status>=500) throw err;
      return answer(err.message+' '+(state.channel==='PICKUP'?'Informe um CEP válido de Lorena ou Canas.':askAddress));
    }
  }

  if (cmd.startsWith('CONFIRMAR')) {
    if (!state.pending || cmd!=='CONFIRMAR '+state.pending.code) {
      return answer('Envie o código CONFIRMAR da última revisão. '+(state.pending?'':'Primeiro informe os itens do pedido.'));
    }
    const {payload,key,expiresAt} = state.pending;
    if (now()>=expiresAt) {
      return answer(state.quote ? 'A cotação venceu. '+askAddress : 'A revisão venceu. '+askItems,
        state.quote ? {channel:state.channel} : {channel:state.channel,city:state.city});
    }
    try {
      const result = state.quote
        ? await delivery({quoteToken:state.quote.quoteToken,payload,idempotencyKey:key,env,entrySource:'WHATSAPP'})
        : await pickup({payload,idempotencyKey:key,dataKey:env.dataKey,previousDataKey:env.previousDataKey,entrySource:'WHATSAPP'});
      return answer(`Pedido #${result.orderId} recebido pela pizzaria. Total: ${money(result.totalCents)}. Pagamento ${state.quote?'na entrega':'na retirada'}.`,{});
    } catch (err) {
      if (!(err instanceof AppError) || err.status>=500) throw err;
      const {pending,...location} = state;
      if (['INVALID_QUOTE','QUOTE_USED'].includes(err.code)) return answer(err.message+' '+askAddress,{channel:state.channel});
      return answer(err.message+' '+repeatItems,location);
    }
  }

  if (state.quote && state.quoteUntil<=now()) return answer('A cotação venceu. '+askAddress,{channel:state.channel});
  const {pending,...location} = state;
  if (!interpretationPerContact.hit(sha256(phone)).allowed || !interpretationTotal.hit('whatsapp').allowed) {
    return answer('Muitas consultas agora. Aguarde um minuto e envie os itens novamente.',location);
  }
  const data = await catalog();
  const parsed = await interpret(env.whatsapp,data,text.replace(/\b\d{5}-?\d{3}\b|\b\d{10,13}\b/g,'[dado removido]'));
  if (parsed?.intent==='menu') return answer('Veja o cardápio em '+env.appOrigin+'/solucoes. '+repeatItems,location);
  if (parsed?.intent!=='order' || !Array.isArray(parsed.items) || !parsed.items.length ||
      parsed.items.length>10 || parsed.items.some(item => !Array.isArray(item?.flavorIds))) return answer(repeatItems,location);

  try {
    const items = itemList(parsed.items,data.sizes);
    const built = await build(items);
    const total = computeOrderTotal(built.items,Number(state.quote?.feeCents || 0));
    const code = String(randomInt(100000,1000000));
    const reply = reviewText(built,data,state,total,code);
    if (reply.length>4000) return answer('O resumo ficou grande demais. Envie até dez itens com observações mais curtas.',location);
    return answer(reply,{...location,pending:{
      code,key:randomUUID(),expiresAt:Math.min(now()+15*60_000,state.quoteUntil ?? Infinity),
      payload:{items,expectedTotalCents:total,customerName:textOnly(name).slice(0,120)||'Cliente WhatsApp',customerPhone:phone.replace(/^55(?=\d{10,11}$)/,'')},
    }});
  } catch (err) {
    if (!(err instanceof AppError) || err.status>=500) throw err;
    return answer(err.message+' '+repeatItems,location);
  }
}
