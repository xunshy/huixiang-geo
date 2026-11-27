#requires -Version 7.0

$ErrorActionPreference = 'Stop'
$backendDirectory = Split-Path -Parent $PSScriptRoot
$uv = (Get-Command uv -CommandType Application -ErrorAction Stop).Source

Push-Location -LiteralPath $backendDirectory
try {
    # Load backend/.env (API keys, GEO_LIVE, ...) into the process when it exists.
    $envArgs = @()
    if (Test-Path -LiteralPath (Join-Path $backendDirectory '.env')) {
        $envArgs = @('--env-file', '.env')
        Write-Host '[dev] Loading backend/.env'
    } else {
        Write-Host '[dev] backend/.env not found; using defaults (GEO_LIVE=0, mock data)'
    }

    & $uv sync --locked --extra test
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    & $uv run --no-sync @envArgs alembic upgrade head
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    & $uv run --no-sync @envArgs uvicorn app.main:app --host 127.0.0.1 --port 8000
    exit $LASTEXITCODE
}
finally {
    Pop-Location
}
