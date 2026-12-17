const nomeDoTamanhoDaPizza=codigo=>({G:'Grande',M:'Média',B:'Brotinho'}[codigo]||codigo||'');
export { nomeDoTamanhoDaPizza as pizzaSizeName };
const ehPizza=produto=>produto.station==='PIZZAIOLO';
export { ehPizza as isPizza };
const contarFatias=tamanho=>Number(tamanho?.slices_count||8);
export { contarFatias as countSlices };

function distribuirFatias(total, partes) {
 if(partes<1||partes>total)return [];
 const base=Math.floor(total/partes);
 return Array.from({length:partes},(_,i)=>base+(i<total%partes?1:0));
}

export { distribuirFatias as distributeSlices };

function regraDoTamanho(id, tamanho, overrides=[]) {
 const linha=overrides.find(x=>Number(x.product_id)===Number(id)&&x.size_code===tamanho.code);
 return {available:linha?.available==null||!!Number(linha.available),extraCents:Number(linha?.extra_cents??tamanho.extra_cents??0)};
}

export { regraDoTamanho as sizeRule };

function precoDosSabores(sabores, tamanho, overrides, borda) {
 if(!sabores.length||!tamanho)return 0;
 const highest=Math.max(...sabores.map(p=>Number(p.price_cents)+regraDoTamanho(p.id,tamanho,overrides).extraCents));
 const preco=highest-(sabores.every(ehPizza)?Number(tamanho.discount_cents||0):0);
 return preco>0?preco+Number(borda?.price_cents||0):0;
}

export { precoDosSabores as priceForFlavors };

function tamanhosDisponiveis(menu, sabores) {
 if(!sabores.length)return [];
 return menu.sizes.filter(tamanho=>
   (tamanho.code==='G'||sabores.every(ehPizza)) &&
   sabores.every(p=>regraDoTamanho(p.id,tamanho,menu.overrides).available&&precoDosSabores([p],tamanho,menu.overrides)>0)
 );
}

export { tamanhosDisponiveis as availableSizes };
