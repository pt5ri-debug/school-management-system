param(
  [string]$TaskName = 'SchoolManagementSystem-DailyBackup',
  [string]$Time = '20:00'
)

$ErrorActionPreference = 'Stop'
$script = Join-Path $PSScriptRoot 'backup-daily.ps1'
if (-not (Test-Path $script)) {
  throw "Backup script not found: $script"
}

$action = New-ScheduledTaskAction `
  -Execute 'powershell.exe' `
  -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$script`""
$trigger = New-ScheduledTaskTrigger -Daily -At $Time
$settings = New-ScheduledTaskSettingsSet `
  -StartWhenAvailable `
  -MultipleInstances IgnoreNew `
  -ExecutionTimeLimit (New-TimeSpan -Hours 1)

Register-ScheduledTask `
  -TaskName $TaskName `
  -Action $action `
  -Trigger $trigger `
  -Settings $settings `
  -Description 'Daily verified local backup for the school management system' `
  -Force | Out-Null

Write-Host "Scheduled task '$TaskName' installed for $Time daily." -ForegroundColor Green
Write-Host "Test it with: Start-ScheduledTask -TaskName '$TaskName'"
