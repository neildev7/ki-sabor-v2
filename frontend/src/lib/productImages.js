import {terms as termos} from './menuSearch.js';

export const dessertCover='/demo/pizza-doce.svg';

// O cadastro sempre tem prioridade. As fotos da demonstração só ilustram o
// sabor correspondente, nunca um ingrediente solto na descrição de outro item.
const sabores=new Map([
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

function imagemIlustrativaDoProduto(produto) {
  if(!showProductPhotos)return null;
  if (produto?.image_path) return produto.image_path;
  if(produto?.station==='CASHIER'||produto?.kind==='SWEET')return null;
  const imagem=sabores.get(termos(produto?.name).replace(/^pizza (de )?/,''));
  return imagem?`/demo/pizza-${imagem}.webp`:null;
}

export { imagemIlustrativaDoProduto as illustrativeProductImage };
const apenasIlustrativa=produto=>!produto?.image_path&&Boolean(imagemIlustrativaDoProduto(produto));
export { apenasIlustrativa as illustrativeOnly };
const textoDaImagemIlustrativa=produto=>`Imagem ilustrativa de ${produto.name}`;
export { textoDaImagemIlustrativa as illustrativeProductAlt };
