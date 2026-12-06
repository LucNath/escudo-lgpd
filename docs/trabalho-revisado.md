# Projeto de Ciberproteção — Ideação
## Escudo LGPD

Grupo G

Lucas Nathan de Moraes Gomes — 2120314

Marcos Antonio Barata Gomes — 2120690

Maria Clara Lopes Dantas — 2216826

Versão revisada — 17 de novembro de 2026

## 1. Problema e desafio

O compartilhamento de textos e planilhas pode expor informações que identificam pessoas, como CPF, nome, e-mail, telefone e endereço. A revisão manual de arquivos é trabalhosa e sujeita a omissões. Métodos baseados em expressões regulares conseguem localizar padrões estruturados, mas têm limitações em textos livres e podem confundir números comuns com identificadores.

O desafio é apoiar a revisão antes do compartilhamento: localizar possíveis dados pessoais, mascarar os trechos encontrados e permitir que o usuário confira o resultado. O público inicial são estudantes e equipes administrativas que trabalham com pequenos arquivos TXT e CSV. PDF, DOCX, XLSX, imagens e documentos digitalizados ficam fora do protótipo.

A ferramenta trata a exposição acidental dos trechos detectados. Não pretende identificar todos os dados pessoais, proteger contra todas as formas de vazamento ou certificar conformidade integral com a LGPD. Conforme o art. 5º, I, da LGPD, a caracterização de dado pessoal depende da relação com uma pessoa natural identificada ou identificável [1].

## 2. Solução e escopo técnico

O Escudo LGPD é uma aplicação web com entrada por arquivo TXT/CSV em UTF-8 ou por texto colado. O fluxo inclui detecção, revisão do resultado, mascaramento integral dos trechos identificados e exportação do arquivo acompanhado de relatório agregado.

O primeiro método combina expressões regulares e verificações matemáticas de CPF, CNPJ e sequências compatíveis com números de cartão. O algoritmo de Luhn verifica consistência numérica; não comprova existência, emissão ou titularidade de cartão. E-mails e telefones são candidatos por formato, sem consulta a cadastros ou comprovação de existência.

O segundo método acrescenta reconhecimento de entidades com spaCy e o modelo pt_core_news_sm 3.8.0. A versão é registrada para permitir reprodução. As categorias PER e LOC são utilizadas como candidatos a nomes e localidades. O modelo possui também ORG e MISC, que não são mascaradas automaticamente no protótipo. O desempenho depende do domínio e dos exemplos de treinamento; o modelo pronto é voltado a textos de notícias [3–4].

Localidade não equivale a endereço postal completo. A identificação de endereços usa uma regra experimental que exige prefixos como Rua ou Avenida e número do imóvel. Complementos têm cobertura limitada. Endereços fora desse padrão, CEP isolado e referências informais podem permanecer no resultado. A cobertura deverá ser medida separadamente, e não pressuposta a partir da presença de spaCy.

O CNPJ é uma proteção adicional configurável. Não é automaticamente classificado como dado pessoal: sua relação com pessoa natural depende do contexto [1]. O detector aceita os formatos numérico e alfanumérico, incluindo a atualização implantada pela Receita Federal em julho de 2026 [5].

## 3. Política de proteção e triagem

Validação e proteção são decisões diferentes. Um CPF com dígito incorreto continua sendo mascarado quando aparece após um rótulo CPF ou em uma coluna identificada como CPF. Fora desse contexto, sequências inválidas não são reconhecidas automaticamente como CPF. As mesmas decisões contextuais são aplicadas a CNPJ e cartão. Essas regras são heurísticas e podem produzir falsos alertas ou omissões.

Para reduzir a exposição antes do compartilhamento, recomenda-se mascarar integralmente os identificadores desnecessários. O Escudo produz uma cópia com marcadores de categoria na posição dos valores, conservando os rótulos no texto e a estrutura do CSV.

| Categoria | Exemplo de saída |
| --- | --- |
| CPF | CPF: [MASCARADO:CPF] |
| E-mail | Contato: [MASCARADO:EMAIL] |
| Pessoa | [MASCARADO:PESSOA] solicitou atendimento. |
| Endereço | Entrega: [MASCARADO:ENDERECO] |

Ocorrências repetidas são mascaradas em todas as posições detectadas. Quando há sobreposição, o mascaramento cobre a união dos intervalos. A categoria do marcador indica o tipo do dado e as contagens correspondem aos intervalos finais de proteção.

A prioridade alta de revisão é atribuída a CPF e cartão; os demais tipos recebem prioridade moderada, enquanto CNPJ é apresentado como proteção adicional. Trata-se de triagem operacional por tipo, sem avaliação contextual completa ou equivalência com as categorias jurídicas de dados pessoais sensíveis do art. 5º, II, da LGPD [1].

Quando a finalidade exige preservar informação estatística, a generalização pode ser avaliada, por exemplo agrupando idades em faixas. A técnica implementada no Escudo é o mascaramento integral. A anonimização depende do risco de reidentificação a partir dos dados restantes e do contexto do compartilhamento [1, 6].

## 4. Fluxo e cuidados de implementação

1. O usuário seleciona TXT ou CSV ou cola texto. A entrada aceita até 2 MiB (2.097.152 bytes em UTF-8). O CSV comporta até 10 mil linhas e 50 mil células. O modo híbrido aplica também o limite de 150 mil caracteres e o limite de 2 MiB ao corpo da requisição.
2. O conteúdo é lido pelo navegador. Arquivos CSV são interpretados por célula, respeitando aspas, quebras de linha e delimitadores. Cabeçalhos ajudam a contextualizar identificadores, mas não constituem prova de que o conteúdo é pessoal.
3. O motor de regras identifica candidatos. No modo híbrido, o texto é enviado exclusivamente ao servidor Python na mesma origem da aplicação local, que devolve tipos e posições, sem repetir os valores na resposta.
4. O sistema une detecções sobrepostas, aplica o mascaramento e apresenta original, resultado e contagens para revisão.
5. O usuário baixa o TXT/CSV protegido e, opcionalmente, um relatório JSON sem valores originais ou nome do arquivo. A exportação de CSV neutraliza células que poderiam ser interpretadas como fórmulas.
6. A ação Limpar elimina o conteúdo da interface e as referências mantidas pela aplicação. Não constitui garantia de apagamento forense da memória do navegador ou sistema operacional.

O modo por regras funciona integralmente no navegador e não envia o conteúdo ao serviço de entidades. O modo híbrido utiliza FastAPI e spaCy locais, sem serviços externos de IA. O servidor recebe texto por corpo HTTP limitado e não usa upload multipart ou arquivos temporários de documentos. Não há banco de documentos, histórico persistente ou registro de conteúdo em logs. Respostas utilizam Cache-Control: no-store; o servidor padrão escuta apenas em 127.0.0.1 e rejeita chamadas de outras origens.

Estas medidas se referem ao código da aplicação. Não garantem ausência de swap, dumps ou persistência feita pelo navegador e pelo sistema operacional. A disponibilização remota do serviço Python exigirá revisão específica de transporte, acesso, limites de recursos e infraestrutura. A cópia estática da interface executa apenas o modo de regras, sem simular disponibilidade da IA.

Um teste de capacidade da versão 0.8.0 no Chromium local processou um TXT e um CSV fictícios de 2.097.152 bytes cada. O CSV continha 6.250 linhas e 50 mil células, com 24.996 valores mascarados. O limite atende ao cenário de demonstração testado. A adequação a lotes maiores depende do volume e dos formatos reais a tratar.

## 5. Benefício quantificável e metodologia

A avaliação inicial é um estudo piloto com 50 documentos sintéticos, incluindo textos e planilhas CSV. Cada ocorrência de referência possui categoria e posições previamente anotadas. O corpus inclui identificadores válidos, inválidos com contexto, números inválidos sem contexto, contatos, cartões de teste, nomes, endereços e casos de CSV. A construção é programática e repetitiva; não equivale a uma amostra representativa de documentos reais nem a anotação independente por especialistas.

Comparam-se duas condições: regras com os mesmos validadores e regra experimental de endereço; e essas mesmas regras acrescidas de spaCy. O restante da política de mascaramento permanece igual. Não é utilizada IA para ajustar o gabarito às previsões. O corpus fica congelado antes da execução registrada; resultados após ajustes devem ser identificados como nova rodada. Uma avaliação posterior deve usar documentos reservados, templates inéditos e dupla revisão das anotações.

Uma detecção só é considerada verdadeira positiva estrita quando tipo, início, fim e célula coincidem com a referência. Detecções parciais contam como falso positivo e falso negativo na avaliação estrita. A cobertura de proteção é medida adicionalmente: um dado só é considerado integralmente coberto se todo o intervalo anotado estiver incluído na união dos intervalos mascarados, independentemente da categoria atribuída.

| Indicador | Definição |
| --- | --- |
| Precisão | VP / (VP + FP) |
| Recall ou cobertura de detecção | VP / (VP + FN) |
| F1 | 2 × precisão × recall / (precisão + recall) |
| Referências sem proteção integral | Quantidade de intervalos anotados que não foram totalmente mascarados |
| Falsos alertas | Detecções sem correspondência estrita no gabarito |
| CPFs inválidos rejeitados na validação | Identificadores inválidos que não passam no verificador; métrica separada do mascaramento |
| Tempo por documento | Mediana e percentil 95 em milissegundos; separar aquecimento do modelo |

Precisão, recall e F1 são apresentados por tipo e no total. Denominadores inexistentes são registrados como não aplicáveis. Contagens por tipo e quantidade de documentos acompanham os resultados. O tempo do modo híbrido inclui comunicação local; o carregamento inicial do modelo é separado.

As metas propostas para uma avaliação reservada são: precisão e recall de pelo menos 95% para cada categoria estruturada com amostra suficiente; recall de nomes de pelo menos 80%; e nenhum CPF ou e-mail anotado sem proteção integral. Endereços são exploratórios. O ganho esperado da IA será considerado favorável se aumentar o recall global em pelo menos 10 pontos percentuais, com queda de precisão de no máximo 5 pontos percentuais. São critérios de avaliação propostos, não resultados alcançados ou garantias de segurança. O piloto não sustenta afirmações de significância estatística.

Os resultados reais do protótipo são gerados pelo script de avaliação e registrados em docs/resultados-piloto.md e evaluation/results.json. Esses arquivos contêm evidências de execução. Melhorias de detecção e testes com documentos sintéticos não demonstram redução medida de incidentes reais de vazamento.

## 5.1. Resultado do piloto do protótipo

<!-- PILOT_START -->
O piloto contém 50 documentos sintéticos e 55 intervalos anotados. O modelo utilizado é pt_core_news_sm 3.8.0. Os resultados devem ser interpretados como observação inicial de desenvolvimento.

| Método | Precisão | Recall | F1 |
| --- | --- | --- | --- |
| Regras e validação | 100,0% | 81,8% | 90,0% |
| Regras, validação e spaCy | 85,9% | 100,0% | 92,4% |

O modo por regras teve 0 falsos alertas e 10 referências sem proteção integral. O modo híbrido teve 9 falsos alertas e 0 referências sem proteção integral. O ganho de recall foi de 18,2 pontos percentuais, com queda de precisão de 14,1 pontos percentuais. O critério combinado de melhoria não foi atendido neste piloto. A contagem de proteção se limita ao gabarito e não demonstra ausência de outros dados pessoais em arquivos reais. O conjunto usa templates e identificadores repetidos e não constitui uma avaliação reservada. Os resultados completos e o horário de execução estão nos arquivos do experimento.
<!-- PILOT_END -->

## 6. Relação com o CyBOK

Privacy & Online Rights é a principal área relacionada à proposta: a minimização de valores exportados em relatórios, o mascaramento e a ausência de histórico de documentos concretizam decisões de proteção da privacidade. Law & Regulation fundamenta a distinção entre dados pessoais, dados de empresas, mascaramento e anonimização, e a apresentação da ferramenta como apoio a práticas de proteção, sem certificação jurídica [1–2].

As áreas pertencem ao grupo Human, Organisational & Regulatory Aspects. A referência adotada é o CyBOK 1.2, disponibilizado em setembro de 2026 [2]. O enquadramento conecta conceitos a escolhas técnicas verificáveis no protótipo.

## 7. Conclusão

O Escudo LGPD propõe uma etapa de revisão de privacidade antes do compartilhamento de TXT e CSV. A implementação combina validação de padrões e, opcionalmente, reconhecimento de nomes e localidades com um modelo de português, aplicando mascaramento aos intervalos detectados e permitindo revisão humana.

A contribuição deve ser avaliada pelo equilíbrio entre omissões, falsos alertas, cobertura efetiva do mascaramento e tempo de processamento. A capacidade de reconhecer nomes e endereços permanece dependente do domínio e dos testes. A solução reduz a exposição dos dados encontrados, mas não garante anonimização, detecção completa ou conformidade integral com a LGPD.

## 8. Referências

[1] BRASIL. Lei nº 13.709, de 14 de agosto de 2018. Lei Geral de Proteção de Dados Pessoais. Texto atualizado. Disponível em: https://www2.camara.leg.br/legin/fed/lei/2018/lei-13709-14-agosto-2018-787077-normaatualizada-pl.html. Acesso em: 17 nov. 2026.

[2] CYBOK. The Cyber Security Body of Knowledge. Version 1.2. 2026. Áreas Law & Regulation e Privacy & Online Rights. Disponível em: https://www.cybok.org/knowledgebase1_2/. Acesso em: 17 nov. 2026.

[3] EXPLOSION. spaCy: Linguistic Features — Named Entity Recognition. Disponível em: https://spacy.io/usage/linguistic-features#named-entities. Acesso em: 17 nov. 2026.

[4] EXPLOSION. Portuguese trained pipelines; pt_core_news_sm 3.8.0, model metadata. Disponível em: https://spacy.io/models/pt/ e https://github.com/explosion/spacy-models/blob/master/meta/pt_core_news_sm-3.8.0.json. Acesso em: 17 nov. 2026.

[5] RECEITA FEDERAL DO BRASIL. Receita Federal gera o primeiro CNPJ em formato alfanumérico. 31 jul. 2026. Disponível em: https://www.gov.br/receitafederal/pt-br/assuntos/noticias/2026/julho/receita-federal-gera-o-primeiro-cnpj-em-formato-alfanumerico. Acesso em: 17 nov. 2026.

[6] ANPD. Estudo técnico sobre anonimização de dados na LGPD — análise jurídica. Disponível em https://www.gov.br/anpd/pt-br/centrais-de-conteudo/documentos-tecnicos-orientativos/estudo_tecnico_sobre_anonimizacao_de_dados_na_lgpd___analise_juridica.pdf#page=17. Acesso em 6 dez. 2026.
