import test from 'node:test';
import assert from 'node:assert/strict';
import {reportPeriod as periodoDoRelatorio} from '../src/core/reportPeriod.js';

test('relatório hoje usa dia do banco e período anterior equivalente',()=>{
  assert.deepEqual(periodoDoRelatorio({},'2026-11-21'),{
    period:'today',from:'2026-11-21',to:'2026-11-21',previousFrom:'2026-11-20',previousTo:'2026-11-20'
  });
});
test('semana começa segunda-feira; mês suporta ano bissexto',()=>{
  assert.equal(periodoDoRelatorio({period:'week'},'2026-11-21').from,'2026-11-16');
  assert.equal(periodoDoRelatorio({period:'month'},'2024-02-29').from,'2024-02-01');
});
test('intervalo personalizado não ultrapassa 90 dias nem admite datas inválidas',()=>{
  const intervalo=periodoDoRelatorio({period:'custom',from:'2026-01-01',to:'2026-01-31'},'2026-11-21');
  assert.equal(intervalo.previousFrom,'2025-12-01');
  assert.equal(intervalo.previousTo,'2025-12-31');
  for(const [origem,destino] of [['2026-02-30','2026-03-01'],['2026-12-01','2026-11-01'],['2026-01-01','2026-06-01'],['2026-01-01','2026-01-01;drop']]){
    assert.throws(()=>periodoDoRelatorio({period:'custom',from: origem,to: destino},'2026-11-21'));
  }
  assert.throws(()=>periodoDoRelatorio({period:'anything'},'2026-11-21'));
});
