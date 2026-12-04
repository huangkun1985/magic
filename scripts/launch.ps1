# 磁力片魔法師 launcher. Started by 啟動磁力片魔法師.bat (double-click).
# Kept in PowerShell because cmd.exe misreads Chinese text inside .bat files.
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$Host.UI.RawUI.WindowTitle = '磁力片魔法師'
Set-Location (Split-Path $PSScriptRoot -Parent)

$Url = 'http://localhost:5173'
$NoBrowser = $env:MAGTILE_NO_BROWSER -eq '1'   # used by tests

function Say([string]$Text, [string]$Color = 'Gray') { Write-Host "  $Text" -ForegroundColor $Color }
function Fail([string]$Text) {
  Write-Host ''
  Say $Text 'Red'
  Write-Host ''
  if (-not $NoBrowser) { Read-Host '  按 Enter 關閉' | Out-Null }
  exit 1
}

Write-Host ''
Say '🧲 磁力片魔法師' 'Yellow'
Say '─────────────────────────' 'DarkYellow'
Write-Host ''

# 1. Node.js is required.
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Fail '[X] 搵唔到 Node.js。請先去 https://nodejs.org 下載 LTS 版本安裝，裝完再撳過個啟動器。'
}

# 2. Already running? Just open the browser.
if (Get-NetTCPConnection -State Listen -LocalPort 5173 -ErrorAction SilentlyContinue) {
  Say '已經開緊，幫你打開瀏覽器…' 'Green'
  if (-not $NoBrowser) { Start-Process $Url }
  Start-Sleep -Seconds 2
  exit 0
}

# 3. First run: install packages.
if (-not (Test-Path 'node_modules')) {
  Say '第一次開，安裝緊需要嘅套件，大約一兩分鐘…' 'Cyan'
  Write-Host ''
  & npm install
  if ($LASTEXITCODE -ne 0) { Fail '[X] 安裝失敗，請檢查網絡再試。' }
  Write-Host ''
}

# 4. Which AI helpers are installed.
if (Get-Command claude -ErrorAction SilentlyContinue) { Say '[OK] Claude 已準備好' 'Green' }
else { Say '[!] 未安裝 Claude Code：用唔到 AI 生成，圖鑑同 DIY 照用得。' 'Yellow' }
if (Get-Command codex -ErrorAction SilentlyContinue) { Say '[OK] Codex 已準備好' 'Green' }
else { Say '[ ] Codex 未安裝，想用可以執行：npm i -g @openai/codex' 'DarkGray' }
Write-Host ''

# 5. Start; open the browser as soon as the page answers.
Say "啟動緊，開好會自動打開瀏覽器：$Url" 'Cyan'
Say '用完閂咗呢個視窗就會停止。' 'Cyan'
Write-Host ''
if (-not $NoBrowser) {
  Start-Job -ArgumentList $Url -ScriptBlock {
    param($u)
    for ($i = 0; $i -lt 120; $i++) {
      try { Invoke-WebRequest $u -UseBasicParsing -TimeoutSec 2 | Out-Null; Start-Process $u; break }
      catch { Start-Sleep -Seconds 1 }
    }
  } | Out-Null
}
& npm run dev
