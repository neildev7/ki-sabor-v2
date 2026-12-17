const postos={LOWER:'Salão de baixo',UPPER:'Salão de cima',FRONT:'Caixa da frente'};
export { postos as desks };

function postoAtual() {
  const chave=sessionStorage.getItem('ks_register');
  return Object.hasOwn(postos,chave)?chave:'LOWER';
}

export { postoAtual as currentDesk };

function pertenceAoPosto(posto, numero) {
  return !posto || posto===(!numero?'FRONT':Number(numero)<=15?'LOWER':'UPPER');
}

export { pertenceAoPosto as belongs };
