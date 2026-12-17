function minutosDeInatividade(papel) {
  return ['MANAGER','CASHIER'].includes(papel)?60:480;
}

export { minutosDeInatividade as inactivityMinutes };
