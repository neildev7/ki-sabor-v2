// A busca usa os mesmos critérios no cardápio e no atendimento, inclusive sem acentos.
function termos(valor) {
 return String(valor??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim();
}

export { termos as terms };

function produtoCorresponde(produto, consulta) {
 return !consulta||termos([produto.name,produto.category,produto.description,produto.ingredients].join(' ')).includes(consulta);
}

export { produtoCorresponde as productMatch };
