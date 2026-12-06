param(
  [switch]$Remove,
  [switch]$AllowUnauthenticated
)

$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$ruleName = 'School Management System LAN'

function Read-DotEnvValue([string]$Name) {
  $envPath = Join-Path $root '.env'
  if (-not (Test-Path $envPath)) { return $null }
  $line = Get-Content $envPath |
    Where-Object { $_ -match "^\s*$([regex]::Escape($Name))\s*=" } |
    Select-Object -Last 1
  if (-not $line) { return $null }
  return $line.Substring($line.IndexOf('=') + 1).Trim().Trim('"').Trim("'")
}

$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  Write-Host "Run this script from an Administrator PowerShell window." -ForegroundColor Red
  exit 1
}

$portText = Read-DotEnvValue 'PORT'
if ([string]::IsNullOrWhiteSpace($portText)) { $portText = '3000' }
$port = [int]$portText

if ($Remove) {
  Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue | Remove-NetFirewallRule
  Write-Host "Removed private-LAN firewall rule for the school system."
  exit 0
}

if (-not $AllowUnauthenticated) {
  Write-Host "LAN exposure is blocked until authentication and authorization are implemented and verified." -ForegroundColor Yellow
  Write-Host "Use -AllowUnauthenticated only for isolated pre-authentication testing on a trusted private network."
  exit 1
}

Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue | Remove-NetFirewallRule
New-NetFirewallRule `
  -DisplayName $ruleName `
  -Direction Inbound `
  -Action Allow `
  -Protocol TCP `
  -LocalPort $port `
  -Profile Private `
  -RemoteAddress LocalSubnet | Out-Null
Write-Host "Created an inbound TCP $port rule for the Private profile and LocalSubnet only."
Write-Host "WARNING: the application is still unauthenticated. Do not use this on an untrusted network."
