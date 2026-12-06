# Escudo LGPD — Documentação de funcionamento

**Versão documentada** 0.8.0  
**Data** 6 de dezembro de 2026  
**Projeto:** Ciberproteção — Grupo G  
**Endereço do sistema:** [escudo-lgpd.vercel.app](https://escudo-lgpd.vercel.app)

Este documento explica o uso e a implementação do Escudo LGPD, com base no código da versão indicada. É destinado aos integrantes da equipe, ao professor e a quem precisar compreender ou dar manutenção ao projeto.

## 1. Finalidade

O Escudo LGPD auxilia na revisão de textos e planilhas antes do compartilhamento. Ele procura possíveis informações pessoais, substitui os trechos identificados por marcadores e permite conferir o resultado antes do download.

O usuário pode revisar as detecções automáticas, manter deliberadamente uma informação visível ou acrescentar a proteção de um trecho que não foi identificado. Ao final, obtém um arquivo protegido e, se desejar, um relatório JSON com contagens e informações sobre o processamento.

O sistema é um protótipo acadêmico que apoia a anonimização pelo mascaramento de valores. A revisão humana precisa avaliar omissões e combinações de dados visíveis que possam identificar alguém. [Estudo técnico da ANPD sobre anonimização](https://www.gov.br/anpd/pt-br/centrais-de-conteudo/documentos-tecnicos-orientativos/estudo_tecnico_sobre_anonimizacao_de_dados_na_lgpd___analise_juridica.pdf#page=17)

## 2. Fluxo de uso

1. **Escolher o perfil.** Selecione **Geral** ou **Bancário** no topo da página. No perfil geral, escolha **Regras e validação** ou **Regras + IA em português** quando o modelo estiver disponível. [Abrir o perfil bancário](https://escudo-lgpd.vercel.app/?perfil=bancario)
2. **Adicionar conteúdo.** Selecione ou arraste um TXT ou CSV em **Selecionar arquivo**, ou use **Colar texto**. No perfil **Bancário**, **Usar exemplo bancário** carrega um CSV na aba de arquivos ou um texto na aba de texto. No perfil **Geral**, use **Usar exemplo fictício**.
3. **Definir a proteção de CNPJ.** A opção **Incluir proteção de CNPJ** vem marcada. Chaves Pix que contêm CNPJ são protegidas pelo contexto do campo, independentemente dessa opção.
4. **Analisar.** Clique em **Analisar e mascarar** para abrir a prévia protegida e consultar as contagens e o tempo da análise.
5. **Revisar.** Use **Comparar** para ver **Original** e **Protegido** juntos. Abra **Ajustar proteção antes de baixar** para conferir ocorrências e adicionar trechos à proteção.
6. **Exportar.** Use **Baixar arquivo protegido**, **Baixar relatório JSON** ou **Copiar protegido**. A cópia e o arquivo usam a versão protegida disponível na revisão.
7. **Limpar o documento.** Use **Limpar conteúdo**, ao lado de **Analisar e mascarar**, para encerrar a revisão e limpar os valores da interface. O botão também fica disponível para descartar um rascunho antes da análise.

Durante a análise, **Cancelar análise** interrompe a espera e a requisição do navegador. Respostas atrasadas não são aplicadas à interface. Um processamento que já começou no servidor pode continuar até terminar.

## 3. Métodos de detecção

### 3.1. Regras e validação

Este é o método selecionado inicialmente. A análise do conteúdo ocorre no navegador, usando JavaScript e expressões regulares, sem enviar o texto à API de entidades.

| Categoria | Como é identificada | Limitação relevante |
| --- | --- | --- |
| CPF | Padrões numéricos, com ou sem pontuação, e cálculo dos dígitos verificadores | A validação não consulta a situação cadastral nem comprova titularidade. |
| CNPJ | Padrões numéricos ou alfanuméricos e cálculo dos dígitos verificadores | A proteção depende da opção de CNPJ estar ativada. |
| E-mail | Padrão textual de endereço de e-mail | Não há verificação de existência da conta. |
| Telefone | Padrões compatíveis com telefones brasileiros, com apoio da formatação e do contexto | A cobertura de formatos é limitada e não há consulta à operadora. |
| Cartão | Sequências de 13 a 19 dígitos, com verificação de Luhn | Consistência matemática não comprova emissão, existência ou atividade do cartão. |
| Endereço | Regra experimental para alguns logradouros, com vírgula e número, como `Rua das Flores, 123` | Endereços informais, variações de escrita e complementos podem não ser reconhecidos integralmente. |

**Validar e proteger são decisões diferentes.** Um CPF, CNPJ ou cartão que falha na verificação matemática também pode ser protegido quando o contexto próximo indica aquela categoria. Por exemplo, um número inválido após `CPF:` pode ser mascarado. No CSV, o cabeçalho da coluna também fornece contexto para essa decisão.

As buscas utilizam padrões e limites de comprimento para reduzir o custo de processamento de entradas extensas, incluindo sequências repetidas de pontuação.

### 3.2. Regras + IA em português

O método híbrido mantém as mesmas regras e acrescenta reconhecimento de entidades nomeadas, conhecido como NER, com a biblioteca **spaCy** e o modelo **`pt_core_news_sm` 3.8.0**.

O conteúdo textual é enviado ao servidor da aplicação. Na publicação web, essa comunicação usa HTTPS e a mesma origem do site. O modelo executa na instância Python do servidor; as regras, a revisão e a montagem do arquivo protegido continuam no navegador.

| Categoria do modelo | Tratamento no sistema |
| --- | --- |
| `PER` | Convertida em `PESSOA`, como candidato a nome de pessoa. |
| `LOC` | Convertida em `LOCALIDADE`, como candidato a localidade. |
| `ORG` e `MISC` | Não são utilizadas para mascaramento automático nesta versão. |

O servidor devolve categorias e posições dos trechos, sem repetir os valores originais na resposta. O navegador combina essas posições com as detecções das regras.

**Uma localidade não equivale a um endereço postal completo.** A identificação de endereços continua dependendo da regra experimental. O modelo pode gerar falsos alertas ou deixar nomes e localidades sem identificação.

### 3.3. Perfil bancário

O perfil **Bancário** aplica as regras gerais e reconhece campos bancários. O navegador analisa, mascara e exporta o conteúdo sem enviá-lo à API. O painel **Campos bancários** mostra exemplos de cabeçalhos. Use os rótulos abaixo em texto ou os cabeçalhos em CSV para indicar o tipo de cada valor.

| Campo | Exemplo fictício em texto | Exemplos de cabeçalhos CSV |
| --- | --- | --- |
| Agência | `Agência: 0001-0` | `agencia`, `Código da agência` |
| Conta | `Conta corrente: 000123-4` | `conta`, `conta_corrente`, `conta_poupanca` |
| Chave Pix | `Chave Pix (e-mail): pagamentos@example.com` | `chave_pix`, `chave_pix_evp` |
| Código de segurança do cartão | `CVV: 000` | `cvv`, `cvc`, `codigo_de_seguranca_do_cartao` |

O mascaramento conserva os rótulos e substitui os valores reconhecidos por inteiro, incluindo o dígito de agência ou conta quando encontrado. Para chaves Pix, a regra procura CPF, CNPJ, e-mail, celular brasileiro e chaves aleatórias com formato UUID. O sistema usa contexto e formato para decidir o que mascarar. [Banco Central do Brasil — formatos das chaves Pix](https://bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf#page=9)

A regra de código de segurança exige um rótulo como `CVV` ou `CVC` e um valor de três ou quatro dígitos. Para campos sem rótulo, formatos diferentes e nomes de clientes, confira o resultado e adicione trechos pela revisão manual. [PCI Security Standards Council — códigos de verificação de cartão](https://www.pcisecuritystandards.org/faqs/1280/)

## 4. Arquitetura e distribuição do processamento

```mermaid
flowchart LR
    subgraph Navegador
        Entrada[TXT, CSV ou texto] --> Regras[Regras e validacoes]
        Regras --> Revisao[Mascaramento e revisao]
        Revisao --> Saida[Arquivo protegido e relatorio]
    end
    subgraph ServidorPython[Servidor Python]
        API[API FastAPI] --> Modelo[spaCy em portugues]
        Modelo --> API
    end
    Entrada -->|Modo hibrido: conteudo textual| API
    API -->|Categorias e posicoes| Revisao
```

O motor JavaScript é compartilhado entre a interface e os testes executados em Node.js. A API Python concentra o reconhecimento de entidades. Não há banco de dados de documentos nem histórico persistente de análises implementado.

Na hospedagem Vercel, a interface e a API são disponibilizadas pelo mesmo projeto, com Python 3.12 e região configurada como São Paulo (`gru1`). O modelo de português é instalado durante a preparação da aplicação. A rotina de análise não consulta um serviço externo de IA.

### Principais arquivos

| Arquivo ou pasta | Responsabilidade |
| --- | --- |
| [`dist/index.html`](../dist/index.html) | Estrutura da interface e controles de uso. |
| [`dist/app.js`](../dist/app.js) | Interações, estado da análise, revisão, cancelamento e downloads. |
| [`dist/core.js`](../dist/core.js) | Regras, validadores, leitura de CSV, união de intervalos, mascaramento e relatório. |
| [`dist/csv-preview.js`](../dist/csv-preview.js) | Prévia de CSV em tabela, proteção por coluna e navegação entre as células. |
| [`dist/banking.js`](../dist/banking.js) | Detecção de campos bancários por rótulos e cabeçalhos. |
| [`dist/service.js`](../dist/service.js) | Comunicação com a API, tempo limite e tratamento de respostas de erro. |
| [`dist/style.css`](../dist/style.css) e [`dist/review.css`](../dist/review.css) | Aparência, responsividade e apresentação da revisão. |
| [`backend/main.py`](../backend/main.py) | API FastAPI, carregamento do modelo, análise em lote e cabeçalhos de resposta. |
| [`tests/`](../tests/) | Testes do motor, da API e do fluxo no navegador. |
| [`scripts/`](../scripts/) | Avaliação do piloto e exportação do trabalho acadêmico. |
| [`pyproject.toml`](../pyproject.toml) e [`vercel.json`](../vercel.json) | Dependências de execução, ponto de entrada e configuração da hospedagem. |

## 5. Tratamento de arquivos CSV

O CSV é interpretado por células, em vez de ser tratado como um único texto. O sistema identifica vírgula, ponto e vírgula ou tabulação na primeira linha, desconsiderando separadores que estejam dentro de aspas.

O leitor considera células entre aspas, aspas duplicadas, células vazias e quebras de linha internas. Linhas com quantidades diferentes de colunas e aspas sem fechamento geram mensagens de erro.

A primeira linha fornece os cabeçalhos usados como contexto pelas regras. Ela também é analisada e permanece no arquivo de saída. O sistema não converte os valores das células em números, preservando sequências textuais com zeros à esquerda.

No método híbrido, cada célula é enviada como um texto separado em uma requisição em lote. O servidor usa `nlp.pipe` para processar esses textos sem juntar nomes de células ou linhas diferentes. O navegador associa as posições devolvidas à célula correspondente.

Na exportação, as linhas e colunas são reconstruídas, o delimitador identificado é mantido e as aspas necessárias são reaplicadas. As quebras entre registros são normalizadas para CRLF. Células que poderiam ser interpretadas como fórmulas ao abrir a planilha recebem um apóstrofo de proteção. O download CSV inclui um marcador de codificação UTF-8, chamado BOM.

A prévia mostra o CSV em tabela. A linha 1 corresponde ao cabeçalho e as demais linhas conservam sua posição no arquivo. Em planilhas grandes, use os controles de linhas e colunas para mudar a página. **Protegido** mostra os valores com o mascaramento e a neutralização de fórmulas aplicados. **Original** exibe os valores carregados nesta sessão.

Em **Comparar**, as tabelas usam a mesma página. Nas telas de computador, as linhas ficam alinhadas e a rolagem acompanha os dois lados. A seleção de colunas e a revisão atualizam a versão protegida durante a comparação. Em telas estreitas, as versões são exibidas em sequência.

Em **Proteção por coluna**, marque **Proteger** abaixo do nome da coluna. As células preenchidas nas linhas de dados recebem o marcador `[CELULA_MASCARADA]`. Cada coluna é identificada por sua posição, inclusive quando o CSV tem cabeçalhos repetidos. A seleção vale para todas as páginas e para o arquivo protegido.

Essa reconstrução preserva a estrutura dos dados, mas não garante identidade byte a byte com o arquivo original.

## 6. Mascaramento e prioridade de revisão

Cada intervalo protegido recebe um marcador de categoria na cópia. Por exemplo, `[MASCARADO:CPF]` ocupa o lugar do valor e conserva o rótulo ao redor no TXT ou a posição da célula no CSV.

| Categoria | Marcador |
| --- | --- |
| CPF | `[MASCARADO:CPF]` |
| CNPJ | `[MASCARADO:CNPJ]` |
| E-mail | `[MASCARADO:EMAIL]` |
| Telefone | `[MASCARADO:TELEFONE]` |
| Cartão | `[MASCARADO:CARTAO]` |
| Agência | `[MASCARADO:AGENCIA]` |
| Conta | `[MASCARADO:CONTA]` |
| Chave Pix | `[MASCARADO:CHAVE_PIX]` |
| Código de segurança do cartão | `[MASCARADO:CVV]` |
| Pessoa | `[MASCARADO:PESSOA]` |
| Endereço | `[MASCARADO:ENDERECO]` |
| Localidade | `[MASCARADO:LOCALIDADE]` |
| Trecho adicionado na revisão | `[MASCARADO:MANUAL]` |
| Célula coberta pela proteção por coluna | `[CELULA_MASCARADA]` |

Quando detecções se sobrepõem, o sistema protege a união dos intervalos. Isso evita deixar visível o final de um trecho já reconhecido. A proteção por coluna prevalece na escolha do marcador, seguida da marcação manual. A maior prioridade de revisão presente na união é preservada.

| Categoria | Prioridade operacional |
| --- | --- |
| CPF, cartão, agência, conta, chave Pix e código de segurança do cartão | Alta. |
| E-mail, telefone, pessoa, endereço, localidade, trecho manual e proteção por coluna | Moderada, salvo sobreposição com uma prioridade maior. |
| CNPJ | Proteção adicional. |

Essa prioridade orienta a conferência do usuário e não constitui classificação jurídica. As contagens representam intervalos de proteção, não pessoas únicas. Repetições detectadas são protegidas em todas as posições encontradas; um mesmo marcador não identifica uma pessoa específica nem permite recuperar o valor original.

## 7. Revisão manual e exemplo

Em **Ajustar proteção antes de baixar**, as ocorrências automáticas vêm marcadas por padrão. Cada item mostra a categoria, a informação de validação e o trecho original. No CSV, também informa linha e coluna, contadas a partir de 1 e incluindo o cabeçalho.

Use **Categoria** e **Prioridade** para limitar a lista de ocorrências. Na prévia de CSV, selecionar uma célula sublinhada abre suas ocorrências. Use **Limpar filtro da célula** para rever a lista ou **Ver célula** para localizá-la na tabela. O download reúne todas as linhas da planilha com as decisões de proteção aplicadas.

Ao desmarcar uma ocorrência, o usuário retira aquela sugestão da proteção. O arquivo, as contagens e o relatório são recalculados no navegador. Se uma detecção ficar sem proteção integral, a interface avisa que ela permanecerá visível. Um trecho manual sobreposto ainda pode proteger uma ocorrência automática desmarcada.

**Restaurar detecções** volta a marcar todas as sugestões automáticas. A lista apresenta até 40 ocorrências por página e conserva as escolhas ao navegar entre páginas. Ao retirar a proteção de uma coluna, as escolhas por ocorrência e por trecho voltam a determinar o mascaramento dessas células.

O campo **Proteger outro trecho** permite acrescentar um trecho. A busca utiliza correspondência exata, respeitando maiúsculas, acentos e espaços internos. Os espaços das extremidades do termo digitado são removidos. No CSV, a busca ocorre dentro de cada célula. Remover um termo adicional desfaz essa marcação e recalcula o resultado.

### Exemplo com dados de demonstração

Entrada:

```text
Cliente: Marina Teste
CPF: 529.982.247-25
Contato: marina@example.com
```

No método **Regras e validação**, o CPF e o e-mail são detectados. Para proteger o nome nesse exemplo, o usuário adiciona `Marina Teste` na revisão. O resultado passa a ser:

```text
Cliente: [MASCARADO:MANUAL]
CPF: [MASCARADO:CPF]
Contato: [MASCARADO:EMAIL]
```

O reconhecimento automático de nomes está disponível no método híbrido e depende das previsões do modelo. A inclusão manual permite complementar essas previsões ou o método por regras.

## 8. Arquivo protegido e relatório JSON

O arquivo protegido mantém a extensão TXT ou CSV. O nome recebe o sufixo `-protegido`. Texto colado utiliza o nome `conteudo-protegido.txt`. O relatório é baixado como `relatorio-escudo.json`.

| Campo do relatório | Significado |
| --- | --- |
| `schema_version` e `app_version` | Versões da estrutura do relatório e da aplicação. |
| `profile` | `general` para análise geral ou `banking` para o perfil bancário. |
| `mode` e `format` | Método utilizado (`rules` ou `hybrid`) e formato do conteúdo. |
| `total` | Quantidade final de intervalos protegidos após a revisão. |
| `by_type` e `by_validation` | Contagens por categoria e informação de validação. |
| `duration_ms` | Tempo da análise inicial, em milissegundos; não é recalculado a cada ajuste manual. |
| `rows` | Quantidade de registros do CSV, incluindo o cabeçalho; `null` para TXT. |
| `review` | Quantidades de detecções iniciais, sugestões desmarcadas, detecções sem proteção integral e inclusões manuais. Para CSV, `protected_columns` registra os números das colunas selecionadas e `column_occurrences` conta as células que receberam a proteção. |
| `occurrences` | Categoria, origem, validação, prioridade e localização em linha/coluna dos intervalos finais. Para TXT, linha e coluna ficam `null`. |
| `risk_policy` e `limitations` | Explicação da prioridade operacional e limites da detecção. |

O relatório não inclui o conteúdo original, o nome do arquivo nem os textos adicionados manualmente. As correspondências manuais são contadas antes da união de intervalos; por isso, essa quantidade pode diferir do total final de trechos protegidos.

No perfil bancário, o arquivo protegido recebe o nome `documento-bancario-protegido.txt` ou `documento-bancario-protegido.csv`. Assim, informações do nome original do arquivo também ficam fora do download.

Exemplo resumido correspondente ao caso anterior:

```json
{
  "schema_version": 2,
  "app_version": "0.8.0",
  "profile": "general",
  "mode": "rules",
  "format": "txt",
  "total": 3,
  "by_type": {
    "MANUAL": 1,
    "CPF": 1,
    "EMAIL": 1
  },
  "review": {
    "detected_total": 2,
    "unprotected_detections": 0,
    "excluded_total": 0,
    "manual_terms": 1,
    "manual_occurrences": 1
  }
}
```

## 9. API e limites de entrada

| Rota | Método | Entrada e finalidade |
| --- | --- | --- |
| `/api/health` | GET | Informa versão, disponibilidade do modelo, suporte a lote e limites. Não recebe documentos. |
| `/api/entities` | POST | Recebe texto UTF-8 com `Content-Type: text/plain` e retorna as entidades candidatas. |
| `/api/entities/batch` | POST | Recebe JSON com `texts`, uma lista de textos, para analisar células separadamente. |

Exemplo do corpo de uma requisição em lote:

```json
{
  "texts": ["nome", "Maria Oliveira", "Pedro Santos"]
}
```

As respostas de entidades contêm `start`, `end`, `type`, `source` e `validation`, além da identificação do modelo. As posições usam unidades UTF-16, compatíveis com strings JavaScript, e o limite final `end` é exclusivo. No lote, as posições consideram uma concatenação virtual das células com uma quebra de linha entre elas; cada célula continua sendo analisada separadamente. Essa conversão evita deslocar os trechos quando o conteúdo contém caracteres como emoji.

| Limite | Valor da versão 0.8.0 |
| --- | --- |
| Tamanho da entrada | 2 MiB, equivalentes a 2.097.152 bytes em UTF-8. |
| Codificação de arquivo | UTF-8. |
| Conteúdo no método híbrido | Até 150 mil caracteres, somados entre as células quando houver CSV. |
| Linhas de CSV | Até 10 mil, incluindo o cabeçalho. |
| Células de CSV ou textos por lote | Até 50 mil. |
| Trechos manuais | Até 25 termos distintos, com até 256 unidades UTF-16 cada. |
| Correspondências manuais | Até 10 mil antes da união de intervalos. |
| Espera pela API de entidades | Até 60 segundos no cliente. |

A API também limita o corpo HTTP a 2.097.152 bytes, incluindo a estrutura JSON quando utilizado o lote. Entradas inválidas são rejeitadas com mensagens de erro. PDF, DOCX, XLSX, imagens e OCR não são formatos de entrada implementados.

### Teste de capacidade

Em 6 de dezembro de 2026, no Chromium local, foram analisados dois arquivos fictícios com exatamente 2.097.152 bytes. A medição vai da seleção do arquivo até a apresentação do resultado.

| Entrada | Perfil e volume | Tempo observado |
| --- | --- | --- |
| TXT | Regras e validação, 1 endereço de e-mail mascarado | 0,59 s |
| CSV | Bancário, 6.250 linhas incluindo o cabeçalho, 8 colunas e 50 mil células | 0,62 s |

A exportação do CSV preservou as 6.250 linhas e as 8 colunas e aplicou 24.996 máscaras. O navegador rejeitou uma entrada de 2.097.153 bytes. O modo híbrido rejeitou 150.001 caracteres antes do envio ao servidor. O resultado sustenta o teto para a demonstração com documentos pequenos e as planilhas testadas. Um uso com lotes maiores exige medir arquivos representativos, incluindo seus números de linhas, colunas e caracteres.

Se a IA estiver indisponível, a interface permite **Verificar novamente** e mantém o método de regras disponível. Falhas de rede, respostas inválidas e tempo limite geram mensagens ao usuário, sem trocar silenciosamente o método de análise escolhido.

## 10. Privacidade e cuidados do processamento

O arquivo é aberto inicialmente pelo navegador. No método de regras e no perfil bancário, o conteúdo permanece na memória do navegador. No método híbrido, o conteúdo textual é enviado ao servidor. O arquivo protegido e os ajustes de revisão são produzidos no navegador em todos os métodos.

O código da aplicação não grava os documentos em disco, banco de dados, histórico ou logs de conteúdo. A API recebe o corpo da requisição em memória e devolve somente os tipos e as posições das entidades. Não há endpoint de armazenamento de arquivos implementado.

O servidor verifica os domínios permitidos e rejeita requisições que apresentem uma origem diferente da origem autorizada. As respostas da aplicação usam `Cache-Control: no-store` e cabeçalhos que restringem o carregamento de recursos. Na interface, o conteúdo fornecido pelo usuário é apresentado como texto.

O processamento spaCy utiliza um bloqueio para evitar sobreposição de zonas de memória e uma zona de memória por requisição para liberar adições temporárias aos caches do modelo. Isso não constitui garantia de apagamento forense: o navegador, o sistema operacional e a infraestrutura de hospedagem possuem comportamentos próprios. Arquivos baixados e conteúdo copiado para a área de transferência ficam sob controle do usuário.

## 11. Execução local e verificação

O uso pelo endereço web exige apenas um navegador. Para executar o servidor localmente, é necessário Python 3.12. Node.js 22 ou posterior é usado pelos testes JavaScript, pelo avaliador e pela alternativa `npm.cmd start`.

Em uma nova instalação Windows, execute na pasta do projeto:

```powershell
cd C:\CYBERWEB\escudo-lgpd
.\instalar.ps1
.\iniciar.ps1
```

O instalador cria o ambiente `.venv`, instala as dependências e baixa o modelo de português. Depois, a aplicação local fica disponível em `http://127.0.0.1:8000` enquanto o processo estiver em execução. Nas inicializações seguintes, basta executar `iniciar.ps1`.

Os comandos de verificação são:

```powershell
npm.cmd test
.\.venv\Scripts\python.exe -m pytest -q
node tests/browser.mjs
```

O teste de navegador exige o servidor iniciado e o Chromium instalado pelo Playwright. A versão documentada possui 31 testes JavaScript e 9 testes da API. O teste de navegador verifica os modos de comparação, a paginação compartilhada do CSV, a revisão e o download mascarado. O registro das verificações anteriores está em [verificacao.md](verificacao.md).

O script `scripts/evaluate.mjs`, executado por `npm.cmd run evaluate`, realiza o experimento com 50 documentos sintéticos. Ele gera ou substitui arquivos do corpus, resultados e a seção de resultados do trabalho revisado. Essa avaliação mede as detecções automáticas, sem incorporar escolhas manuais de um usuário. Seus resultados não devem ser generalizados para documentos reais. Consulte [resultados-piloto.md](resultados-piloto.md).

## 12. Limitações e documentos relacionados

A revisão humana permanece necessária. A ausência de detecções não comprova ausência de dados pessoais. Nomes isolados, textos com erros, formatos incomuns e endereços completos podem não ser reconhecidos. A proteção é aplicada ao conteúdo textual interpretado; anexos e imagens ficam fora da análise. Nomes de arquivo e outros metadados também não são analisados para mascaramento.

O sistema não mantém uma tabela de recuperação dos valores mascarados. Para preservar o documento original, o usuário deve guardá-lo separadamente. Decisões de desmarcar ocorrências afetam diretamente o que permanecerá visível no arquivo exportado.

Outros documentos do projeto:

- [README — execução e manutenção](../README.md).
- [Trabalho acadêmico revisado](trabalho-revisado.md).
- [Resultados do piloto sintético](resultados-piloto.md).
- [Registro de verificações](verificacao.md).
- [Registro de publicação e atualizações](publicacao.md).
