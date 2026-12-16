// A mesma busca em todos os acessos ao cardápio, inclusive sem acentos.
export function terms(value){
 return String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim();
}
export function productMatch(product,query){
 return !query||terms([product.name,product.category,product.description,product.ingredients].join(' ')).includes(query);
}
