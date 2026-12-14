# Sends the Atlas Earth session saved by the local helper (.env.proxy.local) to the Cloudflare Pages project as the ATLAS_COOKIE secret.
# The value is piped straight to wrangler and never printed. Run `npm run pages:deploy` afterwards so the site picks it up.
$line = Get-Content .env.proxy.local -ErrorAction SilentlyContinue | Where-Object { $_ -like 'ATLAS_COOKIE=*' } | Select-Object -First 1
if (-not $line) { Write-Host 'No saved Atlas Earth session. Sign in on localhost with npm run proxy running first.'; exit 1 }
$value = $line.Substring('ATLAS_COOKIE='.Length)
$value | npx wrangler pages secret put ATLAS_COOKIE --project-name atlas-earth-calculator
