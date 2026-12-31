@echo off
setlocal
title PP Man Studio - Update
cd /d "%~dp0"
(
 powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Update.ps1"
 if errorlevel 1 echo Update stopped. Check the message above and try again.
 pause
 exit /b
)
