# Ki Sabor Lorena | Segurança da V1

> Registro histórico da V1. A atualização de pedidos retirou o seletor de mesas também na demonstração e passou a exigir confirmação presencial. Consulte o [roteiro atualizado](PEDIDOS-V2.md).

**15 de dezembro de 2026. Versão para demonstração com dados fictícios.**

## Como apresentar

Com Node.js 24 e Docker Desktop, rode `npm run demo` na raiz. Abra a [apresentação](http://localhost:5173/solucoes), o [salão](http://localhost:5173/) ou a [entrada da equipe](http://localhost:5173/login) no mesmo computador. O servidor de desenvolvimento fica restrito ao computador local.

Use perfis de navegador separados para demonstrar caixa e garçom simultaneamente. Abas do mesmo perfil compartilham a sessão. Após o encerramento do turno, use **Sair** antes de entregar o aparelho ao próximo funcionário. As contas de teste e o seletor de mesas pertencem à demonstração. Não insira dados reais de clientes, documentos ou dados bancários.

## Proteções e limites

| Área | O que mudou |
| --- | --- |
| Equipe | Limites de tentativas por endereço e conta, limite de verificações de PIN simultâneas e registro de entrada e saída. O cadastro em produção recusa sequências simples e blocos repetidos. Contas anteriores precisam de revisão individual. |
| Sessões | Cookie de produção restrito ao host, HTTPS, HttpOnly e SameSite Strict. Validade máxima de 12 horas. Inatividade de 1 hora para gerência e caixa e 8 horas para os demais perfis. Atualizações automáticas da tela, sozinhas, não renovam a sessão. |
| Aparelhos compartilhados | A interface avisa outras abas quando a sessão muda e confere a identidade do operador ao repetir uma solicitação. Rascunhos do garçom são separados por usuário. |
| Mesa | O QR é retirado do endereço ao abrir. A sessão dura até 4 horas e é revogada após liquidar ou cancelar o último pedido do grupo. A visita anterior perde acesso à conta e à chamada. Na instalação de produção, o número da mesa sozinho não abre uma sessão. |
| Caixas | O servidor valida o posto escolhido e separa mesas, chamadas, entregas, comprovantes e fechamento. Um funcionário com perfil de caixa pode escolher outro posto. O filtro de posto não vincula a pessoa a um caixa específico. |
| API e dados | Verificação de origem, proteção CSRF nas alterações da equipe, limites de requisições e tamanhos, cabeçalhos contra armazenamento e incorporação de páginas, erros públicos reduzidos e validação de dados cifrados. |
| Implantação | Aplicação e manutenção com sistema de arquivos somente leitura, limites de processos e sem capacidades Linux adicionais. O proxy fica em rede separada do banco. Ao final da migração, o usuário de migração perde os privilégios sobre os dados. |
| Distribuição | Arquivos de ambiente ativos, acessos, uploads locais, backups e diretórios de trabalho ficam fora do pacote. Gere segredos exclusivos para cada ambiente e mantenha as chaves de recuperação sob guarda separada. |

A referência para sessões foi a [orientação da OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html). Os controles de acesso seguem os princípios descritos pela [OWASP sobre autorização](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html). Para a API, consulte também as [recomendações do Express](https://expressjs.com/en/advanced/best-practice-security/).

## Evidências desta revisão

- `npm test` passou em 94 testes de backend e 4 de sessão no frontend. O build e os verificadores de código, migrações, contratos, frontend e operação passaram. O verificador relacionou 56 caminhos usados pela interface a uma API com 93 rotas. Essa contagem não representa cobertura completa.
- `npm run test:service` executou um fluxo de ponta a ponta com dados de teste em MySQL separado, na porta local 3317. O comando requer os pacotes já instalados, Docker e o ambiente local padrão. Preserva o volume de testes e desliga esse banco ao terminar.
- Nos salões de baixo e de cima, foram conferidos chamada, pedido pelo cliente ou assistido, reenvio, preparo, entrega da bebida, conferência, liberação, serviço de 10% opcional, pagamento, comprovante e encerramento da sessão da mesa. Ambos os turnos fecharam sem diferença. Foram recusados pagamento no posto errado e emissão fiscal sem configuração.
- No caixa da frente foram conferidos o acesso ao turno, a consulta de comprovantes e a separação das mesas. Este ensaio não realizou uma entrega em via pública.
- Na tela de 390 × 844 do navegador, a mesa selecionada foi preservada ao alternar entre as duas formas de atendimento. O cardápio do celular abriu sem rolagem horizontal. O modo com garçom exibiu a chamada da equipe.
- O [npm audit](https://docs.npmjs.com/cli/v11/commands/npm-audit/) retornou zero alertas conhecidos nos dois projetos após as atualizações. O resultado corresponde às versões e à data da revisão.
- As configurações do Compose e do Caddy passaram na validação. A extensão fiscal foi conferida somente quanto à estrutura, com um caminho de exemplo e sem ativar o emissor.

## Antes de operar com clientes reais

1. Preparar ambiente e banco de produção separados. Definir domínio HTTPS, chaves próprias, contas individuais e privilégios por função. Desativar as contas de teste, renovar os QR e conferir a instalação na rede da pizzaria. Um QR estático copiado pode iniciar uma nova visita enquanto estiver válido. Substitua o código se houver suspeita de cópia.
2. Fazer backup protegido e restaurá-lo em ambiente isolado. Validar dados e recuperação das chaves. Configurar monitoramento e revisar os acessos aos registros. Os limitadores atuais usam a memória de cada processo. Para várias instâncias, compartilhar os contadores.
3. Executar a validação completa de implantação no servidor de destino e repetir os fluxos em aparelhos reais. Verificar impressão em bobinas de 58 e 80 mm, credenciais fiscais, emissão autorizada, pagamentos e provedores de rota em ambientes apropriados.
4. Solicitar avaliação de segurança independente antes de armazenar dados reais. Esta revisão de código, configuração e testes locais não certifica ausência de falhas.

Consulte o [roteiro de produção](RUNBOOK_PRODUCAO.md) e as [pendências fiscais](NFCE.md). A apresentação pela internet depende da disponibilidade do provedor e do computador ligado. Use os [túneis temporários da Cloudflare](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/trycloudflare/) ou um [endereço temporário do localhost.run](https://localhost.run/docs/faq/) somente com dados de demonstração. O endereço gratuito pode mudar antes do fim da apresentação. A API da demonstração pública exige uma data de expiração em até 24 horas.
