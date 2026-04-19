param(
  [string]$ApiBaseUrl = "",
  [string]$FlutterBin = "flutter",
  [string]$DeviceId = "",
  [ValidateSet("run", "build-apk-debug", "build-apk-release")]
  [string]$Command = "run",
  [switch]$AllowLocalApi,
  [switch]$EnableApiOverride,
  [switch]$EnableFirebase
)

$ErrorActionPreference = "Stop"

$mobileDir = Split-Path -Parent $PSScriptRoot
$repoRoot = Resolve-Path (Join-Path $mobileDir "..\..")
$envFiles = @(
  (Join-Path $repoRoot ".env.local")
  (Join-Path $repoRoot ".env")
)

$values = @{}
foreach ($envFile in $envFiles) {
  if (-not (Test-Path $envFile)) {
    continue
  }

  Get-Content $envFile | ForEach-Object {
    $line = $_.Trim()
    if ($line.Length -eq 0 -or $line.StartsWith("#")) {
      return
    }

    $parts = $line.Split("=", 2)
    if ($parts.Length -ne 2) {
      return
    }

    $key = $parts[0].Trim()
    $value = $parts[1].Trim().Trim('"').Trim("'")
    if ($key -and -not $values.ContainsKey($key)) {
      $values[$key] = $value
    }
  }
}

$supabaseUrl = $values["NEXT_PUBLIC_SUPABASE_URL"]
$supabaseAnonKey = $values["NEXT_PUBLIC_SUPABASE_ANON_KEY"]
$productionApiBaseUrl = "https://co-vet.vercel.app"
$resolvedApiBaseUrl = if ($ApiBaseUrl.Trim().Length -gt 0) {
  $ApiBaseUrl.Trim()
} elseif ($values["COVET_API_BASE_URL"]) {
  $values["COVET_API_BASE_URL"]
} elseif ($values["NEXT_PUBLIC_APP_URL"]) {
  $values["NEXT_PUBLIC_APP_URL"]
} elseif ($Command -eq "run") {
  "http://10.0.2.2:3000"
} else {
  $productionApiBaseUrl
}
$isLocalApiBaseUrl = $resolvedApiBaseUrl -match '^https?://(localhost|127\.0\.0\.1|10\.0\.2\.2|10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[0-1])\.)'
$allowLocalApiValue = $AllowLocalApi.IsPresent -or ($Command -eq "run" -and $isLocalApiBaseUrl)
$enableApiOverrideValue = $EnableApiOverride.IsPresent -or ($Command -eq "run")

if (-not $supabaseUrl -or -not $supabaseAnonKey) {
  throw "Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY na raiz do projeto."
}

$arguments = switch ($Command) {
  "build-apk-debug" { @("build", "apk", "--debug") }
  "build-apk-release" { @("build", "apk", "--release") }
  default { @("run") }
}

$arguments += @(
  "--dart-define=COVET_SUPABASE_URL=$supabaseUrl",
  "--dart-define=COVET_SUPABASE_ANON_KEY=$supabaseAnonKey",
  "--dart-define=COVET_API_BASE_URL=$resolvedApiBaseUrl",
  "--dart-define=COVET_ALLOW_LOCAL_API=$($allowLocalApiValue.ToString().ToLowerInvariant())",
  "--dart-define=COVET_ENABLE_API_OVERRIDE=$($enableApiOverrideValue.ToString().ToLowerInvariant())",
  "--dart-define=COVET_ENABLE_FIREBASE=$($EnableFirebase.IsPresent.ToString().ToLowerInvariant())"
)

if ($Command -eq "run" -and $DeviceId.Trim().Length -gt 0) {
  $arguments += @("-d", $DeviceId)
}

Push-Location $mobileDir
try {
  & $FlutterBin @arguments
} finally {
  Pop-Location
}
