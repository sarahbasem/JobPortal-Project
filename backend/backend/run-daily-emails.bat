@echo off
cd /d "%~dp0"
call npm run daily-emails >> daily-emails.log 2>&1