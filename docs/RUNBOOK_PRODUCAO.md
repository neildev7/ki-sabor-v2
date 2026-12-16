# Runbook de produção — Ki-Sabor

## Bloqueio de go-live

O software não deve ser colocado em operação fiscal real enquanto o emissor NFC-e/NF-e da Ki-Sabor não estiver definido, integrado e homologado. A fila fiscal interna não é um emissor fiscal.

## Pré-requisitos

- Docker com Compose v2;
- domínio real apontando para o servidor;
- portas 80/443 disponíveis;
- arquivo de variáveis criado a partir de `ops/.env.production.example`, fora do repositório;
- Node 24 para comandos executados diretamente no host/CI;
- chave Google Routes quando delivery estiver ativo.

## Primeira instalação / atualização

1. Fazer backup antes de atualizar uma instalação existente: `./ops/backup.sh`.
2. Construir as imagens: `docker compose -f ops/compose.yml build --pull backend caddy`.
3. Executar `./ops/migrate-safe.sh`. O usuário migrator recebe DDL apenas durante esta etapa; um `trap` revoga os privilégios ao sair, inclusive em falha.
   Além disso, backend e manutenção dependem de uma execução bem-sucedida de `db-restrict`, evitando subir a operação se os privilégios temporários não puderem ser removidos.
4. Na primeira instalação, executar `docker compose -f ops/compose.yml run --rm seed`.
5. Subir a aplicação e a manutenção automática: `docker compose -f ops/compose.yml up -d backend maintenance caddy`. Os jobs `db-prepare`, `migrate` e `seed` usam o profile `admin` e não entram em um `docker compose up -d` comum; execute migrations somente por `migrate-safe.sh`.
6. Confirmar `/api/health/ready` e o checklist de go-live no painel do gerente.

Nunca execute migration `RUNNING` ou `FAILED` novamente às cegas. Investigue exatamente quais comandos DDL chegaram a ser aplicados e compare o schema real com a migration versionada. **Não altere o registro para `APPLIED` apenas para liberar o sistema.** Só marque `APPLIED` depois de provar que o schema corresponde integralmente à migration e que o checksum é o esperado. Se não houver essa certeza, mantenha a aplicação parada e prefira restaurar um backup conhecido e repetir o procedimento de forma controlada.

## Backup

`./ops/backup.sh` produz snapshot consistente de banco + fotos, hashes SHA-256 e fingerprints das chaves realmente necessárias aos dados cifrados. Durante o snapshot, entrada pública e backend são pausados por curto período.

## Restore

`./ops/restore.sh /caminho/do/backup/ki-sabor-...`

O restore verifica hashes e compatibilidade das chaves antes de tocar no banco. Também cria um backup pré-restore. Se banco, fotos ou readiness falharem, backend/Caddy permanecem parados para evitar operação sobre estado parcialmente restaurado.

## Rotação da chave de dados

1. Mover a chave atual para `DATA_ENCRYPTION_KEY_PREVIOUS` e configurar uma nova `DATA_ENCRYPTION_KEY`.
2. Parar escrita pública/backend.
3. Executar `docker compose -f ops/compose.yml run --rm --no-deps backend npm run reencrypt`.
4. Executar backup e restore de teste.
5. Somente quando `npm run key:requirements` não reportar fingerprint da chave anterior, removê-la da configuração.

## Gate de release

`./ops/release-gate.sh` destrói a stack de teste ao terminar e deve passar integralmente antes de um pacote ser classificado como release. Ele não substitui homologação fiscal, domínio/HTTPS real nem credenciais reais dos fornecedores.
