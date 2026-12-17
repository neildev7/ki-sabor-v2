# Ki Sabor Lorena | Pedidos pelo site e no salão

**Para retomar em outro Codex, leia o [guia de continuidade](CONTINUE-AQUI.md).** Ele reúne as decisões, os testes da entrega, os arquivos principais e as pendências de implantação.

A [entrada de pedidos](http://localhost:5173/) oferece retirada, consumo na pizzaria e delivery. Para fazer uma demonstração no mesmo computador, use Node.js 24, Docker Desktop e `npm run demo`. Abra a [equipe](http://localhost:5173/login) em outra aba.

O cliente monta uma seleção para comer na pizzaria e pode guardá-la por 30 minutos. No salão, o garçom ou o caixa abre a comanda, escolhe **Liberar celular** e apresenta o QR de uso único. A opção **Simular leitura neste computador** existe no modo local. Uma leitura por si só não envia um pedido.

Veja o [roteiro completo e a arquitetura dos pedidos](docs/PEDIDOS-V2.md), as [contas de demonstração](docs/RODAR_LOCALMENTE.md) e a [apresentação do sistema](http://localhost:5173/solucoes). A seção abaixo registra a entrega anterior.

## Estrutura do repositório

| Pasta | Responsabilidade |
| --- | --- |
| [backend/](backend/) | API, regras de pedidos, caixa, produção, fila do WhatsApp e conexão com o MySQL |
| [frontend/](frontend/) | Site do cliente e interfaces da equipe |
| [database/](database/) | Migrações SQL versionadas do MySQL |
| [ai/](ai/) | Interpretação estruturada dos pedidos com a OpenAI |
| [docs/](docs/) | Guias de uso, testes, configuração e implantação |

Os arquivos de Docker e implantação ficam em `ops/`. Os comandos de desenvolvimento e teste ficam em `scripts/`.

### Idioma do código

Use português do Brasil em funções internas, variáveis, comentários e mensagens de manutenção. Use identificadores sem acentos. Nomes exportados já usados por outros módulos podem aparecer como aliases nos imports e exports. Campos JSON, rotas da API, variáveis de ambiente, tabelas, migrações existentes e nomes exigidos pelas bibliotecas seguem seus contratos originais.

## Histórico da V1 | Ki Sabor Lorena

Versão de 15 de dezembro de 2026 para apresentação local. A interface do cliente começa no QR da mesa. Os caixas dos dois salões trabalham com os garçons. O caixa da frente cuida das retiradas e dos motoboys. Cada caixa abre e fecha o próprio turno.

Com o Docker Desktop em execução e Node.js 24 instalado, rode `npm run demo` nesta pasta. Abra o [salão](http://localhost:5173/), a [equipe](http://localhost:5173/login) ou a [apresentação](http://localhost:5173/solucoes).

- [Segurança da V1, testes e limites de uso](docs/SEGURANCA-V1.md)
- [Roteiro de apresentação e uso dos três postos](frontend/README.md)
- [Comprovantes de 58 e 80 mm e integração fiscal](docs/NFCE.md)
- [Contas e configuração local](docs/RODAR_LOCALMENTE.md)
- [Resultados e limites da validação](frontend/README.md#validação-final)

O comando opcional `npm run demo:rota` gera dois pedidos fictícios para o caixa da frente. Os pedidos da demonstração ficam gravados no MySQL local. Para atualizar esta pasta, preserve o ambiente local e o volume do banco. Não use o comando de redefinição como atualização.

## Histórico técnico

Os textos abaixo descrevem as versões anteriores do código e o ambiente de desenvolvimento. Para demonstrar a V1, use o roteiro acima.

### Atualização V9 | hotfix dashboard e clientes

Corrige o erro MySQL 1055 (`ONLY_FULL_GROUP_BY`) no dashboard e adiciona uma migração não destrutiva para reparar a ausência da tabela `customers` (erro 1146). **Preserve `ops/.env` e o volume do MySQL; não execute `dev:reset-db`**. Veja [`docs/HOTFIX_DASHBOARD_CLIENTES_V9.md`](docs/HOTFIX_DASHBOARD_CLIENTES_V9.md).

---

### Ki Sabor V9 | operação por estações e pedidos personalizados

Evolução da V8 com **gerência e dashboard exclusivos do gerente**, **caixa separado**, **KDS independente para cozinha e pizzaiolo**, configurador de pizza com **1 a 4 sabores**, fatias por sabor, bordas opcionais e preço calculado pelo sabor mais caro. Gerência centraliza as entregas reais e a simulação visual de motoboys em Lorena/SP.

O cardápio original no seed foi preservado. O manifesto e ícones preparam a interface para uso como aplicativo web instalável, mas ainda **não** existe APK, instalador Windows ou modo offline.

**Leia primeiro [`docs/RETRABALHO_V9.md`](docs/RETRABALHO_V9.md)**: permissões, páginas, nova migration, regras de preço, instalação e testes pendentes. O ZIP completo pode ser colocado sobre a V8 depois de backup; **mantenha `ops/.env` e o banco de dados**, não use `dev:reset-db` como atualização.

---

### Ki Sabor V8 | painel profissional e operação

Versão completa de continuação da V7 Hotfix, com frontend administrativo redesenhado, fotos ilustrativas locais, cardápio original preservado e simulação visual de motoboys em Lorena/SP.

Leia **`docs/REDESIGN_FRONTEND_V8.md`** para diferenças, limitações, rotas, testes e instruções de atualização. Esta versão mantém o backend e as migrações do pacote anterior. O mapa fictício não representa GPS real.

> O ZIP foi preparado para **sobrepor os arquivos da última V7 Hotfix**, sem incluir `.env`, senhas, banco de dados ou dependências instaladas. Faça backup antes de atualizar. O projeto ainda exige testes integrados completos antes de uso em produção.

---

### Ki-Sabor

Versão integrada com o frontend original da Ki-Sabor e backend de produção.

## Desenvolvimento local: um comando

Pré-requisitos: Node.js 24 e Docker Desktop aberto.

Na raiz do projeto:

```bash
npm run dev
```

O comando faz automaticamente:

- cria `ops/.env` local com segredos aleatórios se ele ainda não existir;
- instala dependências de `backend/` e `frontend/` se necessário;
- sobe um MySQL Docker isolado para desenvolvimento;
- executa preparação, migrations e seed;
- sincroniza as 78 pizzas do cardápio fotografado;
- inicia o backend em `http://127.0.0.1:3000`;
- inicia o frontend Vite em `http://localhost:5173`;
- configura o proxy `/api` do Vite para o backend;
- habilita o seletor local de mesas somente no modo development.

Abra `http://localhost:5173`.

O usuário gerente local padrão do seed é `gerente` e o PIN local é `123456`. Troque isso antes de qualquer uso real.

### Encerrar

`Ctrl+C` encerra frontend e backend, preservando o MySQL local.

Para desligar também os containers locais:

```bash
npm run dev:down
```

### Resetar apenas o banco local de desenvolvimento

Isso APAGA os dados do banco local isolado de desenvolvimento:

```bash
npm run dev:reset-db
```

Depois rode `npm run dev` novamente.

## Produção

O fluxo de produção continua separado em `ops/` e não usa o modo local do Vite. Consulte `docs/RUNBOOK_PRODUCAO.md`.


## Continuação da V7 | novas telas e correções

Esta versão inclui `/novo-pedido` (pedidos internos do caixa), `/clientes` (cadastro e histórico dos clientes), novos controles de caixa, gestão de produtos pela gerência e filtros de período no dashboard. A migration de clientes é `database/migrations/009_customers.sql`.

Consulte **`docs/ALTERACOES_V7_CONTINUACAO.md`** para as funcionalidades implementadas, testes executados e pendências que impedem homologação de produção. Não use a base de produção para testar o comando de desenvolvimento.

## Hotfix do cardápio e erro interno

Esta versão inclui a correção do parse de colunas MySQL JSON nas rotas de cardápio, gerência, entrega e idempotência. Também registra erros internos (com requestId) no terminal do backend para diagnóstico. Consulte `docs/HOTFIX_ERRO_INTERNO.md`.

## Qualidade e WhatsApp

- [Checklist de 50 verificações aplicado ao Ki Sabor](docs/QUALIDADE-50.md)
- [Pedidos pelo WhatsApp em Lorena e Canas](docs/WHATSAPP.md)
