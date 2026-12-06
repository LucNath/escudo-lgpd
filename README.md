# Escudo LGPD

Protótipo acadêmico do Grupo G para revisão e mascaramento de TXT e CSV. O documento original permanece intacto. A versão corrigida está em [docs/trabalho-revisado.md](docs/trabalho-revisado.md), com exportações PDF e DOCX na mesma pasta.

Sistema publicado: **https://escudo-lgpd.vercel.app**. O acesso de produção foi validado sem login, incluindo o modo híbrido com spaCy. Registro da publicação em [docs/publicacao.md](docs/publicacao.md).

Documentação de funcionamento: [docs/funcionamento-do-sistema.md](docs/funcionamento-do-sistema.md), com fluxo de uso, arquitetura, detecção, revisão manual, API, privacidade e limitações.

O roteiro reúne a demonstração e as respostas sobre anonimização e capacidade. [Roteiro de apresentação](docs/roteiro-de-apresentacao.md)

## Executar no Windows

Use Python 3.12 e Node.js 22 ou posterior. Clone o projeto, instale as dependências e inicie o servidor.

```powershell
git clone https://github.com/LucNath/escudo-lgpd.git
cd escudo-lgpd
.\instalar.ps1
npm.cmd ci
.\iniciar.ps1
```

Abra http://127.0.0.1:8000. Escolha **Geral** ou **Bancário** no topo, depois selecione um arquivo ou carregue o exemplo do perfil. No perfil geral, o método **Regras + IA em português** fica disponível quando o modelo carrega. Se scripts PowerShell estiverem bloqueados, use o comando abaixo.

```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --no-access-log
```

O script `.\instalar.ps1` prepara o ambiente Python e instala o modelo. As versões utilizadas estão em `requirements-lock.txt`.

## Comportamento

- Modo de regras: processamento no navegador; CPF, CNPJ numérico/alfanumérico, e-mail, telefone, Luhn e regra experimental de endereço.
- O **Perfil bancário** acrescenta agência, conta, chave Pix e código de segurança do cartão às regras locais. Usa o contexto dos rótulos no texto e dos cabeçalhos no CSV. Os downloads protegidos usam o nome genérico `documento-bancario-protegido.txt` ou `documento-bancario-protegido.csv`.
- Modo híbrido: mesmas regras, acrescidas de candidatos PER/LOC do spaCy `pt_core_news_sm` 3.8.0, processados no servidor da mesma origem da aplicação. Na publicação web, o texto é enviado por HTTPS e a interface informa esse processamento. A API retorna tipos e posições UTF-16, sem valores.
- CPF/CNPJ/cartão inválido com rótulo contextual também é protegido. Validade matemática não significa existência ou titularidade.
- O mascaramento integral substitui cada trecho selecionado por um marcador como `[MASCARADO:CPF]`. A cópia mantém o contexto do texto e a estrutura de linhas e colunas do CSV.
- Na seção **Ajustar proteção antes de baixar**, as detecções vêm marcadas por padrão. Desmarcar uma ocorrência mantém esse trecho visível e atualiza o arquivo, as contagens e o relatório. **Restaurar detecções** volta a proteger as sugestões automáticas.
- É possível adicionar até 25 trechos de até 256 caracteres para proteger todas as correspondências exatas, respeitando maiúsculas, acentos e espaços. Em CSV, a busca ocorre dentro de cada célula. O relatório registra somente as quantidades e categorias da revisão, sem exportar os textos adicionais.
- CSVs são analisados pelo spaCy como documentos separados por célula, em uma única requisição em lote. Nomes de linhas diferentes não são unidos pelo modelo.
- A análise em andamento pode ser cancelada: a espera e a requisição do navegador são interrompidas e respostas atrasadas não são aplicadas. Isso não garante interromper um processamento que o servidor já iniciou.
- O limite de entrada para TXT, CSV e texto é de 2 MiB (2.097.152 bytes em UTF-8). O modo híbrido aceita até 150 mil caracteres. [Limites e teste de capacidade](docs/funcionamento-do-sistema.md#9-api-e-limites-de-entrada)
- CSV respeita aspas, quebras em células, vírgula, ponto e vírgula e tabulação. A saída mantém células e delimitador, normaliza quebras de registros para CRLF e neutraliza fórmulas com apóstrofo. Não promete preservar os bytes originais.
- A prévia de CSV exibe uma tabela com cabeçalhos, páginas de linhas e colunas e células protegidas destacadas. Clique em uma célula sublinhada para abrir suas ocorrências na revisão. **Ver célula** faz o caminho de volta.
- A revisão pode ser filtrada por categoria, prioridade e célula. O download reúne a planilha inteira com as escolhas de proteção aplicadas. Em **Bancário**, o exemplo da aba de arquivos carrega um CSV fictício para experimentar o fluxo.
- Marque **Proteger** no cabeçalho de uma coluna do CSV para mascarar todas as células preenchidas abaixo dele. **Limpar colunas** remove a seleção e reaplica as escolhas de revisão por ocorrência e por trecho.
- **Comparar** abre o original e o protegido lado a lado para TXT e CSV. Em telas estreitas, as versões aparecem uma abaixo da outra. No CSV, as duas versões usam as mesmas páginas de linhas e colunas.
- Relatório JSON sem valores originais ou nome do arquivo. Posições de linha e coluna usam base 1 e referem-se às células do CSV.
- CSVs têm limite adicional de 10 mil linhas e 50 mil células para limitar uso de memória.
- Nenhum documento em banco, disco, histórico ou logs da aplicação. Sem analytics, armazenamento local ou fontes externas. Isso não implica apagamento forense de memória, swap ou dumps do sistema.
- A prioridade ajuda a organizar a revisão. A anonimização depende da avaliação do risco de reidentificação com os dados que permanecem visíveis. [Estudo técnico da ANPD sobre anonimização](https://www.gov.br/anpd/pt-br/centrais-de-conteudo/documentos-tecnicos-orientativos/estudo_tecnico_sobre_anonimizacao_de_dados_na_lgpd___analise_juridica.pdf#page=17)

## Validar e reproduzir

```powershell
npm.cmd test
.\.venv\Scripts\python.exe -m pytest -q
npm.cmd run evaluate
.\.venv\Scripts\python.exe scripts\export-docs.py
```

O experimento requer o servidor local iniciado. O corpus sintético anotado contém 50 documentos; o script cria `evaluation/corpus.json`, `evaluation/results.json` e `docs/resultados-piloto.md`. Ele usa exatamente o motor da interface. Resultados são de um piloto com templates repetidos e não devem ser generalizados para documentos reais. Metas e limitações estão no trabalho revisado.

Os testes de navegador usam Playwright (`npm.cmd install` e `npx.cmd playwright install chromium` em outro computador). Execute `node tests/browser.mjs` com o servidor iniciado. O roteiro cobre análise, comparação de TXT e CSV, proteção por coluna, paginação, revisão e downloads. A versão 0.8.0 possui 31 testes de JavaScript e 9 testes da API.

## Estrutura

`dist/`: interface estática e motor compartilhado JavaScript. `backend/`: serviço FastAPI/spaCy e arquivos estáticos. `tests/`: testes de detecção, API e navegador. `scripts/`: avaliação e exportação do documento. `docs/`: trabalho corrigido e evidências de execução. `evaluation/`: corpus e resultados sintéticos.

## Publicação na Vercel

A publicação utiliza o mesmo FastAPI local com spaCy, no runtime Python 3.12 da Vercel. O modelo é instalado durante a construção do pacote; a análise não depende de baixar modelos ou consultar serviços externos de IA em cada solicitação.

`pyproject.toml` declara o ponto de entrada `backend.main:app` e somente as dependências de execução. `vercel.json` configura a função em São Paulo e mantém os arquivos estáticos passando pelos mesmos cabeçalhos de privacidade. `.vercelignore` exclui ambiente local, dependências Node, testes, relatórios, documentos e logs do envio. `requirements-dev.txt` reúne as dependências adicionais para desenvolvimento.

Os domínios da publicação são obtidos de `VERCEL_URL`, `VERCEL_BRANCH_URL` e `VERCEL_PROJECT_PRODUCTION_URL`. Um domínio personalizado pode ser incluído em `ESCUDO_ALLOWED_HOSTS`, separado por vírgulas. A API aceita o Origin HTTPS do próprio domínio mesmo quando a plataforma termina TLS antes do servidor Python; outras origens continuam bloqueadas.

Para publicar ou atualizar, entre na conta, vincule o projeto correto e confira o vínculo antes do envio:

```powershell
npx.cmd vercel@66.4.0 login
npx.cmd vercel@66.4.0 link
npx.cmd vercel@66.4.0 project inspect --non-interactive
npx.cmd vercel@66.4.0 deploy --prod
```

Para validar um endereço publicado com os mesmos testes de navegador:

```powershell
$env:ESCUDO_TEST_URL = 'https://endereco-publicado.vercel.app'
node tests/browser.mjs
```

