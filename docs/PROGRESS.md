# Progresso da V1 — Ki Sabor

Última atualização: 12/12/2026.

## Revisão do frontend em 12/12/2026

O [roteiro da apresentação](../frontend/README.md) reúne o fluxo, a instalação e os limites da versão. A interface passou a usar tipografia local, o símbolo do forno e uma paleta de vermelho, creme e grafite. A revisão preservou a API, a autenticação, as regras de preço e o banco.

O teste no navegador passou pela mesa 5, pelo Caixa, pelo chamado do Garçom, por Bebidas, Pizzaiolos, Expedição e confirmação individual. A placa da mesa 5 carregou o SVG protegido. Os dois pedidos de teste permanecem na base de demonstração, entregues e sem pagamento. A distribuição do código não inclui esse banco.

## Estado atual

| Fase | Estado | Evidência |
| --- | --- | --- |
| 1. Diagnóstico | Concluída | `docs/AUDIT.md` registra arquitetura, riscos, testes e checkpoint. |
| 2. Pesquisa | Concluída | `docs/RESEARCH.md` reúne fontes verificáveis e decisões de UX, segurança e operação. |
| 3. Planejamento | Concluída | `docs/ROADMAP.md` registra V1–V5, marcos, dependências e limites de escopo. |
| 4. Fundação | Parcial | Autorização, idempotência, pricing e migrations existem; testes, checker estático e build estão aprovados. A demonstração usa MySQL em Docker. A homologação em ambiente de destino está pendente. |
| 5. Operação | Parcial | QR agora separa cardápio com garçom de pedido pelo celular; Caixa/Garçom recebem a comanda por mesa e a fila de itens para levar. O fluxo integrado foi validado no navegador com MySQL local. Falta homologar um turno com a equipe da pizzaria. |
| 6. Mobile | Parcial | A interface responsiva de garçom existe em `/garcom`; não há aplicativo Expo/React Native. |
| 7. Design | Parcial | `docs/DESIGN_SYSTEM.md` documenta os tokens e padrões; a consolidação total dos estilos legados continua pendente. |
| 8. Resiliência | Parcial | O rascunho do garçom é persistido em IndexedDB. Isso preserva o rascunho, mas não afirma envio de pedidos sem conexão, fila ou reconciliação. |
| 9. Qualidade | Parcial | 74 testes backend, checker estático e build frontend passam. Um cenário integrado local de pedido QR, Bar, Expedição e entrega foi aprovado; a cobertura E2E visual completa continua pendente. |
| 10. Entrega | Parcial | Documentação, build e revisão visual local foram concluídos; homologação integrada e critérios V1 ainda não estão completos. |

## Bloqueios atuais

- O banco antigo do projeto local pode ter credenciais diferentes das geradas em `ops/.env`; `npm run demo` cria um banco isolado na porta `3308` sem apagar esse volume.
- Não há histórico Git no pacote extraído: não é possível recuperar decisões de versões anteriores neste diretório.
- Integrações externas não têm credenciais/autorização e não devem ser simuladas como reais.

## Próximo marco técnico

Validar a leitura do QR em celular físico, impressão, transferência de comanda, fechamento do caixa, concorrência e retorno da conexão com a equipe da unidade.

## Documentos de acompanhamento

- `docs/AUDIT.md`: auditoria factual, riscos e checkpoint.
- `docs/ROADMAP.md`: escopo de V1 e limites das versões seguintes.
- `docs/RESEARCH.md`: fontes e decisões de produto verificáveis.
- `docs/DESIGN_SYSTEM.md`: tokens, componentes e regras de acessibilidade.
- `docs/TEST_REPORT.md`: resultados executados e matriz de validação restante.
- `docs/RODAR_LOCALMENTE.md`: instalação e diagnóstico local.

## Critério de comunicação

Nenhuma tela, documento ou apresentação deve chamar de concluído um item sem evidência de execução. Estados possíveis: concluído, parcial, pendente ou bloqueado.
