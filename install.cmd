@echo off
setlocal
set "TARGET=%USERPROFILE%\.claude\mods\clawd-chips"
set "CLAUDE=claude"
where claude >nul 2>nul || set "CLAUDE=%USERPROFILE%\.local\bin\claude.exe"
if "%CLAUDE%"=="claude" goto copy
if exist "%CLAUDE%" goto copy
rem THE DESKTOP APP KEEPS ITS OWN COPY OF THE COMMAND
for /f "delims=" %%F in ('dir /b /s "%APPDATA%\Claude\claude-code\claude.exe" 2^>nul') do set "CLAUDE=%%F"
if exist "%CLAUDE%" goto copy
echo Claude Code was not found. Install it, then open this file again.
goto end

:copy
rem THE THEME IS READ FROM THIS FOLDER, SO IT MOVES SOMEWHERE IT CAN STAY
robocopy "%~dp0." "%TARGET%" /MIR /NFL /NDL /NJH /NJS /NP >nul
if errorlevel 8 (
  echo Could not copy the theme to %TARGET%
  goto end
)
call "%CLAUDE%" plugin marketplace add "%TARGET%"
rem AN OLDER COPY OF THE SAME VERSION WOULD BE KEPT AS IT IS
call "%CLAUDE%" plugin uninstall clawd-chips@clawd-chips >nul 2>nul
call "%CLAUDE%" plugin install clawd-chips@clawd-chips || goto end
echo.
echo Done. Start a new session in Claude and send it a message to see it.

:end
pause
