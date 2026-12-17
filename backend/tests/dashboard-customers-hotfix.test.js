import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { preflightMigrationSequence as verificarSequenciaDeMigracoes } from '../src/core/migrationPreflight.js';

const dashboard = fs.readFileSync(new URL('../src/routes/dashboard.js', import.meta.url), 'utf8');
const customers009 = fs.readFileSync(new URL('../../database/migrations/009_customers.sql', import.meta.url), 'utf8');
const repair011 = fs.readFileSync(new URL('../../database/migrations/011_repair_missing_customers.sql', import.meta.url), 'utf8');

test('dashboard agrupa pela mesma expressao selecionada (ONLY_FULL_GROUP_BY)', () => {
  assert.match(dashboard, /SELECT DATE_FORMAT\(finalized_at,'%Y-%m-%d'\) day,[^`]*GROUP BY DATE_FORMAT\(finalized_at,'%Y-%m-%d'\) ORDER BY day/);
  assert.doesNotMatch(dashboard, /GROUP BY DATE\(finalized_at\)/);
});

test('reparo cria customers se ausente, sem modificar migration historica', () => {
  assert.match(customers009, /^CREATE TABLE customers \(/);
  assert.match(repair011, /CREATE TABLE IF NOT EXISTS customers \(/);
  for (const obrigatorio of ['id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY', 'phone VARCHAR(13) NOT NULL UNIQUE', 'profile_cipher TEXT NULL', 'created_at DATETIME', 'updated_at DATETIME', 'INDEX(name)']) {
    assert.ok(repair011.includes(obrigatorio), `Estrutura ausente: ${obrigatorio}`);
  }
});

test('preflight do reparo funciona para banco com e sem tabela de clientes', () => {
  const migracoes=[{name:'011_repair_missing_customers.sql',sql:repair011}];
  const missing=verificarSequenciaDeMigracoes({schema:{tables:new Map()},migrations: migracoes});
  assert.ok(missing.tables.get('customers')?.columns.has('phone'));
  const present=verificarSequenciaDeMigracoes({schema:{tables:new Map([['customers', {
    columns:new Set(['id','name','phone','profile_cipher','created_at','updated_at']),
    indexes:new Set(['primary','name']),constraints:new Set(),
  }]])},migrations: migracoes});
  assert.ok(present.tables.has('customers'));
});
