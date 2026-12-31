@echo off
title PP Man Studio - Gradio
cd /d "%~dp0"
if not exist settings.txt (
 echo Run RUN ME TO INSTALL.bat first.
 pause
 exit /b 1
)
setlocal
set ACE_OPEN_BROWSER=1
set PYTHONUTF8=1
set GRADIO_ANALYTICS_ENABLED=False
set /p options=<settings.txt
cd app
echo Wait for http://127.0.0.1:7860 then leave this window open.
.venv\Scripts\acestep.exe --port 7860 --language en --init_service true --config_path acestep-v15-turbo --backend pt --use_flash_attention false %options%
pause

