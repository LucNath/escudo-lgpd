# Resultados do piloto sintético

Execução: 2026-11-17T21:34:10.009Z. Modelo: pt_core_news_sm 3.8.0.

50 documentos: 45 TXT e 5 CSV. Anotações explícitas e independentes das predições do motor. Ambos os métodos usam as mesmas regras, validações e política de mascaramento; somente o método híbrido acrescenta o modelo.

| Método | Precisão | Recall | F1 | Falsos alertas | Referências sem proteção integral | Mediana (ms) | P95 (ms) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Regras + validação | 100.0% | 81.8% | 90.0% | 0 | 10 | 0.026500000000000003 | 1.362 |
| Regras + validação + spaCy | 85.9% | 100.0% | 92.4% | 9 | 0 | 13.2515 | 14.646 |

## Por categoria — rules

| Tipo | Referências | TP | FP | FN | Precisão | Recall | F1 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| CPF | 15 | 15 | 0 | 0 | 100.0% | 100.0% | 100.0% |
| EMAIL | 10 | 10 | 0 | 0 | 100.0% | 100.0% | 100.0% |
| TELEFONE | 5 | 5 | 0 | 0 | 100.0% | 100.0% | 100.0% |
| CNPJ | 5 | 5 | 0 | 0 | 100.0% | 100.0% | 100.0% |
| CARTAO | 5 | 5 | 0 | 0 | 100.0% | 100.0% | 100.0% |
| ENDERECO | 5 | 5 | 0 | 0 | 100.0% | 100.0% | 100.0% |
| PESSOA | 10 | 0 | 0 | 10 | — | 0.0% | 0.0% |

CPFs inválidos rejeitados pelo verificador: 10/10. O mascaramento contextual desses valores é medido separadamente e não depende de serem válidos.

## Por categoria — hybrid

| Tipo | Referências | TP | FP | FN | Precisão | Recall | F1 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| CPF | 15 | 15 | 0 | 0 | 100.0% | 100.0% | 100.0% |
| EMAIL | 10 | 10 | 0 | 0 | 100.0% | 100.0% | 100.0% |
| TELEFONE | 5 | 5 | 0 | 0 | 100.0% | 100.0% | 100.0% |
| LOCALIDADE | 0 | 0 | 9 | 0 | 0.0% | — | 0.0% |
| CNPJ | 5 | 5 | 0 | 0 | 100.0% | 100.0% | 100.0% |
| CARTAO | 5 | 5 | 0 | 0 | 100.0% | 100.0% | 100.0% |
| ENDERECO | 5 | 5 | 0 | 0 | 100.0% | 100.0% | 100.0% |
| PESSOA | 10 | 10 | 0 | 0 | 100.0% | 100.0% | 100.0% |

CPFs inválidos rejeitados pelo verificador: 10/10. O mascaramento contextual desses valores é medido separadamente e não depende de serem válidos.

## Critério exploratório

Ganho de recall: 18.2 pontos percentuais. Queda de precisão: 14.1 pontos percentuais. O critério proposto de ganho de pelo menos 10 pontos, com queda de precisão de no máximo 5 pontos, não foi atendido neste piloto. O resultado não substitui a futura avaliação reservada.

## Interpretação e limites

O ganho de recall global observado foi de 18.2 pontos percentuais. A contagem de referências sem proteção integral mede cobertura dos intervalos anotados, não uma garantia de ausência de dados pessoais.

Os exemplos são sintéticos, pequenos e usam templates e identificadores repetidos. O corpus foi criado junto com o protótipo; não é um conjunto reservado. Resultados altos nas categorias estruturadas refletem essa simplicidade e não comprovam eficácia em produção, anonimização, conformidade com a LGPD ou redução de incidentes reais. Falsos negativos e falsos positivos estão registrados por documento no JSON. Uma avaliação futura deve incluir anotação humana independente, variedade de domínios, casos adversos e conjunto reservado.

Precisão sem predições é apresentada como não aplicável. Carregamento do modelo e uma chamada de aquecimento foram separados; as medições híbridas incluem HTTP local. O corpus, o código e os resultados ficam disponíveis para reprodução.