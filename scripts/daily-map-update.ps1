# Daily map update: grow and refresh the collected US map with the saved Atlas Earth session, then upload what changed to R2.
# Run by the "Atlas Earth map update" scheduled task (scripts/install-daily-update.ps1). Log: .data/daily-update.log
# The site itself is not redeployed: it reads the tiles straight from https://tiles.gregoryam.com.
# If the session has expired the crawl stops early and the old data stays online; run `npm run session:login` to restore it.
$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$env:WRANGLER_HIDE_BANNER = "true"
$log = Join-Path $root ".data\daily-update.log"
function Log($m) { "$(Get-Date -Format s)  $m" | Add-Content -Path $log }

Log "start"
npm run map:crawl -- --minutes 150 --concurrency 4 --names 1500 *>> $log
npm run map:export *>> $log
if ($LASTEXITCODE -ne 0) { Log "upload failed"; exit 1 }
Log "done"
