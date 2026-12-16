# Rodar a Ki Sabor localmente

## Pré-requisitos

- Node.js 24.
- Docker Desktop iniciado e saudável.
- Portas locais `3000`, `3308` e `5173` disponíveis para a demonstração.

O ambiente local usa React/Vite no frontend, Express no backend e MySQL em container isolado. Não use uma base de produção neste fluxo.

## Início rápido

Na raiz do projeto, execute:

```bash
npm run demo
```

`npm run demo` usa um banco Docker isolado próprio na porta `3308`, sem apagar ou alterar um banco local anterior. Use `npm run dev` somente quando quiser continuar usando o banco de desenvolvimento já existente na porta padrão `3307`.

O script prepara o ambiente local quando necessário, instala dependências ausentes, cria a configuração local sem expor segredos, inicia o MySQL isolado, executa migrations e seed, depois sobe os serviços. Mesmo na demonstração, uma mesa exige liberação da equipe. Para abrir a mesa no computador, entre como garçom, abra a comanda e clique em **Liberar celular** e depois em **Simular leitura neste computador**. Consulte o [roteiro de pedidos](PEDIDOS-V2.md).

| Serviço | Endereço local |
| --- | --- |
| Frontend | `http://localhost:5173` |
| API de desenvolvimento | `http://127.0.0.1:3000` |

O Vite encaminha chamadas `/api/*` do frontend para a API local. O script de desenvolvimento gera os segredos locais necessários e configura contas de demonstração; não use essas contas fora do desenvolvimento.

## Chaves e contas locais

Para a demonstração local, não é necessário cadastrar chaves de WhatsApp, fiscal, TEF, Stone, balança ou pagamento online. O comando de desenvolvimento cria valores aleatórios para os segredos internos e deixa as integrações externas desligadas.

Com o seed de demonstração ativo, os códigos abaixo usam o PIN local `123456`:

| Perfil | Código |
| --- | --- |
| Gerente | `gerente` |
| Garçom | `garcom` |
| Caixa dos salões e da frente, com bebidas e conferência | `caixa` |
| Cozinha | `cozinha` |
| Pizzaiolo | `pizzaiolo` |
| Somente bebidas, acesso antigo | `bar` |
| Somente conferência, acesso antigo | `expedicao` |
| Motoboy | `motoboy` |

Defina `DEMO_SEED_USERS=0` no arquivo local de ambiente se não quiser criar essas contas. Para uma implantação real, altere os domínios, gere novos segredos de sessão e criptografia e crie credenciais próprias; as integrações externas só devem receber chaves fornecidas e autorizadas pelo respectivo parceiro.

## Fluxo de demonstração

Veja também o [roteiro detalhado do salão](../frontend/README.md), com os perfis da equipe e os limites de uso do QR local.

1. Abra `http://localhost:5173`.
2. Use o cardápio de mesa para consulta ou acesse `/login` para entrar na área operacional.
3. Mantenha as janelas de terminal abertas durante a demonstração para acompanhar erros do backend e do frontend.
4. Consulte `docs/TEST_REPORT.md` para saber quais fluxos foram realmente homologados no ambiente atual.

Para a apresentação use `caixa` e escolha o posto. Bebidas e Conferência já fazem parte da tela. Use `garcom` para as mesas e `motoboy` para as entregas. Cada caixa abre e fecha o próprio turno. O comando opcional `npm run demo:rota` inclui dois exemplos já conferidos, gravados na base local. Consulte o [roteiro de demonstração](../frontend/README.md) antes de executar.

Na demonstração local, abra uma mesa, escolha **Pedir pelo celular**, adicione uma bebida e selecione **Levar agora** ou **Junto com a pizza**. O pedido aparece no Caixa e na estação do Garçom, e a fila de entrega permite confirmar cada item. Em produção, o padrão continua seguro: a gerência precisa habilitar explicitamente o pedido pelo celular e configurar a agenda operacional antes de ele ser aceito pela API.

## Encerrar

Use `Ctrl+C` no terminal onde `npm run demo` está sendo executado. Isso encerra frontend e backend e preserva o banco local.

Para parar também os containers do ambiente local:

```bash
npm run demo:down
```

## Reset do banco de desenvolvimento

> Atenção: o comando abaixo remove dados do banco local isolado. Não o use para atualizar uma instalação existente nem quando houver dados que precisam ser preservados.

```bash
npm run dev:reset-db
npm run dev
```

## Verificações úteis

```bash
npm --prefix backend test
npm --prefix backend run check
npm --prefix frontend run build
```

Os testes de integração dependem do Docker Desktop e do MySQL local disponíveis.

## Diagnóstico rápido

| Sintoma | Ação segura |
| --- | --- |
| O comando informa que Docker não está em execução | Abra o Docker Desktop, aguarde ficar pronto e rode `npm run dev` novamente. |
| A porta já está em uso | Encerre apenas o processo local conhecido que usa a porta e tente novamente. |
| O frontend abre, mas a API falha | Confira o terminal do backend e confirme que o MySQL local iniciou. |
| O banco local ficou inconsistente após experimento | Preserve qualquer dado necessário; só então use o reset de desenvolvimento. |
