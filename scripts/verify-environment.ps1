#Requires -Version 5.1
<#
.SYNOPSIS
    Comprueba que este equipo Windows 11 tiene lo necesario para desarrollar ANATOMY LAB 3D.

.DESCRIPTION
    Solo lee información: no instala ni modifica nada. Cada comprobación muestra OK, AVISO
    o ERROR y, cuando procede, cómo resolverla. Termina con código 1 si hay algún ERROR.
    Compatible con Windows PowerShell 5.1 (incluido en Windows 11) y con PowerShell 7.
    Guía completa: docs/setup/LOCAL_DEVELOPMENT.md

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\scripts\verify-environment.ps1
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'

if ($PSVersionTable.PSEdition -eq 'Core' -and -not $IsWindows) {
    Write-Warning 'Este script es para Windows. En Linux, macOS o WSL usa: bash scripts/verify-environment.sh'
    exit 2
}

# Requisitos del proyecto (ver package.json, .nvmrc y .python-version).
$MinNode = [version]'22.22.0'
$RecommendedNodeMajor = 24
$MinPnpm = [version]'10.28.0'
$MinPython = [version]'3.13.0'
$MinGit = [version]'2.40.0'
# Lista (y no [ordered]@{}): con claves enteras, $tabla[5432] se interpretaría como posición.
$Ports = @(
    [pscustomobject]@{ Number = 5432; Service = 'PostgreSQL' },
    [pscustomobject]@{ Number = 6379; Service = 'Redis' },
    [pscustomobject]@{ Number = 8000; Service = 'API Django' },
    [pscustomobject]@{ Number = 5173; Service = 'Web (Vite)' }
)

$RepoRoot = Split-Path -Parent $PSScriptRoot
$script:Results = New-Object System.Collections.Generic.List[object]

function Add-Result {
    param(
        [Parameter(Mandatory)][string]$Name,
        [Parameter(Mandatory)][ValidateSet('OK', 'AVISO', 'ERROR')][string]$Status,
        [Parameter(Mandatory)][string]$Detail,
        [string]$Hint = ''
    )
    $script:Results.Add([pscustomobject]@{ Name = $Name; Status = $Status })
    switch ($Status) {
        'OK' { $color = 'Green' }
        'AVISO' { $color = 'Yellow' }
        default { $color = 'Red' }
    }
    Write-Host ('[{0,-5}] {1}: {2}' -f $Status, $Name, $Detail) -ForegroundColor $color
    if ($Hint -and $Status -ne 'OK') {
        Write-Host ('        -> {0}' -f $Hint) -ForegroundColor DarkGray
    }
}

function Invoke-Tool {
    # Ejecuta un programa externo y devuelve su salida, o $null si no existe o falla.
    param([Parameter(Mandatory)][string]$Command, [string[]]$Arguments = @())
    if (-not (Get-Command $Command -ErrorAction SilentlyContinue)) { return $null }
    # En Windows PowerShell 5.1, con 'Stop', cualquier texto en stderr sería un error.
    $ErrorActionPreference = 'Continue'
    try {
        $output = & $Command @Arguments 2>&1 | ForEach-Object { "$_" } | Out-String
        if ($LASTEXITCODE -ne 0) { return $null }
        return $output.Trim()
    }
    catch {
        return $null
    }
}

function Test-Tool {
    # Devuelve $true si el programa existe y termina con código 0.
    param([Parameter(Mandatory)][string]$Command, [string[]]$Arguments = @())
    if (-not (Get-Command $Command -ErrorAction SilentlyContinue)) { return $false }
    $ErrorActionPreference = 'Continue'
    try {
        $null = & $Command @Arguments 2>&1
        return ($LASTEXITCODE -eq 0)
    }
    catch {
        return $false
    }
}

function ConvertTo-Version {
    param([string]$Text)
    if (-not $Text) { return $null }
    $match = [regex]::Match($Text, '(\d+)\.(\d+)(?:\.(\d+))?')
    if (-not $match.Success) { return $null }
    $patch = '0'
    if ($match.Groups[3].Success) { $patch = $match.Groups[3].Value }
    return [version]('{0}.{1}.{2}' -f $match.Groups[1].Value, $match.Groups[2].Value, $patch)
}

$previousCorepackPrompt = $env:COREPACK_ENABLE_DOWNLOAD_PROMPT
Push-Location $RepoRoot
try {
    Write-Host ''
    Write-Host 'ANATOMY LAB 3D: verificación del entorno de desarrollo (Windows)' -ForegroundColor Cyan
    Write-Host ('Repositorio: {0}' -f $RepoRoot)
    Write-Host ''

    # --- Sistema -------------------------------------------------------------------------
    $build = [System.Environment]::OSVersion.Version.Build
    if ($build -ge 22000) {
        Add-Result 'Windows' 'OK' ('Windows 11 (compilación {0})' -f $build)
    }
    else {
        Add-Result 'Windows' 'AVISO' ('Compilación {0}: no es Windows 11' -f $build) `
            'El proyecto se prueba en Windows 11; en Windows 10 22H2 con WSL2 suele funcionar.'
    }

    $memoryGb = [math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB)
    if ($memoryGb -ge 16) {
        Add-Result 'Memoria' 'OK' ('{0} GB' -f $memoryGb)
    }
    else {
        Add-Result 'Memoria' 'AVISO' ('{0} GB' -f $memoryGb) `
            'Se recomiendan 16 GB (Docker, navegador y visor 3D a la vez). Con 8 GB, usa el modo híbrido.'
    }

    $drive = Get-PSDrive -Name ($RepoRoot.Substring(0, 1)) -ErrorAction SilentlyContinue
    if ($drive) {
        $freeGb = [math]::Round($drive.Free / 1GB)
        if ($freeGb -ge 20) {
            Add-Result 'Espacio en disco' 'OK' ('{0} GB libres en {1}:' -f $freeGb, $drive.Name)
        }
        else {
            Add-Result 'Espacio en disco' 'AVISO' ('{0} GB libres en {1}:' -f $freeGb, $drive.Name) `
                'Se recomiendan al menos 20 GB (imágenes de Docker, node_modules y modelos 3D).'
        }
    }

    $longPaths = Get-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem' `
        -Name 'LongPathsEnabled' -ErrorAction SilentlyContinue
    if ($longPaths -and $longPaths.LongPathsEnabled -eq 1) {
        Add-Result 'Rutas largas' 'OK' 'LongPathsEnabled = 1'
    }
    else {
        Add-Result 'Rutas largas' 'AVISO' 'Desactivadas (límite de 260 caracteres)' `
            "PowerShell como administrador: New-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem' -Name LongPathsEnabled -Value 1 -PropertyType DWORD -Force"
    }

    # Directiva efectiva sin contar esta sesión (que puede haberse abierto con -ExecutionPolicy Bypass).
    $policy = 'Restricted'
    foreach ($scope in 'MachinePolicy', 'UserPolicy', 'CurrentUser', 'LocalMachine') {
        $value = Get-ExecutionPolicy -Scope $scope
        if ("$value" -ne 'Undefined') { $policy = "$value"; break }
    }
    if ($policy -in @('RemoteSigned', 'Unrestricted', 'Bypass')) {
        Add-Result 'Directiva de ejecución' 'OK' $policy
    }
    else {
        Add-Result 'Directiva de ejecución' 'AVISO' $policy `
            'pnpm y la activación del entorno de Python son scripts .ps1: Set-ExecutionPolicy -Scope CurrentUser RemoteSigned'
    }

    # --- Git -------------------------------------------------------------------------------
    $gitVersion = ConvertTo-Version (Invoke-Tool 'git' @('--version'))
    if (-not $gitVersion) {
        Add-Result 'Git' 'ERROR' 'No encontrado' 'winget install --id Git.Git -e'
    }
    elseif ($gitVersion -lt $MinGit) {
        Add-Result 'Git' 'AVISO' ('{0} (recomendado {1} o superior)' -f $gitVersion, $MinGit) 'winget upgrade --id Git.Git -e'
    }
    else {
        Add-Result 'Git' 'OK' "$gitVersion"
    }

    if ($gitVersion) {
        $gitLongPaths = Invoke-Tool 'git' @('config', '--get', 'core.longpaths')
        if ($gitLongPaths -eq 'true') {
            Add-Result 'Git: rutas largas' 'OK' 'core.longpaths = true'
        }
        else {
            Add-Result 'Git: rutas largas' 'AVISO' 'core.longpaths no está activado' 'git config --global core.longpaths true'
        }

        # .gitattributes fija LF; si un archivo llega con CRLF, el clon se hizo antes o con otra herramienta.
        $sample = Join-Path $RepoRoot 'apps\backend\manage.py'
        if (Test-Path $sample) {
            if ([System.IO.File]::ReadAllText($sample).Contains("`r`n")) {
                Add-Result 'Finales de línea' 'AVISO' 'Hay archivos con CRLF en la copia de trabajo' `
                    'git add --renormalize . ; o vuelve a clonar (ver docs/setup/LOCAL_DEVELOPMENT.md).'
            }
            else {
                Add-Result 'Finales de línea' 'OK' 'LF, según .gitattributes'
            }
        }
    }

    # --- Node.js y pnpm --------------------------------------------------------------------
    $nodeVersion = ConvertTo-Version (Invoke-Tool 'node' @('--version'))
    if (-not $nodeVersion) {
        Add-Result 'Node.js' 'ERROR' 'No encontrado' 'winget install --id OpenJS.NodeJS.LTS -e   (Node 24 LTS)'
    }
    elseif ($nodeVersion -lt $MinNode) {
        Add-Result 'Node.js' 'ERROR' ('{0} (mínimo {1})' -f $nodeVersion, $MinNode) 'winget upgrade --id OpenJS.NodeJS.LTS -e'
    }
    elseif ($nodeVersion.Major -ne $RecommendedNodeMajor) {
        Add-Result 'Node.js' 'AVISO' ('{0} (se recomienda Node {1} LTS, ver .nvmrc)' -f $nodeVersion, $RecommendedNodeMajor)
    }
    else {
        Add-Result 'Node.js' 'OK' "$nodeVersion"
    }

    # Corepack instala la versión de pnpm fijada en package.json sin preguntar.
    $env:COREPACK_ENABLE_DOWNLOAD_PROMPT = '0'
    $pnpmVersion = ConvertTo-Version (Invoke-Tool 'pnpm' @('--version'))
    if (-not $pnpmVersion) {
        Add-Result 'pnpm' 'ERROR' 'No encontrado' 'En una terminal de administrador: corepack enable   (y vuelve a abrir la terminal)'
    }
    elseif ($pnpmVersion -lt $MinPnpm) {
        Add-Result 'pnpm' 'ERROR' ('{0} (mínimo {1})' -f $pnpmVersion, $MinPnpm) 'corepack enable   (usa la versión fijada en package.json)'
    }
    else {
        Add-Result 'pnpm' 'OK' "$pnpmVersion"
    }

    # --- Python ----------------------------------------------------------------------------
    # Se prefiere el lanzador "py": "python" puede ser el alias de Microsoft Store.
    $pythonText = Invoke-Tool 'py' @('-3.13', '--version')
    if (-not $pythonText) { $pythonText = Invoke-Tool 'python' @('--version') }
    $pythonVersion = ConvertTo-Version $pythonText
    if (-not $pythonVersion) {
        Add-Result 'Python' 'ERROR' 'Python 3.13 no encontrado' 'winget install --id Python.Python.3.13 -e'
    }
    elseif ($pythonVersion -lt $MinPython) {
        Add-Result 'Python' 'ERROR' ('{0} (se necesita 3.13)' -f $pythonVersion) 'winget install --id Python.Python.3.13 -e'
    }
    else {
        Add-Result 'Python' 'OK' "$pythonVersion"
    }

    $uvVersion = ConvertTo-Version (Invoke-Tool 'uv' @('--version'))
    if ($uvVersion) {
        Add-Result 'uv (opcional)' 'OK' "$uvVersion"
    }
    else {
        Add-Result 'uv (opcional)' 'AVISO' 'No encontrado' `
            'Solo hace falta para regenerar requirements/*.txt: winget install --id astral-sh.uv -e'
    }

    # --- Docker y WSL2 ---------------------------------------------------------------------
    $dockerVersion = ConvertTo-Version (Invoke-Tool 'docker' @('--version'))
    if (-not $dockerVersion) {
        Add-Result 'Docker' 'ERROR' 'Docker Desktop no encontrado' 'winget install --id Docker.DockerDesktop -e'
    }
    else {
        Add-Result 'Docker' 'OK' "$dockerVersion"

        $composeVersion = ConvertTo-Version (Invoke-Tool 'docker' @('compose', 'version', '--short'))
        if ($composeVersion) {
            Add-Result 'Docker Compose' 'OK' "$composeVersion"
        }
        else {
            Add-Result 'Docker Compose' 'ERROR' 'No disponible' 'Actualiza Docker Desktop (incluye Compose v2).'
        }

        $kernel = Invoke-Tool 'docker' @('info', '--format', '{{.KernelVersion}}')
        if (-not $kernel) {
            Add-Result 'Motor de Docker' 'ERROR' 'No responde' 'Abre Docker Desktop y espera a que indique "Engine running".'
        }
        elseif ($kernel -match 'WSL2') {
            Add-Result 'Motor de Docker' 'OK' 'En marcha sobre WSL2'
        }
        else {
            Add-Result 'Motor de Docker' 'AVISO' ('En marcha (kernel {0})' -f $kernel) `
                'Se recomienda el backend WSL2: Docker Desktop > Settings > General > Use the WSL 2 based engine.'
        }
    }

    if (Test-Tool 'wsl' @('--status')) {
        Add-Result 'WSL' 'OK' 'Instalado'
    }
    else {
        Add-Result 'WSL' 'AVISO' 'No disponible o sin configurar' 'PowerShell como administrador: wsl --install   (y reinicia)'
    }

    # --- Puertos del stack -----------------------------------------------------------------
    foreach ($port in $Ports) {
        $listener = Get-NetTCPConnection -LocalPort $port.Number -State Listen -ErrorAction SilentlyContinue |
            Select-Object -First 1
        if (-not $listener) {
            Add-Result ('Puerto {0}' -f $port.Number) 'OK' ('Libre ({0})' -f $port.Service)
            continue
        }
        $process = Get-Process -Id $listener.OwningProcess -ErrorAction SilentlyContinue
        $owner = 'proceso desconocido'
        if ($process) { $owner = $process.ProcessName }
        Add-Result ('Puerto {0}' -f $port.Number) 'AVISO' ('En uso por {0} ({1})' -f $owner, $port.Service) `
            'Si es el propio stack (com.docker.backend, wslrelay), es normal. Si no, cambia el puerto en .env (ver .env.example).'
    }

    # --- Editor y configuración ------------------------------------------------------------
    $codeVersion = Invoke-Tool 'code' @('--version')
    if ($codeVersion) {
        Add-Result 'VS Code (opcional)' 'OK' (($codeVersion -split "`n")[0].Trim())
    }
    else {
        Add-Result 'VS Code (opcional)' 'AVISO' 'No encontrado en el PATH' 'winget install --id Microsoft.VisualStudioCode -e'
    }

    if (Test-Path (Join-Path $RepoRoot '.env')) {
        Add-Result 'Archivo .env' 'OK' 'Presente (no se sube al repositorio)'
    }
    else {
        Add-Result 'Archivo .env' 'OK' 'No existe: se usan los valores de desarrollo por defecto (opcional: Copy-Item .env.example .env)'
    }
}
finally {
    Pop-Location
    $env:COREPACK_ENABLE_DOWNLOAD_PROMPT = $previousCorepackPrompt
}

# --- Resumen -------------------------------------------------------------------------------
$errors = @($script:Results | Where-Object { $_.Status -eq 'ERROR' }).Count
$warnings = @($script:Results | Where-Object { $_.Status -eq 'AVISO' }).Count
Write-Host ''
if ($errors -gt 0) {
    Write-Host ('Resultado: {0} error(es) y {1} aviso(s). Corrige los errores antes de continuar.' -f $errors, $warnings) -ForegroundColor Red
    exit 1
}
Write-Host ('Resultado: entorno listo ({0} aviso(s)).' -f $warnings) -ForegroundColor Green
exit 0
