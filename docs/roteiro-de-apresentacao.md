# Escudo LGPD

**Roteiro de apresentação e defesa**

Versão 0.8.0  ·  6 de dezembro de 2026  ·  Duração sugerida de 6 a 8 minutos

Acesse a demonstração em [escudo-lgpd.vercel.app](https://escudo-lgpd.vercel.app/)

## Abertura sugerida

> **Fala de abertura**
>
> “Quando alguém compartilha uma planilha, um CPF ou um e-mail pode passar despercebido. O Escudo LGPD ajuda a encontrar e revisar esses trechos. A cópia mascara os valores selecionados com marcadores que indicam a categoria. Vamos mostrar onde o processamento acontece e o que aprendemos ao comparar os dois métodos de detecção.”

## Ordem da apresentação

| **Etapa** | **Tempo** | **O que mostrar** |
| --- | --- | --- |
| **Problema** | 45 s | Dê um exemplo de exposição acidental ao compartilhar uma planilha. |
| **Métodos de análise** | 1 min 30 s | Compare regras no navegador com reconhecimento de nomes e localidades no servidor. |
| **Demonstração** | 2 min 30 s | Use o exemplo fictício, proteja o nome manualmente e abra o relatório. |
| **Resultados** | 1 min 15 s | Mostre o ganho de cobertura e o aumento dos falsos alertas no piloto. |
| **Encerramento** | 30 s | Explique o papel da revisão e indique como melhorar a avaliação. |

**Divisão sugerida entre três integrantes.** Uma pessoa apresenta o problema e a arquitetura. Outra conduz a demonstração. A terceira explica os resultados e encerra.

## Fechamento sugerido

> “O piloto mostrou que a IA encontrou mais ocorrências, com o custo de mais falsos alertas. A revisão ajuda a corrigir esse resultado antes do download. O próximo passo é medir o desempenho em documentos mais variados e reservados para avaliação.”

## Como o sistema funciona

O navegador lê o conteúdo e gera a cópia protegida. O método escolhido define se o reconhecimento de entidades também usa o servidor.

```mermaid
flowchart LR
    A["Entrada<br/>TXT, CSV ou texto colado"] --> B["Detecção<br/>Regras ou regras com IA"] --> C["Revisão<br/>Ajuste dos trechos protegidos"] --> D["Exportação<br/>Arquivo protegido e relatório"]
```

### Os dois métodos de análise

| **Método** | **Como encontra os dados** | **Onde o texto é processado** |
| --- | --- | --- |
| **Regras e validação** | Expressões regulares localizam formatos como CPF, CNPJ, e-mail, telefone e cartão. Há também uma regra experimental de endereço. | No navegador. |
| **Regras + IA em português** | Mantém as regras e acrescenta candidatos a nomes de pessoas e localidades, usando spaCy com o modelo `pt_core_news_sm` 3.8.0. | As regras rodam no navegador. O reconhecimento de entidades roda no servidor Python, que recebe o texto via HTTPS na versão web. |

### Da detecção ao mascaramento

As regras verificam dígitos de CPF e CNPJ e usam Luhn para sequências de cartão. O modelo de IA identifica categorias e posições no texto. A aplicação reúne os intervalos sobrepostos e substitui cada trecho protegido por um marcador como `[MASCARADO:CPF]`.

Na revisão, o usuário pode desmarcar um falso alerta, restaurar as detecções ou adicionar um trecho exato. A interface recalcula a cópia e o relatório no navegador. O JSON contém contagens e categorias, com linha e coluna em CSV, e omite os valores originais.

### O que muda no CSV

O navegador lê cada célula e usa o cabeçalho como pista de contexto. No modo híbrido, a API recebe as células em lote e o spaCy analisa cada uma separadamente. A exportação preserva as linhas, as colunas e o delimitador identificado.

A entrada aceita texto colado e arquivos TXT ou CSV em UTF-8 até 2 MiB. O híbrido limita o conteúdo a 150 mil caracteres. O CSV aceita até 10 mil linhas e 50 mil células.

## Demonstração ao vivo

O exemplo fictício do site permite demonstrar o fluxo completo em cerca de dois minutos e meio.

Abra a aplicação antes de começar. [Escudo LGPD](https://escudo-lgpd.vercel.app/)

| **Na tela** | **O que comentar** |
| --- | --- |
| **1. Clique em Usar exemplo fictício. Selecione Regras e validação e mantenha a opção de CNPJ marcada.** | “Neste método, o navegador lê e analisa o conteúdo.” |
| **2. Clique em Analisar e mascarar. Abra Comparar.** | “Nesta execução aparecem seis trechos. O marcador indica a categoria do dado mascarado, como `[MASCARADO:EMAIL]`.” |
| **3. Abra Ajustar proteção antes de baixar. Digite Maria Oliveira e clique em Proteger trecho.** | “O nome passou pelo modo de regras e agora foi protegido por revisão manual. O contador sobe de seis para sete.” |
| **4. Baixe o arquivo protegido e clique em Relatório JSON.** | “O arquivo mostra os marcadores. O relatório indica as categorias e registra a inclusão manual sem expor o nome digitado.” |

### Recorte para projetar

**Recorte do original**

```text
Maria Oliveira entrou em contato
pelo e-mail maria@example.com.
```

**Com proteção manual do nome**

```text
[MASCARADO:MANUAL] entrou em contato
pelo e-mail [MASCARADO:EMAIL].
```

### Se houver tempo para comparar a IA

Depois de exportar, selecione Regras + IA em português e analise o mesmo exemplo. A troca de método reinicia o resultado da revisão. Mostre o marcador `[MASCARADO:PESSOA]` se o nome for identificado automaticamente. O relatório permite comparar as categorias encontradas.

### Alternativa se a demonstração falhar

Se a opção de IA estiver indisponível, conclua a demonstração com as regras e a revisão manual. Se o site não abrir, use o recorte acima e a tabela na seção **O que os testes mostraram**.

## O que os testes mostraram

O piloto inicial, de 17 de novembro de 2026, avaliou 50 documentos sintéticos, com 45 TXT, 5 CSV e 55 ocorrências anotadas. Uma detecção correta exigia coincidência de categoria e intervalo com o gabarito, incluindo a célula no caso de CSV.

| **Método** | **Encontrados** | **Precisão** | **Cobertura** | **Falsos alertas** | **F1** |
| --- | --- | --- | --- | --- | --- |
| **Regras** | 45 de 55 | 100,0% | 81,8% | 0 | 90,0% |
| **Regras + spaCy** | 55 de 55 | 85,9% | 100,0% | 9 | 92,4% |

**Precisão** mede a proporção de alertas corretos. **Cobertura ou recall** mede a proporção das ocorrências anotadas que o sistema encontrou. **F1** resume o equilíbrio entre as duas medidas.

### Como interpretar a comparação

O híbrido encontrou os dez nomes anotados que o modo por regras deixou passar. Os nove falsos alertas vieram de localidade, uma categoria sem ocorrências anotadas nessa amostra. Por isso, o piloto mostra a necessidade de avaliar essa categoria com exemplos positivos e negativos.

A cobertura aumentou 18,2 pontos percentuais e a precisão caiu 14,1 pontos. O ganho superou a meta exploratória de 10 pontos e a queda excedeu o limite de 5 pontos. O resultado ficou aquém do critério combinado.

### O que os números permitem afirmar

A cobertura de 100% vale para o gabarito desta amostra sintética, que repete alguns formatos. A equipe precisaria de novos documentos anotados, reservados para teste, para estimar o desempenho em outros contextos.

A versão 0.2.0 tem uma verificação funcional separada. O registro descreve 25 testes JavaScript, 9 testes da API e a conferência do fluxo no navegador, incluindo CSV, revisão e download. Os números da tabela pertencem à rodada original.

> **Fala curta para defender o resultado**
>
> “No piloto, a IA aumentou a cobertura e trouxe mais falsos alertas. Esse equilíbrio favorece manter as regras e dar ao usuário a possibilidade de revisar cada ocorrência.”

## Perguntas prováveis do professor

### 1. Por que combinar regras e IA?

Formatos e dígitos verificadores ajudam a encontrar identificadores com regras claras. Nomes e localidades variam com o contexto. O spaCy acrescenta essas categorias ao método híbrido.

### 2. Que tipo de IA vocês usam?

Usamos o modelo de português do spaCy para reconhecimento de entidades nomeadas. O sistema recebe previsões de categoria e posição no texto. [1]

### 3. Por que proteger um CPF com dígito inválido?

Uma sequência com erro de digitação ainda pode aparecer no campo CPF de um cadastro. O rótulo ou cabeçalho fornece contexto para mascará-la, mesmo quando a verificação matemática falha.

### 4. A aplicação guarda os documentos?

No modo de regras, o conteúdo fica no navegador. No híbrido, a API recebe o texto via HTTPS na versão web e o analisa em memória. O código da aplicação dispensa armazenamento persistente de documentos.

### 5. Isso garante anonimização ou conformidade com a LGPD?

O mascaramento reduz a exposição e preserva a estrutura do documento. Ele apoia o processo de anonimização, que exige avaliar se os dados restantes permitem reidentificar alguém com meios razoáveis. Quando é importante manter utilidade estatística, uma técnica a avaliar é a generalização, como trocar idades por faixas etárias. [2, 5]

### 6. O que significa “prioridade alta”?

É um critério operacional de revisão para CPF e cartão. O conceito jurídico de dado pessoal sensível segue as categorias do art. 5º, II, da LGPD, como dados de saúde e biometria vinculada à pessoa. [2]

### 7. A IA reconhece um endereço completo?

O spaCy marca candidatos a localidades. Endereços são encontrados por uma regra experimental que busca formatos como logradouro, vírgula e número. Trechos ausentes podem ser incluídos na revisão.

### 8. O que significa obter 100% de cobertura nesse piloto?

Significa encontrar as 55 ocorrências anotadas desse conjunto. Houve nove alertas sem correspondência no gabarito. A amostra sintética limita a generalização do resultado.

### 9. Qual é a relação com o CyBOK?

O projeto se conecta a Privacy & Online Rights pelo mascaramento e pela redução de exposição de dados. Law & Regulation ajuda a discutir os limites do tratamento e da anonimização. [3]

### 10. Por que a proteção de CNPJ é opcional?

O CNPJ entra como proteção adicional de um identificador empresarial. A definição de dado pessoal na LGPD depende do vínculo com uma pessoa natural identificada ou identificável. [2]

### 11. Qual melhoria vocês priorizariam?

Avaliar documentos com formatos e contextos diferentes em uma amostra reservada. Medir precisão e cobertura por categoria ajudaria a identificar onde os alertas de localidade e as omissões de endereços mais afetam a revisão.

### 12. O limite de 2 MiB é suficiente?

Para o uso previsto no protótipo, sim. Testamos localmente um TXT e um CSV de 2.097.152 bytes cada. O CSV tinha 6.250 linhas, incluindo o cabeçalho, e 50 mil células. A versão híbrida também limita o conteúdo a 150 mil caracteres. Para lotes maiores, a decisão deve considerar o volume e a estrutura dos arquivos reais. [Teste de capacidade](funcionamento-do-sistema.md#teste-de-capacidade)

## Curiosidades para comentar

### O CNPJ já pode conter letras

A Receita Federal gerou o primeiro CNPJ alfanumérico em 31 de julho de 2026. Os cadastros numéricos anteriores seguem válidos. O Escudo considera os dois formatos quando a opção de CNPJ está ativada. [4]

### Um emoji pode mudar a posição de um nome

Python e JavaScript podem contar um emoji de maneira diferente. A API converte as posições para as unidades UTF-16 usadas pelo JavaScript. Assim, a marcação do nome continua alinhada ao texto no navegador.

### Uma planilha pode confundir o modelo

Na versão anterior, o modelo podia unir dois nomes próximos em células diferentes e o sistema descartava a detecção por atravessar o limite de uma célula. O processamento separado da versão 0.2.0 corrige esse caso na verificação.

### O CSV pode carregar conteúdo interpretado como fórmula

A aplicação acrescenta um apóstrofo diante de valores que poderiam ser interpretados como fórmulas ao abrir a planilha. Também inclui um marcador de codificação UTF-8 no download. A estrutura é preservada e a representação do arquivo pode mudar.

### Um nome repetido pode gerar várias ocorrências

Se o mesmo nome aparece em três pontos, a revisão pode proteger três trechos. Pessoas diferentes também podem receber o mesmo marcador `[MASCARADO:PESSOA]`, que representa a categoria do dado.

### Fontes para consultar

Registros do projeto disponíveis na pasta docs do repositório.

[Documentação de funcionamento](funcionamento-do-sistema.md)

[Resultados do piloto sintético](resultados-piloto.md)

[Registro de verificação da versão 0.2.0](verificacao.md)

[1] [spaCy — metadados do modelo em português](https://github.com/explosion/spacy-models/blob/master/meta/pt_core_news_sm-3.8.0.json)

[2] [Lei Geral de Proteção de Dados Pessoais — arts. 5º e 12](https://www2.camara.leg.br/legin/fed/lei/2018/lei-13709-14-agosto-2018-787077-normaatualizada-pl.html)

[3] [CyBOK 1.2 — Privacy & Online Rights e Law & Regulation](https://www.cybok.org/knowledgebase1_2/)

[4] [Receita Federal — primeiro CNPJ alfanumérico](https://www.gov.br/receitafederal/pt-br/assuntos/noticias/2026/julho/receita-federal-gera-o-primeiro-cnpj-em-formato-alfanumerico)

[5] [ANPD — estudo técnico sobre anonimização e generalização](https://www.gov.br/anpd/pt-br/centrais-de-conteudo/documentos-tecnicos-orientativos/estudo_tecnico_sobre_anonimizacao_de_dados_na_lgpd___analise_juridica.pdf#page=17)
