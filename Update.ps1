$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
$env:Path="$env:LOCALAPPDATA\PPManStudio\MinGit\cmd;$env:Path"
if (!(Test-Path .git)) {throw 'Use the GitHub download command to get an updateable copy.'}
if (!(Get-Command git.exe -ErrorAction SilentlyContinue)){throw 'Git is missing. Install Git for Windows and retry.'}
function Read-Git {
 $result=& git.exe @args
 if ($LASTEXITCODE -ne 0) {throw 'Git could not finish. Check your connection or local edits.'}
 return $result
}
if ((Read-Git branch --show-current) -ne 'main' -or (Read-Git status --porcelain --untracked-files=no)) {throw 'Local code changes found. Save your edits before updating.'}
Write-Host 'PP Man Studio - checking for updates...'
Read-Git fetch origin main
$next=Read-Git rev-parse FETCH_HEAD
$head=Read-Git rev-parse HEAD
$installed=Test-Path settings.txt
if ($head -eq $next -and (!$installed -or ((Test-Path .installed) -and (Get-Content .installed) -eq $next))) {
 Write-Host 'PP Man Studio is already up to date.'; return
}
if ($installed -and (Get-NetTCPConnection -State Listen -LocalPort 3000,3001,7860 -ErrorAction SilentlyContinue)) {throw 'Close the Studio and Gradio console windows first, then retry.'}
Read-Git merge --ff-only $next
if ((Read-Git rev-parse HEAD) -ne $next) {throw 'This copy has separate local commits. Contact Daniel.'}
if (!$installed){Write-Host 'Download updated. Run RUN ME TO INSTALL.bat.';return}
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$PSScriptRoot\Refresh.ps1"
if ($LASTEXITCODE -ne 0){throw 'Could not rebuild Studio. Retry CLICK ME TO UPDATE.bat.'}
Set-Content .installed $next -Encoding ascii
Write-Host 'PP Man Studio updated! Double-click RUN ME TO START.bat.'
