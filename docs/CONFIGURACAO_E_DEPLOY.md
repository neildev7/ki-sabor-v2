# Configuração e implantação

## Requisitos

- Node.js 24 e npm.
- MySQL compatível com a instalação ou Docker Desktop com Compose para o ambiente local.
- Windows com impressora instalada para a impressão direta de conferência na fila PRINTID.

## Desenvolvimento

Consulte [RODAR_LOCALMENTE](RODAR_LOCALMENTE.md). O comando `npm run dev` usa a configuração local de desenvolvimento e inicia o banco por Compose. Confira o destino do banco antes de executar. O script pode preparar configuração local quando ausente e sincronizar o cardápio de demonstração. Use somente uma instalação de desenvolvimento isolada.

Para instalar dependências em uma cópia de desenvolvimento, execute `npm ci` em `backend` e em `frontend`. O build do frontend é `npm --prefix frontend run build`.

## Variáveis relevantes

| Variável | Uso |
| --- | --- |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Destino do MySQL. Forneça os valores pelo ambiente da instalação. |
| `APP_ORIGIN`, `PORT` | Origem da aplicação e porta do backend. |
| `SESSION_SECRET`, `DATA_ENCRYPTION_KEY` | Configuração existente da aplicação. Preserve os valores da instalação. |
| `KS_PRINTER_NAME` | Nome da fila do Windows. O padrão do comprovante de conferência é PRINTID. |
| `NFCE_MODE`, `NFCE_FOCUS_TOKEN`, `NFCE_PROFILE_PATH` | Configuração fiscal condicionada à contratação e homologação. Consulte [NFCE](NFCE.md). |

Não inclua valores reais em documentos ou no repositório. Nenhum arquivo `.env` foi alterado nesta evolução.

## Banco e implantação

1. Identifique o banco de destino e obtenha autorização para a janela de manutenção.
2. Faça backup consistente do banco e dos arquivos enviados. Valide a restauração em uma instância separada antes de atualizar.
3. Verifique em homologação as migrações pendentes e os totais de pedidos, caixa e estoque.
4. Execute o processo de migração autorizado da instalação. A sequência inclui 022 a 027 quando ainda pendentes.
5. Verifique o fluxo completo e o retorno da impressora antes de liberar a operação.

Migrações MySQL podem confirmar alterações de estrutura antes do término de uma sequência. Em caso de falha, preserve o banco e examine o estado registrado pelo migrador. Planeje recuperação com backup validado. Não utilize comandos de reset em uma instalação com dados.

## Backup

Use a rotina de backup já aprovada pela empresa, com cópia consistente do MySQL e do diretório de uploads. Guarde o backup em local separado, com acesso restrito. Registre horário, versão das migrações e resultado do ensaio de restauração. O procedimento de restauração deve ser ensaiado em instância separada antes de qualquer intervenção na produção.

## Recursos novos

- Em **Gerência > Estoque**, cadastre ingredientes, unidade base e mínimo. Informe as fichas por produto e tamanho. Registre entradas e ajustes. Fichas ausentes não geram consumo e aparecem no aviso de cobertura.
- A baixa é registrada no fechamento do pedido. A quantidade é proporcional às fatias e arredondada a milésimos da unidade base após a soma. Saldos negativos são permitidos para não impedir o fechamento. A equipe deve reconciliá-los.
- Em **Gerência > Fidelidade**, inscreva clientes existentes, defina centavos por ponto, validade opcional e benefícios. Ative a geração de pontos somente após definir as regras da casa.
- Compras identificadas pelo telefone de cliente inscrito recebem pontos no fechamento. A equipe pode vincular créditos sem identificação após confirmar o comprador. O benefício deve ser entregue pela equipe antes do registro do resgate.
- A impressão direta depende do backend executado no Windows com a fila instalada. Em contêiner Linux, a impressão direta permanece indisponível. O comprovante de conferência é sem valor fiscal.

Nenhuma implantação ou emissão real foi realizada nesta etapa.
