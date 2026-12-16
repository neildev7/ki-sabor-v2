export const desks={LOWER:'Salão de baixo',UPPER:'Salão de cima',FRONT:'Caixa da frente'};
export function currentDesk(){
  const key=sessionStorage.getItem('ks_register');
  return Object.hasOwn(desks,key)?key:'LOWER';
}
export function belongs(desk,number){
  return !desk || desk===(!number?'FRONT':Number(number)<=15?'LOWER':'UPPER');
}
