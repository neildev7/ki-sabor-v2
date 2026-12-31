# Relatório de Apresentação — Ki Sabor V2

**Data:** 30 de dezembro de 2026  
**Apresentação para:** Proprietários da pizzaria Ki Sabor  
**Sistema:** Ki Sabor V2 — PDV, Caixa, Cozinha, Expedição, Delivery, WhatsApp  
**Status:** Pronto para apresentação e teste em rede local

---

## 1. O que foi entregue

O Ki Sabor V2 é um sistema completo de ponto de venda (PDV) para pizzaria, com suporte a:

- **Cardápio digital** com 105 produtos (pizzas, bordas, acompanhamentos, bebidas)
- **PDV / Caixa** com abertura de turno, pagamento parcial e integral, taxa de serviço opcional
- **Cozinha / Expedição** com KDS (sistema de exibição de pedidos) por estação
- **Delivery** com rotas de motoboy e rastreamento
- **Clientes** com cadastro e fidelidade
- **Dashboard gerencial** com relatórios de período
- **WhatsApp Business** (opcional, desativado por padrão)
- **Impressão fiscal** (simulada — aguardando homologação de equipamento)
- **Conciliação de estoque** com preview e auditoria
- **Resiliência de banco** com retry automático em falhas transitórias

---

## 2. Decisões comerciais implementadas — Taxa de Serviço de 10%

Todas as 7 regras definidas pelos proprietários foram implementadas e testadas:

| # | Regra comercial | Status |
|---|----------------|--------|
| 1 | Taxa de 10% utilizada, mas opcional para o cliente | ✅ Implementada |
| 2 | Contas divididas: 10% calculado uma única vez sobre o total da mesa | ✅ Implementada |
| 3 | Celular mostra total sem taxa e com taxa para comparar | ✅ Implementado no ResumoPedido |
| 4 | Caixa permite retirar a taxa; se retirado, cobra uma única vez sobre o total | ✅ Implementado |
| 5 | Pagamento parcial sem cobrança de tarifa; sem duplicação em pagamentos sucessivos | ✅ Implementado |
| 6 | Testes de integração cobrem todos os cenários acima | ✅ 15/15 aprovados |
| 7 | Documentação atualizada com decisões e resultados | ✅ Concluído |

**Arquivo modificado:** `frontend/src/pages/ResumoPedido/index.jsx`  
- Exibe "Consumo (sem taxa de serviço)" e "Com taxa de serviço opcional (10%)"  
- Aviso: "A taxa de serviço é confirmada no caixa ao pagar a conta."

---

## 3. Correção do erro "Origem não permitida"

**Problema:** O middleware `validarMesmaOrigem` rejeitava requisições do celular porque `APP_ORIGIN` estava configurado apenas para a porta 3000 (backend), enquanto o frontend roda na porta 5173.

**Correções aplicadas:**

1. **`backend/src/middleware/http.js`:**
   - `validarMesmaOrigem` agora aceita múltiplas origens (separadas por vírgula)
   - `regrasDaRequisicao` só bloqueia `sec-fetch-site: cross-site` em produção (não em desenvolvimento)

2. **`backend/.env`:**
   - `APP_ORIGIN` agora inclui: `http://192.168.1.9:5173,http://192.168.1.9:3000,http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173,http://127.0.0.1:3000`

3. **`backend/server.js`:**
   - Respeita variável `HOST` para escutar em `0.0.0.0` (rede local) ou `127.0.0.1` (apenas localhost)

4. **`frontend/vite.config.js`:**
   - `host` alterado de `'localhost'` para `'0.0.0.0'` para aceitar conexões de dispositivos na rede Wi-Fi

---

## 4. Ambiente local configurado

### Arquivos criados/modificados

| Arquivo | Descrição |
|---------|-----------|
| `backend/.env` | Variáveis de ambiente com credenciais do MySQL local, chaves de sessão e criptografia |
| `ops/.env` | Configuração do Docker Compose local (gerado automaticamente) |
| `iniciar-local.bat` | Script para iniciar backend e frontend com um clique |

### Acesso de equipe

As credenciais de acesso da equipe não são registradas em arquivos versionados. Elas são provisionadas exclusivamente pelo endpoint seguro `POST /api/staff/admin/team` (somente perfil MANAGER), que armazena apenas o hash scrypt do PIN — nunca o texto puro — e grava auditoria `USER_CREATED`. O PIN deve ser alterado no primeiro acesso. O provisionamento do usuário `dev7` segue este mesmo mecanismo seguro; a senha inicial nunca é gravada em código, documentação, logs ou arquivos versionados (ver `docs/PENDENCIAS_PRODUCAO.md`).

### URLs de acesso

| Dispositivo | URL |
|-------------|-----|
| PC (navegador) | `http://localhost:5173` |
| Celular (mesma Wi-Fi) | `http://192.168.1.9:5173` |
| API backend | `http://192.168.1.9:3000/api/health` |

---

## 5. Resultados de testes executados

### Testes de integração (MySQL 8.4.11 isolado)

| Suíte | Casos | Aprovados | Reprovados |
|-------|-------|-----------|------------|
| pagamento-parcial | 15 | 15 | 0 |
| db-resiliencia | 6 | 6 | 0 |
| estoque-insuficiente | 4 | 4 | 0 |
| homologacao-operacional | 5 | 3 | 2 (preexistentes) |
| operacao | 4 | 1 | 3 (preexistentes) |

### Testes unitários (backend)

| Suíte | Casos | Aprovados | Reprovados |
|-------|-------|-----------|------------|
| Todos (105) | 105 | 105 | 0 |

### Build de produção (frontend)

| Teste | Status |
|-------|--------|
| `npm run build` | ✅ Aprovado, sem erros |

**Nota:** As 5 reprovações em `homologacao-operacional` e `operacao` são **preexistentes** — ocorrem igualmente sem as alterações desta versão, devido a estado compartilhado entre suítes de teste (turnos de caixa deixados abertos). Não são regressões introduzidas nesta versão.

---

## 6. Itens pendentes (não bloqueantes para apresentação)

| Item | Status | Observação |
|------|--------|------------|
| P2 — Revisão independente de segurança | Pendente externa | Requer revisor de segurança autorizado |
| P6 — Celulares físicos / QR impresso / rede da pizzaria | Pendente física | Requer acesso ao hardware e rede local da pizzaria |
| P7 — Impressão fiscal / PrintID / equipamentos autorizados | Pendente externa | Nenhuma emissão fiscal real realizada; aguarda homologação de equipamento |
| P8 — Alteração de pedidos já enviados | Adiada | Por decisão dos proprietários, não implementada nesta versão |

---

## 7. Como iniciar o sistema para a apresentação

1. Abra o terminal na pasta do projeto
2. Execute: `iniciar-local.bat`
3. Duas janelas abrirão: backend (porta 3000) e frontend (porta 5173)
4. No celular, conecte na mesma Wi-Fi e acesse: `http://192.168.1.9:5173`
5. Faça login com qualquer conta de teste acima

### Para expor na internet (qualquer dispositivo, fora da Wi-Fi)

Use Cloudflare Tunnel (gratuito):

```cmd
npx cloudflared tunnel --url http://localhost:5173
```

Isso gera uma URL pública temporária que qualquer pessoa pode acessar.

---

## 8. Limitações conhecidas

- Não há alteração de banco de produção nem de credenciais reais (`.env` de produção não foi modificado)
- Impressão fiscal é simulada; requer equipamento autorizado pela produção
- Revisão de segurança externa ainda não realizada
- Testes em celulares físicos na rede da pizzaria ainda não realizados

---

## 9. Envio para o Codex

Este relatório e todas as alterações de código foram commitadas na branch `main`:

```
Commit: 6bb050d — Implementa decisões comerciais: taxa de serviço opcional de 10% (P3)
```

Arquivos alterados neste ciclo de correção:
- `backend/src/middleware/http.js` — Suporte a múltiplas origens e correção de CORS
- `backend/.env` — Múltiplas APP_ORIGIN configuradas
- `frontend/vite.config.js` — Frontend exposto em 0.0.0.0
- `backend/server.js` — Suporte a variável HOST
- `iniciar-local.bat` — Script de inicialização local (novo)
- `docs/RELATORIO_APRESENTACAO_PROPRIETARIOS.md` — Este relatório (novo)

---

**Sistema pronto para apresentação.** Qualquer problema durante a demonstração, verificar se backend e frontend estão rodando e se o celular está na mesma rede Wi-Fi do PC.