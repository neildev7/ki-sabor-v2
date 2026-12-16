import {terms} from './menuSearch.js';

export const dessertCover='/demo/pizza-doce.svg';

// O cadastro sempre tem prioridade. As fotos da demonstração só ilustram o
// sabor correspondente, nunca um ingrediente solto na descrição de outro item.
const flavors=new Map([
  ['calabresa','calabresa'],
  ['frango','frango'],
  ['frango com catupiry','frango'],
  ['frango com requeijao','frango'],
  ['marguerita','marguerita'],
  ['margherita','marguerita'],
  ['quatro queijos','queijos'],
  ['4 queijos','queijos'],
]);

export const showProductPhotos=false;
export function illustrativeProductImage(product) {
  if(!showProductPhotos)return null;
  if (product?.image_path) return product.image_path;
  if(product?.station==='BAR'||product?.kind==='SWEET')return null;
  const image=flavors.get(terms(product?.name).replace(/^pizza (de )?/,''));
  return image?`/demo/pizza-${image}.webp`:null;
}

export const illustrativeOnly=product=>!product?.image_path&&Boolean(illustrativeProductImage(product));
export const illustrativeProductAlt=product=>`Imagem ilustrativa de ${product.name}`;
