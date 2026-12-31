$ProgressPreference='SilentlyContinue'
$nodeDir=Join-Path $PSScriptRoot 'node-v22.16.0-win-x64'
if (!(Test-Path "$nodeDir\npm.cmd")) {
 Write-Host 'Downloading portable Node.js 22.16.0...'
 if (!(Test-Path node.zip) -or (Get-FileHash node.zip).Hash -ne '21C2D9735C80B8F86DAB19305AA6A9F6F59BBC808F68DE3EEF09D5832E3BFBBD'){
  Invoke-WebRequest -UseBasicParsing https://nodejs.org/dist/v22.16.0/node-v22.16.0-win-x64.zip -OutFile node.zip
 }
 if ((Get-FileHash node.zip).Hash -ne '21C2D9735C80B8F86DAB19305AA6A9F6F59BBC808F68DE3EEF09D5832E3BFBBD'){throw 'Node checksum failed'}
 Invoke-Checked tar.exe -xf node.zip
}
$env:Path="$nodeDir;$env:Path"
Write-Host 'Downloading PP Man Studio and connecting it to Gradio...'
Invoke-WebRequest -UseBasicParsing https://codeload.github.com/fspecii/ace-step-ui/zip/a1fdf91829ec6f7b98844f80e323529cd155dbf2 -OutFile ui.zip
New-Item -ItemType Directory -Force ace-ui | Out-Null
Invoke-Checked tar.exe -xf ui.zip -C ace-ui --strip-components 1
Invoke-Checked $python configure-ui.py
$env:NODE_ENV='development'
$env:Path="$env:LOCALAPPDATA\PPManStudio\MinGit\cmd;$env:Path"
if(Test-Path "$PSScriptRoot\.git") {
 $env:VITE_PP_REVISION=git.exe -C $PSScriptRoot rev-parse HEAD
 if ($LASTEXITCODE -ne 0) {throw 'Unable to read the installed Studio version.'}
}
Push-Location ace-ui
try {
 Invoke-Checked npm.cmd ci --include=dev --no-audit --no-fund
 Invoke-Checked npm.cmd run build
 if (!(Test-Path dist/index.html)) {throw 'Frontend build missing'}
 Set-Location server
 Invoke-Checked npm.cmd ci --include=dev --no-audit --no-fund
 Invoke-Checked node.exe -e "require('better-sqlite3')(':memory:').close()"
} finally {Pop-Location}
