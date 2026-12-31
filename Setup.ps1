param([switch]$Test)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
function Get-Planner([int]$gb) {
 if ($gb -ge 24) {return '4B'}
 if ($gb -ge 12) {return '1.7B'}
 if ($gb -ge 6) {return '0.6B'}
 return 'None'
}
function Invoke-Checked {
 $exe=$args[0]; $rest=@($args | Select-Object -Skip 1)
 & $exe @rest
 if ($LASTEXITCODE -ne 0) {throw "$exe failed ($LASTEXITCODE). Check the messages above."}
}
if ($Test) {
 foreach ($size in 4,6,8,10,12,16,20,24,32) {Write-Output "$size $(Get-Planner $size)"}
 Invoke-Checked powershell.exe -NoProfile -Command 'exit 0'
 return
}
if (!$env:PROCESSOR_ARCHITECTURE.Equals('AMD64')) {throw 'Use Windows x64.'}
if (!(Get-Command nvidia-smi.exe -ErrorAction SilentlyContinue)) {throw 'An NVIDIA GPU and current NVIDIA driver are required.'}
$row = nvidia-smi.exe -i 0 --query-gpu=name,memory.total,driver_version --format=csv,noheader,nounits
if ($LASTEXITCODE -or $row -notmatch '^(.+),\s*(\d+),\s*(.+)$') {throw 'Cannot read GPU 0 memory. Check NVIDIA driver.'}
$gpu=$Matches[1]
$vram=$Matches[2]
$driver=$Matches[3]
$gb=[math]::Round([int]$Matches[2]/1024)
if ($gb -lt 4) {throw 'This installer targets NVIDIA cards with at least 4 GB.'}
$lm=Get-Planner $gb
$free=[math]::Floor((Get-PSDrive (Get-Location).Drive.Name).Free/1GB)
$cpu=((Get-CimInstance Win32_Processor).Name -join ', ').Trim()
$ram=[math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory/1GB,1)
$os=Get-CimInstance Win32_OperatingSystem
$drive=(Get-Location).Drive.Name
$specs=@"
Windows     $($os.Caption) (build $($os.BuildNumber))
CPU         $cpu
System RAM  $ram GiB
GPU 0       $gpu
GPU VRAM    $vram MiB (about $gb GiB)
NVIDIA      Driver $driver
Disk        $drive drive, $free GiB free before setup
"@
function Get-Models($size) {
 $planner=if($size -eq 'None'){'Disabled (no planner download)'}else{"acestep-5Hz-lm-$size"}
 return "Generator   ACE-Step 1.5 Turbo (acestep-v15-turbo)`nPlanner     $planner`nSupport     Qwen3-Embedding-0.6B and VAE"
}
Write-Host '=== PP Man Studio | Detected hardware ==='
Write-Host $specs
Write-Host '=== Recommended downloads ==='
Write-Host (Get-Models $lm)
if ($free -lt 35) {Write-Warning 'Allow 35 GB free for a fresh installation.'}
$choices=@('None','0.6B','1.7B','4B')
$max=[array]::IndexOf($choices,$lm)
$answer=Read-Host "Enter to install, Q to quit, or choose planner ($($choices[0..$max] -join ', '))"
if ($answer -eq 'q') {return}
if ($answer) {
 if ($answer -notin $choices[0..$max]) {throw 'Invalid planner choice.'}
 $lm=$choices | Where-Object {$_ -eq $answer}
}
$models=Get-Models $lm
Write-Host '=== Selected model downloads ==='
Write-Host $models
$ProgressPreference='SilentlyContinue' 
$env:PYTHONUTF8='1'
$env:UV_HTTP_TIMEOUT='600'
$env:UV_CACHE_DIR=Join-Path $PSScriptRoot 'cache'
$env:UV_PYTHON_INSTALL_DIR=Join-Path $PSScriptRoot 'python'
$env:UV_LINK_MODE='hardlink'
$env:UV_PYTHON_PREFERENCE='only-managed'
$env:HF_HUB_DISABLE_IMPLICIT_TOKEN='1'
$env:HF_HUB_DOWNLOAD_TIMEOUT='120'
if (!(Test-Path tools/uv.exe)) {
 Write-Host 'Downloading uv...'
 Invoke-WebRequest -UseBasicParsing https://github.com/astral-sh/uv/releases/download/0.11.16/uv-x86_64-pc-windows-msvc.zip -OutFile uv.zip
 if ((Get-FileHash uv.zip).Hash -ne 'dd9d6d6554bfab265bfa98aa8e8a406c5c3a7b97582f93de1f4d48d9154a0395') {throw 'uv checksum failed'}
 Expand-Archive uv.zip tools -Force
}
if (!(Test-Path app/.source-ready)) {
 Write-Host 'Downloading ACE-Step...'
 Invoke-WebRequest -UseBasicParsing https://codeload.github.com/ACE-Music/ACE-Step-1.5/zip/2e59c9d00d62c86ddb3d3b779203a20663f001f7 -OutFile source.zip
 New-Item -ItemType Directory -Force app | Out-Null
 Invoke-Checked tar.exe -xf source.zip -C app --strip-components 1
 if (!(Test-Path app/uv.lock)) {throw 'Source extraction failed'}
 New-Item -ItemType File app/.source-ready | Out-Null
}
Set-Location app
Write-Host 'Installing Python, PyTorch and UI...'
Invoke-Checked ..\tools\uv.exe sync --python 3.11 --frozen --no-install-package flash-attn
Write-Host 'Installing neural vocal melody analyzer (torchcrepe)...'
& ..\tools\uv.exe pip install --python .\.venv\Scripts\python.exe torchcrepe | Out-Null
Write-Host 'Downloading or verifying these model files...'
Write-Host $models
Invoke-Checked .\.venv\Scripts\python.exe ..\models.py $lm
Set-Location -LiteralPath $PSScriptRoot
$python=Join-Path $PSScriptRoot 'app\.venv\Scripts\python.exe'
. .\InstallUI.ps1
$options='--init_llm false'
if ($lm -ne 'None') {$options="--init_llm true --lm_model_path acestep-5Hz-lm-$lm"}
if ($gb -lt 20) {$options+=' --offload_to_cpu true'}
if ($gb -lt 12) {$options+=' --offload_dit_to_cpu true'}
Set-Content settings.txt $options -Encoding ascii
if (Test-Path .git) {
 $env:Path="$env:LOCALAPPDATA\PPManStudio\MinGit\cmd;$env:Path"
 $revision=git.exe rev-parse HEAD
 if ($LASTEXITCODE -eq 0) {Set-Content .installed $revision -Encoding ascii}
}
$report=@"
I'm all done! PP Man Studio and Gradio are installed.
Please tell Daniel the following information.

$specs

Installed models
$models
"@
Set-Content 'Tell Daniel.txt' $report -Encoding utf8
Write-Host "`nTo start making music, double-click RUN ME TO START.bat."
Write-Host 'Your summary is saved in Tell Daniel.txt. Nothing is sent automatically.'
Write-Host "`n$report" -ForegroundColor Green
