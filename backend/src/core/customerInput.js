import { fail as falhar } from './errors.js';
import { asObject as comoObjeto } from './input.js';

function normalizarTelefone(valor) {
  const telefone = String(valor || '').replace(/\D/g, '');
  if (!/^\d{10,13}$/.test(telefone)) falhar('INVALID_INPUT', 400);
  return telefone;
}

export { normalizarTelefone as normalizePhone };

function dadosDoCliente(corpo) {
  const b = comoObjeto(corpo), nome = String(b.name || '').trim(), telefone = normalizarTelefone(b.phone);
  const observacoes = String(b.notes || '').trim();
  if (!nome || nome.length > 120 || observacoes.length > 500) falhar('INVALID_INPUT', 400);
  const bruto = comoObjeto(b.address);
  const endereco = Object.fromEntries(['street', 'number', 'complement', 'neighborhood', 'city', 'zip'].map(k => [k, String(bruto[k] || '').trim()]));
  if (Object.values(endereco).some(x => x.length > 160) || (endereco.zip && !/^\d{8}$/.test(endereco.zip.replace(/\D/g, '')))) falhar('INVALID_INPUT', 400);
  endereco.zip = endereco.zip.replace(/\D/g, '');
  return { name: nome, phone: telefone, profile: { notes: observacoes, address: endereco } };
}

export { dadosDoCliente as customerInput };
