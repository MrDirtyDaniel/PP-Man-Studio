$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
$folder=Join-Path $env:USERPROFILE 'PP Man Studio'
if (Test-Path $folder) {
 if (!(Test-Path "$folder\CLICK ME TO UPDATE.bat")) {throw "Folder already exists. Check $folder before downloading again."}
 Write-Host 'Already downloaded. Use CLICK ME TO UPDATE.bat for updates.'
} else {
 $git=Get-Command git.exe -ErrorAction SilentlyContinue
 if ($git) {$exe=$git.Source} else {
  $dir=Join-Path $env:LOCALAPPDATA 'PPManStudio\MinGit'
  $exe=Join-Path $dir 'cmd\git.exe'
  if (!(Test-Path $exe)) {
   Write-Host 'Downloading portable Git for PP Man Studio...'
   $zip=Join-Path $env:TEMP ("ppgit-"+[guid]::NewGuid()+'.zip')
   try {
    Invoke-WebRequest -UseBasicParsing 'https://github.com/git-for-windows/git/releases/download/v2.56.1.windows.2/MinGit-2.56.1.2-64-bit.zip' -OutFile $zip
    if ((Get-FileHash $zip).Hash -ne 'e9a9cad9be796c049d2bf709aadb728d85615011675b8e0c67548bda66f30d28'){throw 'Git checksum mismatch'}
    Expand-Archive $zip $dir -Force
   } finally {if(Test-Path $zip){Remove-Item -LiteralPath $zip}}
  }
 }
 & $exe clone --branch main --single-branch https://github.com/MrDirtyDaniel/PP-Man-Studio.git $folder
 if ($LASTEXITCODE -ne 0){throw 'Download failed. Check your internet connection.'}
 Write-Host 'Double-click RUN ME TO INSTALL.bat in the folder that opens.'
}
Invoke-Item -LiteralPath $folder
