@echo off
title PP Man Studio - RUN ME TO INSTALL
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Setup.ps1"
if errorlevel 1 echo Installation stopped. Check the message above and retry RUN ME TO INSTALL.bat.
pause
