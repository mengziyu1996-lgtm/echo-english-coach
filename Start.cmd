@echo off
setlocal
if not exist "%~dp0..\Echo.exe" (
  echo Missing Echo.exe. See README.md for build instructions.
  pause
  exit /b 1
)
if /I "%~1"=="live" (
  start "" "%~dp0..\Echo.exe" --live
) else (
  start "" "%~dp0..\Echo.exe"
)
