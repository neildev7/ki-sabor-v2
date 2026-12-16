# Hotfix — erro interno ao abrir gerência/cardápio

## O que foi corrigido

- O driver mysql2 pode entregar colunas MySQL `JSON` como objeto já convertido, mas certas rotas do frontend/backend chamavam `JSON.parse()` diretamente nesses valores. Isso causa `SyntaxError` e resposta 500 (`INTERNAL`) em telas que consultam a configuração operacional. Agora `parseDbJson` aceita string ou objeto sem fazer parse duas vezes.
- Abrangência: cardápio público, privacidade, criação de sessão de mesa, configuração da gerência, cotações de entrega, lista de verificação de lançamento e idempotência (respostas salvas).
- Erros 500 inesperados passam a registrar um `requestId` com contexto no console do backend. A resposta pública continua genérica para não revelar dados internos.
- Testes automatizados adicionados para JSON em texto, objeto, nulo e Buffer.

## Sobre as pizzas

O `backend/scripts/seed.js` original contém **78 pizzas**. O `npm run dev` só chama o seed depois de preparar o banco e executar migrations. Se `db-prepare` falha com `ERROR 1045`, nenhuma pizza será inserida nessa execução. Nenhuma das alterações do hotfix remove ou sobrescreve o script de seed.

## Como usar

1. Encerre o `npm run dev` (Ctrl+C).
2. Faça backup de qualquer dado local importante; mantenha seu arquivo `ops/.env` atual. Extraia os arquivos do hotfix numa pasta de projeto separada. Se estiver substituindo uma versão existente, **não substitua o `ops/.env` nem o volume MySQL** e preserve o arquivo de segredos da instalação.
3. Execute `npm run dev` na pasta do projeto.
4. Verifique as linhas `[dev] Sincronizando cardápio...` e `Seed não destrutivo concluído.`
5. Se o MySQL continuar rejeitando `root` com `ERROR 1045`, revise as credenciais/volume Docker. `npm run dev:reset-db` apaga o banco local de desenvolvimento e só deve ser usado se os dados puderem ser perdidos.
6. Se surgir novamente a mensagem genérica, abra o terminal do backend e procure `[api] Falha interna` com o requestId. Mande o endpoint, código HTTP e requestId (sem senhas/tokens) para diagnóstico.

### Limites

As alterações foram validadas por testes locais sem MySQL/Docker neste ambiente. A causa exata da mensagem no computador do usuário não pode ser afirmada sem a rota que falhou e os logs dessa execução.
