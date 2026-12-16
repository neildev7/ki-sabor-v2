export const pizzaSizeName=code=>({G:'Grande',M:'Média',B:'Brotinho'}[code]||code||'');
export const isPizza=product=>product.station==='PIZZAIOLO';
export const countSlices=size=>Number(size?.slices_count||8);

export function distributeSlices(total,parts) {
 if(parts<1||parts>total)return [];
 const base=Math.floor(total/parts);
 return Array.from({length:parts},(_,i)=>base+(i<total%parts?1:0));
}

export function sizeRule(id,size,overrides=[]) {
 const row=overrides.find(x=>Number(x.product_id)===Number(id)&&x.size_code===size.code);
 return {available:row?.available==null||!!Number(row.available),extraCents:Number(row?.extra_cents??size.extra_cents??0)};
}

export function priceForFlavors(flavors,size,overrides,crust) {
 if(!flavors.length||!size)return 0;
 const highest=Math.max(...flavors.map(p=>Number(p.price_cents)+sizeRule(p.id,size,overrides).extraCents));
 const price=highest-(flavors.every(isPizza)?Number(size.discount_cents||0):0);
 return price>0?price+Number(crust?.price_cents||0):0;
}

export function availableSizes(menu,flavors) {
 if(!flavors.length)return [];
 return menu.sizes.filter(size=>
   (size.code==='G'||flavors.every(isPizza)) &&
   flavors.every(p=>sizeRule(p.id,size,menu.overrides).available&&priceForFlavors([p],size,menu.overrides)>0)
 );
}
