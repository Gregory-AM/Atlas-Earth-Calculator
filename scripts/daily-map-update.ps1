# Refreshes the published map data: collect with the saved Atlas Earth session, export the static files, commit them, deploy.
# Run daily by the "Atlas Earth map update" scheduled task (scripts/install-daily-update.ps1). Log: .data/daily-update.log
# If the session has expired the collect step fails and the old data stays online; run `npm run session:login` to restore it.
$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$env:WRANGLER_HIDE_BANNER = "true"
$log = Join-Path $root ".data\daily-update.log"
function Log($m) { "$(Get-Date -Format s)  $m" | Add-Content -Path $log }

Log "start"
npm run parcels:collect -- --names 150 *>> $log
if ($LASTEXITCODE -ne 0) { Log "collect did not finish (session expired or interrupted); keeping the published data"; exit 1 }
npm run map:export *>> $log
if ($LASTEXITCODE -ne 0) { Log "export failed"; exit 1 }
git add public/map-data *>> $log
git commit -m "Refresh the map data" *>> $log
npm run pages:deploy *>> $log
if ($LASTEXITCODE -ne 0) { Log "deploy failed"; exit 1 }
Log "done"
