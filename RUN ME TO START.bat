@echo off
title PP Man Studio - RUN ME TO START
setlocal
cd /d "%~dp0"
if not exist settings.txt (
 echo Run RUN ME TO INSTALL.bat first.
 pause
 exit /b 1
)
set PYTHONUTF8=1
set ACE_OPEN_BROWSER=0
set GRADIO_ANALYTICS_ENABLED=False
set "PATH=%CD%\node-v22.16.0-win-x64;%PATH%"
app\.venv\Scripts\python.exe music-ui.py
if errorlevel 1 pause
