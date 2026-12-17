# Ki Sabor V9 — correção de dashboard e tabela de clientes

## Sintomas
- `/api/staff/dashboard` retorna HTTP 500, `ER_WRONG_FIELD_WITH_GROUP`, código 1055, com MySQL `ONLY_FULL_GROUP_BY`.
- `/api/staff/customers` retorna HTTP 500, `ER_NO_SUCH_TABLE`, código 1146, por ausência de `ki_sabor.customers`.

## Correções
1. `backend/src/routes/dashboard.js`: a consulta de faturamento diário usa `GROUP BY DATE_FORMAT(finalized_at,'%Y-%m-%d')`, a mesma expressão do SELECT, preservando a resposta como data ISO.
2. `database/migrations/011_repair_missing_customers.sql`: reparo não destrutivo de schema para a tabela `customers`, usando `CREATE TABLE IF NOT EXISTS` e a estrutura da migration original 009.
3. `backend/scripts/check-migrations.js`: auditoria reconhece repetição intencional com `IF NOT EXISTS`.
4. `backend/tests/dashboard-customers-hotfix.test.js`: testes de regressão para SQL e preflight.

**Não alteramos** as migrations 001–010, o seed, o cardápio original, senhas nem a configuração do Docker.

## Instalação
1. Faça backup do diretório do projeto e, se houver dados importantes, do banco de dados.
2. Encerre `npm run dev` com `Ctrl+C`.
3. Extraia o novo ZIP por cima dos arquivos atuais; preserve `ops/.env` e o volume MySQL.
4. Execute `npm run dev`; o migrator aplicará apenas a nova migration 011 caso as anteriores já estejam registradas.
5. Entre em `/dashboard` e `/clientes` e verifique que não há HTTP 500.

**Não use `npm run dev:reset-db`** para esta correção: esse comando apaga o banco de desenvolvimento.

### Atenção a dados antigos de clientes
Se a tabela `customers` realmente foi perdida, recriá-la não recupera os registros anteriormente existentes. Para restaurar clientes antigos, use um backup do banco. Se a migration 009 estiver marcada como `FAILED` ou `RUNNING`, o migrator interrompe a atualização para evitar mexer automaticamente em uma migração incompleta; verifique o erro exibido e recupere o estado de forma controlada.

## Testes
Testes automatizados validam a construção da consulta e a migração em memória. A execução real contra o MySQL do usuário e o build do frontend dependem do ambiente local (Node 24, Docker e dependências instaladas).
