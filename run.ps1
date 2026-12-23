# Script khởi chạy ứng dụng web FiberNet
param(
    [int]$Port = 8000
)

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Python = Join-Path $Root ".venv\Scripts\python.exe"
if (-not (Test-Path $Python)) {
    Write-Host "Chưa tìm thấy .venv. Đang tạo môi trường ảo và cài thư viện backend..."
    python -m venv (Join-Path $Root ".venv")
    & $Python -m pip install -r (Join-Path $Root "backend\requirements.txt")
}

$Dist = Join-Path $Root "frontend\dist\index.html"
if (-not (Test-Path $Dist)) {
    Write-Host "Đang build frontend React..."
    npm --prefix (Join-Path $Root "frontend") install
    npm --prefix (Join-Path $Root "frontend") run build
}

Write-Host "Mở FiberNet tại: http://127.0.0.1:$Port"
& $Python -m uvicorn backend.main:app --app-dir $Root --host 127.0.0.1 --port $Port
