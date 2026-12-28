<#
.SYNOPSIS
    待办清单 · 一键启动（Windows PowerShell）
.DESCRIPTION
    自动完成：准备 .env -> 创建虚拟环境 -> 安装后端依赖 -> 安装并构建前端
    -> 把前端产物复制到 backend/static -> 启动 FastAPI（前端 API 同端口）
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\start.ps1
    powershell -ExecutionPolicy Bypass -File .\start.ps1 -Port 8080 -SkipBuild
#>
param(
    [int]$Port = 8000,
    [switch]$SkipBuild
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

function Write-Step($text) {
    Write-Host "`n==> $text" -ForegroundColor Cyan
}

# ---------- 1. 后端 .env ----------
$envFile = Join-Path $root 'backend\.env'
if (-not (Test-Path $envFile)) {
    Write-Step '生成 backend\.env（随机密钥与密码）'
    $secret = -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 48 | ForEach-Object { [char]$_ })
    $password = -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 12 | ForEach-Object { [char]$_ })
    $content = Get-Content (Join-Path $root 'backend\.env.example') -Raw -Encoding UTF8
    $content = $content -replace '(?m)^SECRET_KEY=.*$', "SECRET_KEY=$secret"
    $content = $content -replace '(?m)^ADMIN_PASSWORD=.*$', "ADMIN_PASSWORD=$password"
    [System.IO.File]::WriteAllText($envFile, $content, (New-Object System.Text.UTF8Encoding($false)))
    Write-Host "    登录账号：admin" -ForegroundColor Yellow
    Write-Host "    登录密码：$password" -ForegroundColor Yellow
    Write-Host "    （已写入 backend\.env，可自行修改）" -ForegroundColor DarkGray
}

# ---------- 2. 虚拟环境与后端依赖 ----------
$venvPython = Join-Path $root '.venv\Scripts\python.exe'
if (-not (Test-Path $venvPython)) {
    Write-Step '创建 Python 虚拟环境 .venv'
    python -m venv (Join-Path $root '.venv')
}

Write-Step '安装后端依赖'
& $venvPython -m pip install --upgrade pip --quiet
& $venvPython -m pip install -r (Join-Path $root 'backend\requirements.txt') --quiet

# ---------- 3. 前端构建 ----------
$staticDir = Join-Path $root 'backend\static'
if (-not $SkipBuild) {
    Write-Step '安装前端依赖并构建'
    Push-Location (Join-Path $root 'frontend')
    try {
        if (-not (Test-Path (Join-Path $root 'frontend\node_modules'))) {
            npm install --no-audit --no-fund
            if ($LASTEXITCODE -ne 0) { throw 'npm install 失败' }
        }
        npm run build
        if ($LASTEXITCODE -ne 0) { throw 'npm run build 失败' }
    }
    finally {
        Pop-Location
    }

    if (Test-Path $staticDir) { Remove-Item $staticDir -Recurse -Force }
    New-Item -ItemType Directory -Path $staticDir | Out-Null
    Copy-Item -Path (Join-Path $root 'frontend\dist\*') -Destination $staticDir -Recurse -Force
}
elseif (-not (Test-Path (Join-Path $staticDir 'index.html'))) {
    Write-Host "`n[提示] 跳过了前端构建，但 backend\static 下没有 index.html，浏览器只会看到接口说明。" -ForegroundColor Yellow
    Write-Host "       去掉 -SkipBuild 重新运行一次即可生成前端页面。" -ForegroundColor Yellow
}

# ---------- 4. OCR 引擎检测（可选，仅影响"搜索图片内文字"）----------
$tesseract = $null
$cmd = Get-Command tesseract -ErrorAction SilentlyContinue
if ($cmd) { $tesseract = $cmd.Source }
if (-not $tesseract) { $tesseract = $env:TESSERACT_CMD }
if ($tesseract -and (Test-Path $tesseract)) {
    Write-Step "检测到 Tesseract：$tesseract（截图文字识别可用）"
}
else {
    Write-Host "`n[提示] 未检测到 Tesseract：截图上传、网址收藏仍可用，但「搜索图片内文字」不可用。" -ForegroundColor Yellow
    Write-Host '       需要时安装：winget install UB-Mannheim.TesseractOCR' -ForegroundColor Yellow
    Write-Host '       装完在 backend\.env 里设置 TESSERACT_CMD=C:\Program Files\Tesseract-OCR\tesseract.exe' -ForegroundColor Yellow
}

# ---------- 5. 启动 ----------
Write-Step "启动服务：http://localhost:$Port"
Write-Host '   手机与电脑在同一局域网时，用 http://<电脑局域网IP>:' + $Port + ' 访问' -ForegroundColor DarkGray
Write-Host '   按 Ctrl+C 停止' -ForegroundColor DarkGray
Set-Location (Join-Path $root 'backend')
& $venvPython -m uvicorn app.main:app --host 0.0.0.0 --port $Port
