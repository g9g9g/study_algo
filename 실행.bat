@echo off
chcp 65001 > nul
cd /d "%~dp0"
if not defined PORT set PORT=8765

where python > nul 2> nul
if errorlevel 1 goto nopython

rem Port check: 0 = free, 1 = this app is already running, 2 = used by another program
rem (Korean messages are printed by tools\launcher.py: cmd misreads UTF-8 echo lines)
python tools\launcher.py check %PORT%
if errorlevel 2 goto busy
if errorlevel 1 goto already

rem Open the browser only after the server answers /api/health (server runs in this window)
start "" /b python tools\launcher.py open %PORT%
python server.py
pause
exit /b

:already
python tools\launcher.py open %PORT%
ping -n 4 127.0.0.1 > nul
exit /b 0

:busy
pause
exit /b 1

:nopython
echo.
echo [!] Python not found. Install Python 3 from https://www.python.org
echo     and check "Add python.exe to PATH" during setup, then run this file again.
echo.
pause
exit /b 1
