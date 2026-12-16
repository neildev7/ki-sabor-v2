export function inactivityMinutes(role){
  return ['MANAGER','CASHIER'].includes(role)?60:480;
}
