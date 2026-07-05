@echo off
REM Yeti Poop website deploy — commits and pushes; Vercel auto-deploys ~60s later.
REM Usage:  deploy.bat "your commit message"
REM If no message is given, a default is used.

cd /d "C:\Users\mgree\OneDrive\Documents\Yeti Poop\website"

set "MSG=%~1"
if "%MSG%"=="" set "MSG=Update Yeti Poop site"

git add .
git commit -m "%MSG%"
git push

echo.
echo Pushed. Vercel will auto-deploy in ~60s. Live at yetipoopskiwax.com
