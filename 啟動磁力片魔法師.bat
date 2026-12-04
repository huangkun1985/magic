@echo off
rem Double-click to start. Keep this file ASCII-only: cmd.exe misreads Chinese in .bat files.
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\launch.ps1"
if errorlevel 1 pause
