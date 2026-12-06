# Verificação do protótipo

Realizada em 17 de novembro de 2026, no Windows, com Node 24, Python 3.12 e pt_core_news_sm 3.8.0.

Fluxo verificado: selecionar TXT/CSV ou colar texto → detectar por regras ou acrescentar entidades do servidor local → revisar → baixar arquivo protegido e relatório.

| Parte | Resultado | Evidência |
| --- | --- | --- |
| Motor de regras | 13 testes passaram | `npm.cmd test` |
| API com modelo real | 5 testes passaram | `.venv\Scripts\python.exe -m pytest -q` |
| Interface no navegador | Passou | `node tests/browser.mjs` |
| TXT/CSV, downloads e relatório | Passou | Estrutura CSV preservada e valores originais ausentes no relatório |
| Entrada inválida, texto vazio e XSS | Passou | Erros apresentados e HTML exibido sem execução |
| Limpeza e tela móvel | Passou | Conteúdo removido da visualização e largura de 390 px sem rolagem horizontal |
| Recursos externos | Passou | Nenhuma requisição a terceiros no teste de navegador |
| Documento revisado | Exportado | PDF e DOCX gerados a partir de `trabalho-revisado.md` |
| Publicação | Pendente | Conector Sites falhou no handshake antes de retornar ID |

As capturas da interface estão em `artifacts/desktop.png` e `artifacts/mobile.png`. Os resultados de detecção do piloto com 50 documentos estão em `resultados-piloto.md`, com corpus e JSON em `evaluation/`.

O modo híbrido ampliou a cobertura, mas gerou falsos alertas acima do critério exploratório proposto. Isso é uma limitação medida do protótipo. O conjunto sintético não representa uma avaliação independente para produção. Endereços permanecem experimentais.

## Atualização 0.2.0 — 19 de novembro de 2026

Foram reproduzidas duas falhas na versão anterior: entidades do spaCy podiam atravessar células de CSV e ser descartadas por inteiro; sequências longas de pontos provocavam retrocesso excessivo na expressão de e-mail. A versão 0.2.0 processa cada célula como documento separado em `nlp.pipe` e utiliza uma busca de e-mail com fronteiras e comprimentos limitados.

O teste de regressão verifica 200 mil pontos e preserva a detecção de e-mails comuns. O teste com o modelo real protege Maria Oliveira e Pedro Santos em linhas separadas de um CSV, sem unir as células. Posições de emoji continuam sendo convertidas para UTF-16 e as respostas da API não incluem valores originais.

A revisão manual foi testada para restauração da ocorrência desmarcada, proteção de todas as correspondências exatas de um trecho adicional, reversão da inclusão, preservação de linhas e colunas de CSV, união de sobreposições e manutenção da prioridade alta quando um CPF se sobrepõe a um trecho manual. O relatório exportado omite os valores adicionais e registra as quantidades de revisão.

Validação local: 25 testes JavaScript e 9 testes da API passaram. O fluxo Chromium verificou ainda paginação de 45 ocorrências, persistência das escolhas ao mudar de página, cancelamento com resposta atrasada, mensagem legível para erro HTML da hospedagem, recuperação da disponibilidade da IA, proteção contra execução de HTML e tela móvel. A avaliação científica original de 50 documentos não foi reescrita como parte desta manutenção.
