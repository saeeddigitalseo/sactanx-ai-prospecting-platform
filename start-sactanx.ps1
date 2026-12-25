$env:PATH = "$env:LOCALAPPDATA\nodejs;$env:PATH"
Write-Host "Starting SactanX AI Prospecting & Website Prototype Platform on http://localhost:3000 ..." -ForegroundColor Cyan
npm.cmd run dev
