param([int]$Porta = 8000)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
if (-not (Test-Path -LiteralPath '.venv\Scripts\python.exe')) {
    throw 'Execute .\instalar.ps1 antes de iniciar.'
}
Write-Host "Escudo LGPD: http://127.0.0.1:$Porta"
& '.\.venv\Scripts\python.exe' -m uvicorn backend.main:app --host 127.0.0.1 --port $Porta --no-access-log
