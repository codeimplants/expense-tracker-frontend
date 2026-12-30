@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0build-test-apk.ps1" %*
set "RESULT=%errorlevel%"
echo.
echo Press any key to close this window...
pause >nul
exit /b %RESULT%
