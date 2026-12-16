# Status técnico — frontend original integrado (registro da V7 original)

Registro original de 2026-09-09. Para o diagnóstico e as mudanças da continuação, consulte `ALTERACOES_V7_CONTINUACAO.md` (2026-11-21). Os testes históricos abaixo não equivalem a uma homologação atual em produção.

## Validado neste pacote

- backend: 51 testes automatizados aprovados;
- auditoria de fonte/segurança aprovada;
- auditoria de migrations aprovada: 30 tabelas / 27 constraints;
- auditoria de contratos frontend/backend aprovada;
- auditoria estática de frontend aprovada;
- auditoria de ops aprovada;
- cardápio seed: 78 pizzas das fotos + 5 opções de borda;
- preço da borda e da pizza validado no servidor;
- autenticação da equipe por sessão backend + CSRF;
- KDS Cozinha e Pizzaiolos separados por rota e papel;
- Dashboard/Gerência adicionados;
- rastreio de motoboy integrado ao backend e ao OpenStreetMap.

## Pendências antes de produção real

- executar o gate integral em Node 24 + Docker + MySQL 8.4 + Caddy no ambiente de destino;
- executar `npm ci` + `npm run build` do frontend no ambiente com acesso ao registry npm;
- revisar advisories de dependências com atualização controlada e regressão;
- configurar Google Routes antes de habilitar delivery;
- homologar e integrar emissor fiscal real. A fila fiscal interna não autoriza NFC-e.

Este pacote não contém `.env`, `node_modules`, banco de dados, segredos ou credenciais reais.
