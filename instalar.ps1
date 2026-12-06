$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
if (-not (Test-Path -LiteralPath '.venv\Scripts\python.exe')) { py -3.12 -m venv .venv }
if ($LASTEXITCODE -ne 0) { throw 'Falha ao criar ambiente Python.' }
$Dependencies = if (Test-Path -LiteralPath 'requirements-lock.txt') { 'requirements-lock.txt' } else { 'requirements.txt' }
& '.\.venv\Scripts\python.exe' -m pip install --use-feature=truststore -r $Dependencies
if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar dependências.' }
& '.\.venv\Scripts\python.exe' -m pip install --use-feature=truststore 'https://github.com/explosion/spacy-models/releases/download/pt_core_news_sm-3.8.0/pt_core_news_sm-3.8.0-py3-none-any.whl'
if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar modelo em português.' }
Write-Host 'Instalação concluída. Execute .\iniciar.ps1'
