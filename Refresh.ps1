$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
$env:PYTHONUTF8='1'
$env:Path="$PSScriptRoot\node-v22.16.0-win-x64;$env:Path"
$env:NODE_ENV='development'
& .\app\.venv\Scripts\python.exe refresh.py
if ($LASTEXITCODE -ne 0){throw 'Could not apply the Studio update.'}
