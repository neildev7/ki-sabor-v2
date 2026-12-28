# Testes e homologação

## Executados

| Verificação | Resultado |
| --- | --- |
| `node backend/scripts/check-migrations.js` | Aprovado. 50 tabelas e 50 restrições no verificador estrutural. |
| Testes unitários de tamanhos, canais, períodos, participantes e consumo | 14 aprovados com `node --test`. O teste de participantes simula armazenamento em memória. |
| `npm --prefix frontend run build` | Aprovado. Após separar rotas administrativas, o JavaScript principal passou de 471,73 para 318,40 kB sem compressão e de 138,70 para 99,53 kB gzip. Os módulos adicionais são carregados sob demanda. |
| MySQL 9.4 temporário | Migrações 001 a 027 e seed executados em bancos novos isolados. |
| `node --test tests/integration/operacao.mysql.test.js` | 4 aprovados. Catálogo, pedido misto, repetição, produção, expedição, entrega, pagamento em duas formas, fechamento, consumo, crédito, resgate e validade. Duas conexões criaram participantes simultaneamente. Agrupamento, separação e rotas de estoque e fidelidade foram verificados com banco real. |
| Playwright com Chrome | Páginas públicas e personalização até o carrinho em 360×800, 390×844, 768×1024, 1024×768, 1366×768 e 1920×1080. Sem rolagem horizontal nas páginas verificadas. |

O teste de navegador usa retirada habilitada no banco de teste. Não envia pagamentos nem pedidos reais. O teste reproduzível está em `frontend/test/public-ui.mjs`.

## Limitações e ocorrências

- Docker Desktop não respondeu ao comando `docker ps`. A homologação de banco usou o MySQL instalado no computador, com diretório e porta temporários.
- A primeira tentativa de navegação ao carrinho encontrou retirada desativada no banco de teste. A modalidade foi habilitada apenas nesse banco e a execução seguinte passou.
- Não foram executados testes de segurança, autenticação ou permissões. A avaliação de segurança exige responsável independente.
- Não foram homologados celulares físicos, impressão na PRINTID, integrações de entrega externas, emissão fiscal ou transações financeiras reais.
- O teste de interface não cobre todas as telas administrativas. Divisão em dois celulares físicos, cancelamentos sob concorrência e falhas prolongadas de rede ainda requerem homologação.
- Lighthouse e métricas de campo não foram medidos. O tamanho do build não substitui essas medições.

## Repetição

Prepare uma base MySQL **nova e exclusiva de teste** com as migrações e o seed. O teste de integração exige `DB_HOST=127.0.0.1` e um `DB_NAME` iniciado por `ki_sabor_test_`. Configure as demais variáveis no processo, sem alterar o arquivo de ambiente existente. O teste grava pedidos e movimentos na base indicada, portanto use uma base nova a cada execução.

Execute a partir de `backend` com `node --test tests/integration/operacao.mysql.test.js`. Para o teste de navegador, disponibilize o pacote Playwright e o Chromium no ambiente de teste. Defina `TEST_BASE_URL` se a porta for diferente de 5173 e execute `node frontend/test/public-ui.mjs` na raiz. `PLAYWRIGHT_MODULE` e `CHROME_PATH` permitem usar uma instalação externa.
