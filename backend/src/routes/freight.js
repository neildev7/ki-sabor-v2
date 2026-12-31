import { numericParams as parametrosNumericos } from '../middleware/http.js';
import { Router } from 'express';
import { pool as conexoes, tx as transacao } from '../db/pool.js';
import { roles as papeis } from '../middleware/auth.js';
import { fail as falhar } from '../core/errors.js';
import { asObject as comoObjeto, oneOf } from '../core/input.js';

function validarCep(x) {
  const cep = String(x || '').replace(/\D/g, '');
  if (!/^\d{8}$/.test(cep)) falhar('INVALID_INPUT', 400);
  return cep;
}

function centavos(v, min = 0) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min) falhar('INVALID_INPUT', 400);
  return n;
}

function roteadorDeFretes(ambiente) {
  const r = Router();
  parametrosNumericos(r);
  r.use(papeis('MANAGER'));

  // Lista todas as zonas de frete (bairros) cadastradas
  r.get('/', async (requisicao, resposta, proximo) => {
    try {
      const [linhas] = await conexoes.query(
        `SELECT id, bairro, cidade, estado, cep_referencia, taxa_cents, ativo, criado_em, atualizado_em
         FROM delivery_zones
         ORDER BY cidade, estado, bairro`
      );
      resposta.json({ zonas: linhas });
    } catch (e) { proximo(e); }
  });

  // Cadastra uma nova zona de frete
  r.post('/', async (requisicao, resposta, proximo) => {
    try {
      const b = comoObjeto(requisicao.body);
      const bairro = String(b.bairro || '').trim().slice(0, 100);
      const cidade = String(b.cidade || '').trim().slice(0, 100);
      const estado = String(b.estado || 'SP').trim().toUpperCase().slice(0, 2);
      const cep = validarCep(b.cep_referencia);
      const taxa = centavos(b.taxa_cents, 0);
      const ativo = b.ativo === false ? 0 : 1;

      if (!bairro || !cidade) falhar('INVALID_INPUT', 400);
      if (!/^(SP|RJ|MG|ES)$/.test(estado)) falhar('INVALID_INPUT', 400);

      const id = await transacao(async (c) => {
        const [x] = await c.execute(
          `INSERT INTO delivery_zones(bairro, cidade, estado, cep_referencia, taxa_cents, ativo)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [bairro, cidade, estado, cep, taxa, ativo]
        );
        await c.execute(
          `INSERT INTO audit_log(user_id, action, entity_type, entity_id, data_json, created_at)
           VALUES (?, ?, 'DELIVERY_ZONE', ?, ?, NOW())`,
          [requisicao.user.id, 'FRETE_CADASTRADO', x.insertId, JSON.stringify({ bairro, cidade, estado, cep, taxa_cents: taxa })]
        );
        return x.insertId;
      });
      resposta.status(201).json({ id });
    } catch (e) { proximo(e); }
  });

  // Atualiza uma zona de frete existente
  r.put('/:id', async (requisicao, resposta, proximo) => {
    try {
      const id = Number(requisicao.params.id);
      const b = comoObjeto(requisicao.body);
      const bairro = String(b.bairro || '').trim().slice(0, 100);
      const cidade = String(b.cidade || '').trim().slice(0, 100);
      const estado = String(b.estado || 'SP').trim().toUpperCase().slice(0, 2);
      const cep = validarCep(b.cep_referencia);
      const taxa = centavos(b.taxa_cents, 0);
      const ativo = b.ativo === false ? 0 : 1;

      if (!bairro || !cidade) falhar('INVALID_INPUT', 400);
      if (!/^(SP|RJ|MG|ES)$/.test(estado)) falhar('INVALID_INPUT', 400);

      await transacao(async (c) => {
        const [x] = await c.execute(
          `UPDATE delivery_zones
           SET bairro=?, cidade=?, estado=?, cep_referencia=?, taxa_cents=?, ativo=?, atualizado_em=NOW()
           WHERE id=?`,
          [bairro, cidade, estado, cep, taxa, ativo, id]
        );
        if (!x.affectedRows) falhar('INVALID_INPUT', 404);
        await c.execute(
          `INSERT INTO audit_log(user_id, action, entity_type, entity_id, data_json, created_at)
           VALUES (?, ?, 'DELIVERY_ZONE', ?, ?, NOW())`,
          [requisicao.user.id, 'FRETE_ATUALIZADO', id, JSON.stringify({ bairro, cidade, estado, cep, taxa_cents: taxa })]
        );
      });
      resposta.json({ ok: true });
    } catch (e) { proximo(e); }
  });

  // Ativa/desativa uma zona de frete
  r.post('/:id/active', async (requisicao, resposta, proximo) => {
    try {
      const id = Number(requisicao.params.id);
      if (typeof requisicao.body?.active !== 'boolean') falhar('INVALID_INPUT', 400);
      const ativo = requisicao.body.active ? 1 : 0;

      const [x] = await conexoes.execute(
        `UPDATE delivery_zones SET ativo=?, atualizado_em=NOW() WHERE id=?`,
        [ativo, id]
      );
      if (!x.affectedRows) falhar('INVALID_INPUT', 404);

      await conexoes.execute(
        `INSERT INTO audit_log(user_id, action, entity_type, entity_id, data_json, created_at)
         VALUES (?, ?, 'DELIVERY_ZONE', ?, ?, NOW())`,
        [requisicao.user.id, ativo ? 'FRETE_REATIVADO' : 'FRETE_DESATIVADO', id, JSON.stringify({ ativo: Boolean(ativo) })]
      );
      resposta.json({ ok: true });
    } catch (e) { proximo(e); }
  });

  // Remove uma zona de frete
  r.delete('/:id', async (requisicao, resposta, proximo) => {
    try {
      const id = Number(requisicao.params.id);
      const [x] = await conexoes.execute(`DELETE FROM delivery_zones WHERE id=?`, [id]);
      if (!x.affectedRows) falhar('INVALID_INPUT', 404);
      await conexoes.execute(
        `INSERT INTO audit_log(user_id, action, entity_type, entity_id, data_json, created_at)
         VALUES (?, ?, 'DELIVERY_ZONE', ?, ?, NOW())`,
        [requisicao.user.id, 'FRETE_EXCLUIDO', id, '{}']
      );
      resposta.json({ ok: true });
    } catch (e) { proximo(e); }
  });

  return r;
}

export { roteadorDeFretes as freightRouter };
