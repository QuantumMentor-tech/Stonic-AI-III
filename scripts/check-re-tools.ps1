param(
  [switch]$Json
)

$ErrorActionPreference = 'SilentlyContinue'

function Find-Binary {
  param(
    [string[]]$Names,
    [string[]]$FallbackPaths
  )
  foreach ($n in $Names) {
    $cmd = Get-Command $n -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($cmd) { return $cmd.Source }
  }
  foreach ($p in $FallbackPaths) {
    $resolved = Resolve-Path $p -ErrorAction SilentlyContinue | Select-Object -Last 1
    if ($resolved) { return $resolved.Path }
  }
  return $null
}

# 1. REA CLI
$reaPath = Find-Binary -Names @('rea.cmd', 'rea.exe', 'rea') -FallbackPaths @(
  (Join-Path $env:APPDATA 'npm\rea.cmd')
)
$reaVersion = $null
if ($reaPath) {
  $reaPkg = Join-Path $env:APPDATA 'npm\node_modules\rea-agents\package.json'
  if (Test-Path $reaPkg) {
    try { $reaVersion = (Get-Content $reaPkg -Raw | ConvertFrom-Json).version } catch {}
  }
  if (-not $reaVersion) {
    $reaVersion = (& $reaPath --version 2>$null | Select-Object -First 1)
  }
}

# 2. Craft Anything CLI
$craftPath = Find-Binary -Names @('craft-anything-cli.exe', 'craft-anything-cli') -FallbackPaths @(
  (Join-Path $env:LOCALAPPDATA 'Cortexa\tools\craft-anything\*\craft-anything-cli.exe'),
  (Join-Path $env:LOCALAPPDATA 'Cortexa\tools\craft-anything\*\*\craft-anything-cli.exe')
)
$craftVersion = $null
$craftHealthy = $false
$craftAiStatus = $null
$codingAgents = @()
if ($craftPath) {
  $craftVersion = ((& $craftPath --version 2>$null) -join ' ').Trim()
  $doctorRaw = ((& $craftPath doctor 2>$null) -join "`n").Trim()
  try {
    $doctorJson = $doctorRaw | ConvertFrom-Json
    $craftHealthy = [bool]$doctorJson.healthy
    $aiCheck = $doctorJson.checks | Where-Object { $_.name -eq 'ai' } | Select-Object -First 1
    if ($aiCheck) { $craftAiStatus = $aiCheck.message }
    $codingAgents = @($doctorJson.checks | Where-Object { $_.name -like 'registration:*' } | ForEach-Object { "$($_.name): $($_.message)" })
  } catch {
    $craftAiStatus = "Unable to parse doctor output"
  }
}

# 3. Optional Native Engines (detect only, never install)
$engines = [ordered]@{
  ghidra = Find-Binary -Names @('ghidraRun.bat', 'ghidra') -FallbackPaths @(
    $(if ($env:GHIDRA_HOME) { Join-Path $env:GHIDRA_HOME 'ghidraRun.bat' } else { $null }),
    'C:\ghidra*\ghidraRun.bat',
    'C:\Tools\ghidra*\ghidraRun.bat'
  )
  ida    = Find-Binary -Names @('ida64.exe', 'ida.exe', 'idat64.exe') -FallbackPaths @(
    'C:\Program Files\IDA*\ida64.exe',
    'C:\Program Files\IDA*\ida.exe'
  )
  hopper = Find-Binary -Names @('hopper.exe', 'Hopper.exe') -FallbackPaths @()
  kuna   = Find-Binary -Names @('kuna.exe', 'kuna') -FallbackPaths @()
}

$report = [ordered]@{
  rea = [ordered]@{
    installed = [bool]$reaPath
    path      = $reaPath
    version   = $reaVersion
  }
  craftAnything = [ordered]@{
    installed    = [bool]$craftPath
    path         = $craftPath
    version      = $craftVersion
    healthy      = $craftHealthy
    aiBackend    = $craftAiStatus
    codingAgents = $codingAgents
  }
  optionalEngines = $engines
}

if ($Json) {
  $report | ConvertTo-Json -Depth 5
  exit 0
}

Write-Output "=== Cortexa RE Tools Check ==="
Write-Output ("REA:            {0}" -f $(if ($reaPath) { "$reaVersion ($reaPath)" } else { "NOT FOUND" }))
Write-Output ("Craft Anything: {0}" -f $(if ($craftPath) { "$craftVersion ($craftPath)" } else { "NOT FOUND" }))
Write-Output "Optional Engines:"
foreach ($k in $engines.Keys) {
  Write-Output ("  - {0}: {1}" -f $k, $(if ($engines[$k]) { $engines[$k] } else { "not detected" }))
}
if ($craftPath) {
  Write-Output ("  Craft healthy: {0} | AI backend: {1}" -f $craftHealthy, $craftAiStatus)
  foreach ($ca in $codingAgents) { Write-Output "  - $ca" }
}
