$ErrorActionPreference = "Stop"

$RepoUrl = "https://github.com/IRehanKhanI/sift.git"
$Port = 3000

function Write-Step {
    param([string]$Message)
    Write-Host ""
    Write-Host "==> $Message" -ForegroundColor Cyan
}

function Refresh-UserPath {
    $machinePath = [Environment]::GetEnvironmentVariable("Path", "Machine")
    $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
    $bunBin = Join-Path $env:USERPROFILE ".bun\bin"
    $parts = @()
    if ($bunBin -and (Test-Path $bunBin)) { $parts += $bunBin }
    if ($machinePath) { $parts += $machinePath }
    if ($userPath) { $parts += $userPath }
    $env:Path = ($parts -join ";")
}

function Ensure-Git {
    if (Get-Command git -ErrorAction SilentlyContinue) {
        return
    }
    Write-Step "Installing Git"
    if (Get-Command winget -ErrorAction SilentlyContinue) {
        winget install --id Git.Git -e --source winget --accept-package-agreements --accept-source-agreements
        Refresh-UserPath
    }
    if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
        throw "Git is required. Install Git from https://git-scm.com/download/win and re-run this script."
    }
}

function Ensure-Bun {
    Refresh-UserPath
    if (Get-Command bun -ErrorAction SilentlyContinue) {
        return
    }
    Write-Step "Installing Bun"
    Invoke-RestMethod -Uri "https://bun.sh/install.ps1" | Invoke-Expression
    Refresh-UserPath
    if (-not (Get-Command bun -ErrorAction SilentlyContinue)) {
        throw "Bun installation finished, please close and reopen PowerShell then run this script again."
    }
}

function Get-RepoRoot {
    $scriptDir = $PSScriptRoot
    if (-not $scriptDir) {
        $scriptDir = (Get-Location).Path
    }
    $backendCheck = Join-Path $scriptDir "backend\package.json"
    $mobileCheck = Join-Path $scriptDir "mobile\package.json"
    if ((Test-Path $backendCheck) -and (Test-Path $mobileCheck)) {
        return $scriptDir
    }
    Ensure-Git
    $targetDir = Join-Path (Get-Location).Path "sift"
    if (-not (Test-Path (Join-Path $targetDir "backend\package.json"))) {
        Write-Step "Cloning Sift repository into $targetDir"
        git clone $RepoUrl $targetDir
    } else {
        Write-Step "Using existing Sift repository at $targetDir"
    }
    return $targetDir
}

function Get-LanIPv4 {
    $defaultRoute = Get-NetRoute -DestinationPrefix "0.0.0.0/0" -ErrorAction SilentlyContinue |
        Sort-Object RouteMetric, InterfaceMetric |
        Select-Object -First 1

    $candidates = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object {
        $_.IPAddress -notlike "127.*" -and
        $_.IPAddress -notlike "169.254.*" -and
        $_.AddressState -eq "Preferred" -and
        $_.InterfaceAlias -notmatch "Loopback|vEthernet|WSL|Docker|VirtualBox|VMware|Tailscale|ZeroTier|Bluetooth"
    }

    if ($defaultRoute) {
        $preferred = $candidates | Where-Object { $_.InterfaceIndex -eq $defaultRoute.InterfaceIndex } | Select-Object -First 1
        if ($preferred) {
            return $preferred.IPAddress
        }
    }

    $privateIp = $candidates | Where-Object {
        $_.IPAddress -match "^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[0-1])\.)"
    } | Select-Object -First 1

    if ($privateIp) {
        return $privateIp.IPAddress
    }

    $anyIp = $candidates | Select-Object -First 1
    if ($anyIp) {
        return $anyIp.IPAddress
    }

    return "127.0.0.1"
}

function Ensure-FirewallRule {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = New-Object Security.Principal.WindowsPrincipal($identity)
    $isAdmin = $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
    if (-not $isAdmin) {
        Write-Host "Note: If your phone cannot reach the backend, click Allow on the Windows Firewall prompt or run this script as Administrator once." -ForegroundColor Yellow
        return
    }
    $ruleName = "Sift Backend Port $Port"
    $existing = Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue
    if (-not $existing) {
        Write-Step "Opening Windows Firewall TCP port $Port"
        New-NetFirewallRule -DisplayName $ruleName -Direction Inbound -Protocol TCP -LocalPort $Port -Action Allow | Out-Null
    }
}

Write-Host "Sift Windows Launcher" -ForegroundColor Green

Ensure-Bun
$repoRoot = Get-RepoRoot
$backendDir = Join-Path $repoRoot "backend"
$mobileDir = Join-Path $repoRoot "mobile"

$lanIp = Get-LanIPv4
$backendUrl = "http://${lanIp}:$Port"

Write-Step "Configuring environment files"
$backendEnv = Join-Path $backendDir ".env"
$backendEnvExample = Join-Path $backendDir ".env.example"
if (-not (Test-Path $backendEnv)) {
    Copy-Item $backendEnvExample $backendEnv
}

$envText = [System.IO.File]::ReadAllText($backendEnv)
if ($envText -match "GEMINI_API_KEY=\s*(your_gemini_api_key_here)?\s*(\r?\n|$)") {
    Write-Host "Optional: paste your free Google AI Studio GEMINI_API_KEY now, or press Enter to add it later inside the app Settings screen." -ForegroundColor Yellow
    $inputKey = Read-Host "GEMINI_API_KEY"
    if ($inputKey -and $inputKey.Trim().Length -gt 0) {
        $trimmedKey = $inputKey.Trim()
        if ($envText -match "(?m)^GEMINI_API_KEY=.*$") {
            $envText = [System.Text.RegularExpressions.Regex]::Replace($envText, "(?m)^GEMINI_API_KEY=.*$", "GEMINI_API_KEY=$trimmedKey")
        } else {
            $envText = $envText.TrimEnd() + "`r`nGEMINI_API_KEY=$trimmedKey`r`n"
        }
        [System.IO.File]::WriteAllText($backendEnv, $envText, (New-Object System.Text.UTF8Encoding($false)))
    }
}

$mobileEnv = Join-Path $mobileDir ".env"
$mobileEnvContent = "EXPO_PUBLIC_BACKEND_URL=$backendUrl`r`n"
[System.IO.File]::WriteAllText($mobileEnv, $mobileEnvContent, (New-Object System.Text.UTF8Encoding($false)))

Ensure-FirewallRule

Write-Step "Installing backend dependencies with bun"
Push-Location $backendDir
bun install
if ($LASTEXITCODE -ne 0) {
    Pop-Location
    throw "Backend dependency installation failed."
}
Pop-Location

Write-Step "Installing mobile dependencies with bun"
Push-Location $mobileDir
bun install
if ($LASTEXITCODE -ne 0) {
    Pop-Location
    throw "Mobile dependency installation failed."
}
Pop-Location

Write-Step "Starting Sift backend in a new window"
$backendDirEscaped = $backendDir.Replace("'", "''")
$backendCommand = "Set-Location -LiteralPath '$backendDirEscaped'; `$Host.UI.RawUI.WindowTitle = 'Sift Backend'; bun run start"
Start-Process powershell -ArgumentList @("-NoExit", "-ExecutionPolicy", "Bypass", "-Command", "`"$backendCommand`"") | Out-Null

Write-Host "Waiting for backend health check at http://127.0.0.1:$Port/health ..." -ForegroundColor Gray
$backendReady = $false
for ($i = 0; $i -lt 20; $i++) {
    try {
        $res = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/health" -TimeoutSec 2 -ErrorAction Stop
        if ($res) {
            $backendReady = $true
            break
        }
    } catch {
        Start-Sleep -Seconds 1
    }
}

Write-Host ""
Write-Host "=====================================================" -ForegroundColor Green
Write-Host "Backend URL auto-configured for Expo Go: $backendUrl" -ForegroundColor Green
if ($backendReady) {
    Write-Host "Backend health check: ONLINE" -ForegroundColor Green
} else {
    Write-Host "Backend is still starting; check the 'Sift Backend' window if needed." -ForegroundColor Yellow
}
Write-Host "Make sure your Android phone is on the same Wi-Fi network (or hotspot)." -ForegroundColor White
Write-Host "Open Expo Go and scan the QR code below. No manual IP entry needed." -ForegroundColor White
Write-Host "=====================================================" -ForegroundColor Green
Write-Host ""

Write-Step "Starting Expo Go dev server"
Push-Location $mobileDir
bunx expo start --host lan
Pop-Location
