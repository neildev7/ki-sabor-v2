# Referências técnicas e de mercado

Consulta em 29/11/2026. As páginas comerciais descrevem ofertas dos fornecedores. Não foi feita avaliação prática de contas contratadas ou comparação de desempenho.

## Mercado

| Fonte | Observação e decisão |
| --- | --- |
| [Goomer no salão](https://goomer.com.br/autoatendimento-salao) | Apresenta atendimento por QR e tablet. O Ki-Sabor mantém o fluxo de mesa e mostra a identificação da pessoa no momento de pedir. |
| [Saipos para restaurantes](https://saipos.com/sistema/restaurante) e [gestão](https://saipos.com/sistema/app-de-gestao) | Destaca filas operacionais e tempos por etapa. O painel usa horários registrados e mostra o número de amostras. |
| [Consumer](https://www.consumer.com.br/recursos) e [divisão de conta](https://consumer.com.br/sistema-para-restaurantes/) | Apresenta divisão e múltiplos pagamentos. A identificação por ID permite distinguir pessoas com o mesmo nome. |
| [Anota AI](https://anota.ai/ajuda/cardapio/) | O gestor diferencia categorias, disponibilidade e modelos de pizza. O cardápio do Ki-Sabor preserva sua identidade visual e a personalização existente. |
| [iFood para restaurantes](https://parceiros.ifood.com.br/restaurante/como-funciona/ferramentas) | Descreve acompanhamento de pedidos e indicadores. O painel separa a operação atual dos resultados por período. |

## Documentação técnica

| Fonte | Aplicação |
| --- | --- |
| [WCAG 2.2](https://www.w3.org/TR/WCAG22/) | Referência para títulos, estados anunciados e controles identificáveis. Não foi feita certificação de conformidade. |
| [React](https://react.dev/learn) | Componentes e limite de erro de renderização na interface. |
| [Playwright](https://playwright.dev/docs/intro) | Verificação de navegação e personalização em seis tamanhos de tela. |
| [Web Vitals](https://web.dev/articles/vitals) e [Lighthouse](https://developer.chrome.com/docs/lighthouse/overview) | Referências para medições futuras de desempenho. O tamanho do build foi registrado, sem afirmar resultados de campo. |
| [Node.js](https://nodejs.org/docs/latest/api/) | Testes com o executor nativo. A versão do projeto continua sendo Node 24. |
| [MySQL](https://dev.mysql.com/doc/) | Migrações, transações e consultas com dados reais de teste. |
| [Docker Compose](https://docs.docker.com/compose/) | Orquestração existente do ambiente local. A execução via Docker ficou pendente neste computador. |
| [Google Search Central](https://developers.google.com/search/docs) | Referência para conteúdo público indexável. Não houve medição de indexação. |

## Fiscal

- [SEFAZ-SP, NFC-e](https://portal.fazenda.sp.gov.br/servicos/nfce/) apresenta orientações e avisos para o estado.
- [Manual do DANFE NFC-e](https://www.nfe.fazenda.gov.br/PORTAL/exibirArquivo.aspx?AspxAutoDetectCookieSupport=1&conteudo=Dw3K4SSf2zg%3D) descreve a representação auxiliar e o QR.
- [Focus NFe, emissão NFC-e](https://doc.focusnfe.com.br/reference/emitir_nfce) documenta a referência única e o contrato do adaptador já existente.

O comprovante de conferência continua identificado como sem valor fiscal. O CNPJ da referência é usado no comprovante local. A emissão fiscal exige dados e homologação da empresa e do fornecedor.
