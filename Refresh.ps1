$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
$env:PYTHONUTF8='1'
$env:Path="$PSScriptRoot\node-v22.16.0-win-x64;$env:Path"
$env:NODE_ENV='development'
$env:Path="$env:LOCALAPPDATA\PPManStudio\MinGit\cmd;$env:Path"
if(Test-Path "$PSScriptRoot\.git") {
 $env:VITE_PP_REVISION=git.exe -C $PSScriptRoot rev-parse HEAD
 if ($LASTEXITCODE -ne 0) {throw 'Unable to read the installed Studio version.'}
}
if(Test-Path "$PSScriptRoot\tools\uv.exe") {
 & "$PSScriptRoot\tools\uv.exe" pip install --python "$PSScriptRoot\app\.venv\Scripts\python.exe" torchcrepe 2>$null | Out-Null
}
& .\app\.venv\Scripts\python.exe refresh.py
if ($LASTEXITCODE -ne 0){throw 'Could not apply the Studio update.'}
