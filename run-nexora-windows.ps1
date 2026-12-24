param([switch]$Rebuild)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
function Check-Exit($Step) { if ($LASTEXITCODE -ne 0) { throw "$Step failed (exit $LASTEXITCODE)." } }
if (!(Test-Path '.venv\Scripts\python.exe')) {
    if (!(Get-Command py -ErrorAction SilentlyContinue)) { throw 'Install Python 3.12 from python.org with the Python launcher, then retry.' }
    py -3.12 -m venv .venv
    Check-Exit 'Creating Python environment'
}
$Python = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
& $Python -m pip install -r backend\requirements-week2.txt
Check-Exit 'Installing backend dependencies'
$Edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe", "$env:LOCALAPPDATA\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ }
if (!$Edge) { throw 'Install Microsoft Edge first. Do not disable Windows Application Control.' }
if ($Rebuild -or !(Test-Path 'frontend\out\index.html')) {
    if (!(Get-Command npm.cmd -ErrorAction SilentlyContinue)) { throw 'Install Node.js LTS, reopen PowerShell, then retry.' }
    Push-Location frontend
    try {
        $env:NEXT_EXPORT = '1'
        $env:NEXT_PUBLIC_API_URL = 'same-origin'
        npm.cmd ci
        Check-Exit 'Installing frontend dependencies'
        npm.cmd run build
        Check-Exit 'Building frontend'
    } finally { Pop-Location }
}
if (!$env:GEMINI_API_KEY) {
    $Secret = Read-Host 'Gemini API key (hidden; used only in this process)' -AsSecureString
    $Pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Secret)
    try { $env:GEMINI_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($Pointer) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($Pointer) }
}
if (!$env:GEMINI_MODEL) { $env:GEMINI_MODEL = 'gemini-3.5-flash-lite' }
$env:STATIC_DIR = Join-Path $PSScriptRoot 'frontend\out'
$env:LLM_PROVIDER = 'gemini'
$env:DEMO_MODE = 'false'
$env:BROWSER_CHANNEL = 'msedge'
$env:HEADLESS = 'false'
$env:REQUIRE_APPROVAL = 'true'
$env:ALLOW_PRIVATE_URLS = 'false'
Write-Host 'Starting Nexora. Open http://127.0.0.1:7860/assistant/ after startup completes. Ctrl+C stops the server.'
Set-Location (Join-Path $PSScriptRoot 'backend')
& $Python -m uvicorn app.main:create_app --factory --host 127.0.0.1 --port 7860
Check-Exit 'Nexora server'
