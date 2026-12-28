# Pendências para produção

| Prioridade | Pendência | Evidência e condição de conclusão |
| --- | --- | --- |
| Bloqueante | Inicialização Docker em produção | A migração do projeto isolado terminou com `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED`. Repetir a inicialização completa em ambiente de homologação depois da correção responsável. O MySQL e o build das imagens passaram. |
| Bloqueante | Revisão independente de segurança | Não realizada. Ver [Auditoria de segurança](AUDITORIA_SEGURANCA.md). |
| Alta | Pagamento parcial persistente | O valor inferior ao total foi recusado. A interface recebe o total com uma forma e o serviço aceita várias formas que somam o total. Definir e validar saldo pendente e fechamento com recebimentos sucessivos. |
| Alta | Falha e reconexão do banco | O teste de parada da instância local foi bloqueado pela política de execução automática. A recuperação da API após queda do MySQL não foi comprovada. |
| Alta | Estoque de produção | Cadastrar receitas, unidades e saldos reais. O bloqueio de saldo insuficiente foi validado no pagamento. Receitas ausentes não geram consumo e o bloqueio pode ocorrer após a entrega. Definir procedimento operacional para essa situação. |
| Alta | Dispositivos e rede reais | Os dois clientes foram emulados em navegador local. Validar leitura do QR impresso, HTTPS e acesso de celulares físicos na rede da pizzaria. |
| Alta | Impressão e fiscal | Impressão foi simulada na interface. Não foram testados PrintID, papel ou serviços fiscais externos. Nenhum documento fiscal real foi emitido. |
| Média | Alteração de pedido enviado | A interface testada permite cancelar pedidos elegíveis. Não foi demonstrada edição de itens já enviados. Confirmar o procedimento operacional desejado. |

Não houve deploy ou alteração do banco real. Nenhuma das pendências acima deve ser considerada resolvida apenas pelo sucesso dos testes locais.
