# Publicação do Escudo LGPD

Publicado em 19 de novembro de 2026.

- Endereço permanente de produção: https://escudo-lgpd.vercel.app
- Hospedagem: Vercel, plano Hobby da conta do responsável.
- Projeto: escudo-lgpd.
- Região configurada para a função: São Paulo, `gru1`.
- Runtime: Python 3.12, FastAPI e spaCy com `pt_core_news_sm` 3.8.0.
- Implantação verificada: `dpl_6XyPczsPBWSrgPxWGs88zwEQ6br5`.
- Estado retornado pela plataforma: READY, target production.

## Acesso para a equipe e o professor

Compartilhe o endereço de produção acima. Não é necessário entrar na Vercel, instalar dependências ou manter o computador de desenvolvimento ligado. A infraestrutura publica a interface e executa o modelo de português no servidor.

O método de regras mantém o conteúdo no navegador. O método híbrido envia o texto por HTTPS para o servidor da aplicação, onde é analisado em memória. A interface identifica o método selecionado e informa o envio ao servidor. Os arquivos não são gravados pela aplicação, e o relatório exportado não inclui os valores originais.

## Verificação executada

O acesso HTTPS sem cookies de autenticação retornou HTTP 200 no domínio permanente. `/api/health` confirmou `ner_available: true` e modelo 3.8.0. Os testes de navegador foram executados contra o endereço de produção, em uma sessão nova sem login.

Foram verificados análise por regras sem POST de documento, análise híbrida real, arquivos TXT e CSV, download do arquivo protegido, relatório sem valores originais, revisão do original, proteção contra execução de HTML da entrada, tratamento de erros, limpeza e tela móvel sem rolagem horizontal. As requisições da interface permaneceram na mesma origem. Os 13 testes do motor e os 7 testes da API também passaram antes da publicação, incluindo domínios configurados e Origin HTTPS atrás do proxy.

O envio foi inspecionado antes do deploy: somente código da aplicação, interface e configuração de execução foram incluídos. Ambiente Python local, dependências Node, arquivos de ambiente, documentos acadêmicos, relatórios de avaliação e logs foram excluídos.

## Manutenção

O vínculo da pasta local com a conta e o projeto está em `.vercel/project.json`, ignorado pelo controle de versão. Antes de atualizar, rode `vercel project inspect --non-interactive` e confira `escudo-lgpd` na conta correta. Atualizações de produção devem usar `vercel deploy --prod`, seguidas dos testes no endereço permanente. As instruções estão no README.

Os limites do protótipo permanecem: detecção automática pode omitir informações e gerar falsos alertas; endereços usam uma regra experimental; mascaramento não certifica anonimização ou conformidade integral com a LGPD.

## Atualização 0.2.0 — 19 de novembro de 2026

A implantação `dpl_BCxfUhQNNGirbQi59CEXvvt4eSr3` foi construída como produção sem atribuição imediata do domínio. A API hospedada confirmou a versão 0.2.0, o modelo de português e a detecção independente de nomes em células de CSV. Após essas verificações, a mesma implantação foi promovida para https://escudo-lgpd.vercel.app, sem reconstrução.

O endereço permanente foi verificado em sessão anônima: HTTP 200, modelo disponível e fluxo Chromium aprovado para revisão de ocorrências, trechos adicionais, desfazer alterações, paginação, exportação sem textos originais, CSV com várias linhas, cancelamento, recuperação da IA e layout móvel. Os 25 testes JavaScript e os 9 testes da API passaram antes da publicação. Os resultados do piloto acadêmico anterior foram preservados.

A busca por e-mails foi corrigida para não provocar retrocesso excessivo em textos de pontuação repetida. O processamento híbrido usa `nlp.pipe` com cada célula de CSV separada. A seção **Ajustar proteção antes de baixar** permite manter deliberadamente uma detecção visível ou adicionar correspondências exatas à proteção; os arquivos e as contagens são recalculados no navegador. Nenhum texto de revisão manual é incluído no relatório JSON.

A consulta aos logs de produção da nova implantação, filtrada por nível de erro no intervalo de 30 minutos após a verificação, retornou zero registros. Essa observação se limita ao intervalo consultado e não substitui monitoramento contínuo.

## Atualização 0.3.0 — 6 de dezembro de 2026

A implantação `dpl_BQkKPdVY79tGkPo8KW4hmFRJub8C` foi construída com os arquivos de execução que passaram nos testes locais. A Vercel promoveu essa implantação para o domínio permanente. A consulta pública a `/api/health` retornou HTTP 200, versão 0.3.0 e modelo 3.8.0 disponível. [Escudo LGPD em produção](https://escudo-lgpd.vercel.app)

Os 28 testes JavaScript e os 9 testes da API passaram localmente. O teste de navegador passou também em produção, em sessão sem login. Com dados fictícios, ele confirmou o mascaramento de agência, conta, chave Pix e código de segurança, o nome genérico do arquivo protegido e o relatório sem valores originais. Durante a análise e a exportação no perfil bancário, o navegador não realizou requisições HTTP.

## Atualização 0.3.1 — 6 de dezembro de 2026

A implantação `dpl_9H5cH1w8BNX1z4iobpCczmqxxEkR` apresenta **Geral** e **Bancário** no topo da tela inicial. O endereço com `?perfil=bancario` abre o perfil com o painel de campos e o exemplo bancário. A API pública confirmou a versão 0.3.1. [Abrir a tela bancária](https://escudo-lgpd.vercel.app/?perfil=bancario)

Foram verificados em produção a visibilidade do seletor na primeira tela, o acesso direto ao perfil no celular, a troca por teclado e o fluxo de análise e exportação com dados fictícios. Os 28 testes JavaScript e os 9 testes da API passaram localmente.

## Atualização 0.4.0 — 6 de dezembro de 2026

A implantação `dpl_5ZZycg8jsqhEbitiKbCXUhbTEsfW` apresenta a interface em branco e vermelho, com navegação no cabeçalho e botões de análise e limpeza junto ao formulário. A API e a folha de estilos no domínio público confirmaram a versão e a paleta. [Abrir o Escudo LGPD](https://escudo-lgpd.vercel.app)

O teste de navegador passou em produção com navegação por teclado, limpeza de rascunhos, seleção do perfil bancário, análise, revisão e downloads. Também foi verificado o encaixe da página em uma tela de 320 pixels. Os 28 testes JavaScript e 9 testes da API passaram localmente.

## Atualização 0.5.0 — 6 de dezembro de 2026

A implantação `dpl_23oMiPj3vmDf65wairxpx4vAKmKi` oferece prévia de CSV em tabela, páginas de linhas e colunas e filtros de revisão por categoria e prioridade. A versão pública foi confirmada pela API e pelo módulo da prévia. [Abrir o Escudo LGPD](https://escudo-lgpd.vercel.app/?perfil=bancario)

O roteiro de navegador passou em produção com dados fictícios. Ele confirmou a navegação entre células e ocorrências, o retorno à célula em outra página, os filtros combinados, a atualização da prévia após a revisão e os downloads. Também verificou o encaixe da tabela em telas de 320 pixels, com rolagem dentro da própria tabela, e a análise bancária sem requisições com o documento. Os 28 testes JavaScript e os 9 testes da API passaram localmente.

## Atualização 0.6.0 — 6 de dezembro de 2026

A implantação `dpl_D6KY8Y44KiU5Cv4oBhwiVmpWTf2y` permite proteger colunas pelo cabeçalho da prévia CSV. As células preenchidas das colunas selecionadas recebem o marcador `[CELULA_PROTEGIDA]` na prévia e no download. O exemplo bancário inclui a coluna fictícia `nome_titular`. [Abrir o perfil bancário](https://escudo-lgpd.vercel.app/?perfil=bancario)

O teste de navegador confirmou em produção a seleção entre páginas, o CSV baixado, o relatório e a restauração das escolhas individuais ao retirar a proteção da coluna. Os 30 testes JavaScript e os 9 testes da API passaram localmente.

## Atualização 0.7.0 — 6 de dezembro de 2026

A implantação `dpl_BcokuUSN4mVHLgyudRqBgWTaFpGA` oferece o modo **Comparar** na prévia de TXT e CSV. O original e o protegido aparecem lado a lado no computador e em sequência em telas estreitas. As tabelas do CSV compartilham a paginação. [Abrir o Escudo LGPD](https://escudo-lgpd.vercel.app/)

O teste de navegador passou em produção para a comparação, o alinhamento das linhas do CSV, a revisão e o download protegido. A cópia da versão protegida com a comparação aberta foi confirmada no navegador local. Os 30 testes JavaScript e os 9 testes da API passaram localmente.

## Atualização 0.8.0 — 6 de dezembro de 2026

A implantação `dpl_6gbo7vVs8PgqYZGn5gPSUKVVrp7E` apresenta a ação **Analisar e mascarar** e marcadores como `[MASCARADO:CPF]`. O site informa o teto de 2 MiB e os limites de linhas e células do CSV. [Abrir o Escudo LGPD](https://escudo-lgpd.vercel.app/)

Dois arquivos fictícios de 2.097.152 bytes foram processados no Chromium local. O CSV exportado conservou 6.250 linhas e 8 colunas, com 24.996 valores mascarados. O navegador rejeitou um arquivo de 2.097.153 bytes e uma entrada híbrida de 150.001 caracteres antes do envio. Os 31 testes JavaScript, os 9 testes da API e o roteiro do navegador em produção passaram. [Teste de capacidade](funcionamento-do-sistema.md#teste-de-capacidade)
