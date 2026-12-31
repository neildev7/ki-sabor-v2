import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import caminho from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('../../', import.meta.url));
const ler = p => fs.readFileSync(caminho.join(raiz, p), 'utf8');

test('painel técnico existe na frente, rota protegida de gerente e contrato de backend', () => {
  const app = ler('frontend/src/App.jsx');
  const shell = ler('frontend/src/components/AdminShell.jsx');
  const servidor = ler('backend/server.js');
  const tecnico = ler('backend/src/routes/technical.js');
  const pagina = ler('frontend/src/pages/PainelTecnico/index.jsx');
  const contratos = ler('backend/scripts/check-contracts.js');

  assert.ok(app.includes('path="/tecnico"'), 'rota /tecnico ausente no App');
  assert.ok(app.includes('<PainelTecnico />'), 'PainelTecnico não renderizado no App');
  assert.ok(app.includes("roles={['MANAGER']}"), 'rota /tecnico sem restrição MANAGER');
  assert.ok(app.includes("'/tecnico':'Painel técnico'"), 'título da página /tecnico ausente');
  assert.ok(shell.includes("path:'/tecnico',icon:'grid',roles:['MANAGER'],group:'GERÊNCIA'"), 'item de menu /tecnico ausente');
  assert.ok(shell.includes("'/tecnico':['Técnico','Estado, integrações e erros']"), 'rótulo do painel técnico ausente');
  assert.ok(servidor.includes("routes/technical.js"), 'import da rota técnica ausente no server');
  assert.ok(servidor.includes("app.use('/api/staff/technical',roteadorTecnico())"), 'montagem da rota técnica ausente no server');
  assert.ok(tecnico.includes("papeis('MANAGER')"), 'rota técnica sem restrição de papel MANAGER');
  assert.ok(tecnico.includes("r.get('/state',"), 'endpoint GET /state ausente na rota técnica');
  assert.ok(pagina.includes("import api from '../../services/api';"), 'cliente api não importado na página');
  assert.ok(pagina.includes("api.get('/staff/technical/state'"), 'chamada GET /staff/technical/state ausente na página');
  assert.ok(contratos.includes("'technical.js':'/api/staff/technical'"), 'contrato da rota técnica ausente no check-contracts');
  // nunca expõe valores de segredos de ambiente, somente presença (booleano)
  assert.ok(!tecnico.includes('${'), 'interpolação de variável de ambiente na rota técnica');
});
