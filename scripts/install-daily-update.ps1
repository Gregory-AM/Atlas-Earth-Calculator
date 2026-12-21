# Registers a daily Windows scheduled task that runs scripts/daily-map-update.ps1 (03:00; if the PC was off, as soon as it is on).
# It runs as you, only while you are signed in, and stores no password. Remove it with: Unregister-ScheduledTask "Atlas Earth map update" -Confirm:$false
$script = Join-Path $PSScriptRoot "daily-map-update.ps1"
$action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$script`""
$trigger = New-ScheduledTaskTrigger -Daily -At 3:00AM
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 2)
Register-ScheduledTask -TaskName "Atlas Earth map update" -Action $action -Trigger $trigger -Settings $settings -Description "Collects Atlas Earth parcels, exports the static map and deploys it." -Force | Out-Null
Get-ScheduledTask "Atlas Earth map update" | Select-Object TaskName, State
