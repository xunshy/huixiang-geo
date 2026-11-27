#requires -Version 7.0

$ErrorActionPreference = 'Stop'
$backendDirectory = Split-Path -Parent $PSScriptRoot
$uv = (Get-Command uv -CommandType Application -ErrorAction Stop).Source

Push-Location -LiteralPath $backendDirectory
try {
    & $uv sync --locked --extra test
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    & $uv run --no-sync alembic upgrade head
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    & $uv run --no-sync uvicorn app.main:app --host 127.0.0.1 --port 8000
    exit $LASTEXITCODE
}
finally {
    Pop-Location
}
