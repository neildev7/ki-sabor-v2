// O mysql2 pode devolver colunas JSON como valores ou como texto serializado.
function interpretarJsonDoBanco(valor, alternativa = {}) {
  if (valor === null || valor === undefined) return alternativa;
  if (typeof valor === 'string' || Buffer.isBuffer(valor)) return JSON.parse(String(valor));
  return valor;
}

export { interpretarJsonDoBanco as parseDbJson };
