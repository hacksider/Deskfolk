# Windows PowerShell 5.1. All three batch files share these checks.
param(
    [Parameter(Mandatory, Position=0)]
    [ValidateSet('Start', 'Install', 'Build')] [string]$Action,
    [switch]$Bundled,
    [switch]$NoShortcuts,
    [switch]$NoOpen
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$version = (Get-Content -Raw -LiteralPath (Join-Path $root 'package.json') | ConvertFrom-Json).version
if ($version -notmatch '^\d+\.\d\.\d+$') { throw 'Invalid application version.' }
$installDir = Join-Path $env:LOCALAPPDATA 'Programs\Deskfolk'

# Never package the checkout recursively. A local office may contain private exports.
$files = @(
    'Start Deskfolk.bat', 'windows\Deskfolk.ps1', 'package.json', 'package-lock.json',
    'server.js', 'office.js', 'codex.js', 'coordination.js', 'deliveries.js', 'learning.js',
    'lounge.js', 'news.js', 'privacy.mjs', 'projects.js', 'routing.js', 'skill-reader.mjs',
    'storage.js', 'staffing.js', 'previews.js', 'recovery.js', 'decision.schema.json', 'project.schema.json', 'seating.schema.json',
    'task.schema.json', 'vp.schema.json', 'public\app.js', 'public\art.js', 'public\floors.js',
    'public\index.html', 'public\interactions.js', 'public\logo.svg', 'public\positions.js',
    'public\productivity.js', 'public\style.css'
)
$assets = @(
    'playwright-core\package.json', 'playwright-core\browsers.json',
    'playwright-core\index.js', 'playwright-core\index.mjs',
    'playwright-core\lib\bootstrap.js', 'playwright-core\lib\coreBundle.js',
    'playwright-core\lib\package.js', 'playwright-core\lib\serverRegistry.js',
    'playwright-core\lib\serverRegistry.js.LICENSE', 'playwright-core\lib\utilsBundle.js',
    'playwright-core\lib\utilsBundle.js.LICENSE', 'playwright-core\lib\server\deviceDescriptorsSource.json',
    'playwright-core\LICENSE', 'playwright-core\NOTICE', 'playwright-core\ThirdPartyNotices.txt',
    '@fontsource-variable\plus-jakarta-sans\files\plus-jakarta-sans-latin-wght-normal.woff2',
    'dompurify\dist\purify.es.mjs', 'lucide-static\sprite.svg', 'marked\lib\marked.esm.js',
    '@fontsource-variable\plus-jakarta-sans\LICENSE', 'dompurify\LICENSE',
    'dompurify\LICENSE-MPL', 'lucide-static\LICENSE', 'marked\LICENSE'
) | ForEach-Object { "node_modules\$_" }

function Test-DeskfolkNode {
    if (!(Get-Command node.exe -ErrorAction SilentlyContinue)) { return $false }
    $nodeVersion = & node.exe --version
    return ($LASTEXITCODE -eq 0 -and $nodeVersion -match '^v(\d+\.\d+\.\d+)' -and
        [version]$Matches[1] -ge [version]'22.13.0')
}

function Find-DeskfolkCodex {
    $package = Get-AppxPackage -Name OpenAI.Codex -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($package.InstallLocation) {
        $exe = Join-Path $package.InstallLocation 'app\resources\codex.exe'
        if (Test-Path -LiteralPath $exe -PathType Leaf) { return $exe }
    }
    return (Get-Command codex.exe -ErrorAction SilentlyContinue).Source
}

function Install-DeskfolkTool([string]$Id) {
    if (!(Get-Command winget.exe -ErrorAction SilentlyContinue)) {
        throw "Install App Installer from Microsoft Store, or install $Id manually, then retry."
    }
    Write-Host "Installing missing prerequisite $Id with Windows Package Manager..."
    & winget.exe install --id $Id --exact --source winget
    if ($LASTEXITCODE -ne 0) { throw "Could not install $Id. Install it manually and retry." }
    # Explorer and this console may still have the old PATH after an install.
    $env:Path = @([Environment]::GetEnvironmentVariable('Path','Machine'),
        [Environment]::GetEnvironmentVariable('Path','User'), $env:Path) -join ';'
}

function Copy-DeskfolkFiles($Source, $Target, $Names) {
    foreach ($name in $Names) {
        $file = Get-Item -Force -LiteralPath (Join-Path $Source $name)
        if ($file.PSIsContainer -or ($file.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            throw "Expected a regular file at $name."
        }
        $destination = Join-Path $Target $name
        [IO.Directory]::CreateDirectory((Split-Path -Parent $destination)) | Out-Null
        [IO.File]::Copy($file.FullName, $destination, $true)
    }
}

function Install-DeskfolkAssets($Directory) {
    if (!(Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
        throw 'Install Node.js LTS with npm, then retry.'
    }
    Push-Location -LiteralPath $Directory
    try {
        & npm.cmd ci --omit=dev --ignore-scripts --no-audit --no-fund
        if ($LASTEXITCODE -ne 0) { throw 'Package installation failed. Check your connection and package-lock.json.' }
    } finally { Pop-Location }
}

function New-DeskfolkInstaller($Stage, $Work) {
    $compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe'
    if (!(Test-Path -LiteralPath $compiler)) { throw 'Enable .NET Framework 4.8 to build the Windows installer.' }
    $zip = Join-Path $Work 'app.zip'
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [IO.Compression.ZipFile]::CreateFromDirectory($Stage, $zip)
    $source = Join-Path $Work 'Setup.cs'
    $template = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'Setup.cs'))
    [IO.File]::WriteAllText($source, $template.Replace('APP_VERSION', $version))
    $exe = Join-Path $Work "Deskfolk-Setup-$version.exe"
    & $compiler /nologo /target:exe /optimize+ /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll "/resource:$zip,Deskfolk.zip" "/out:$exe" $source
    if ($LASTEXITCODE -ne 0) { throw 'Could not compile the installer.' }
    $dist = Join-Path $root 'dist'
    [IO.Directory]::CreateDirectory($dist) | Out-Null
    $output = Join-Path $dist (Split-Path -Leaf $exe)
    [IO.File]::Copy($exe, $output, $true)
    Write-Host "Installer ready at $output" -ForegroundColor Green
    $sha = [Security.Cryptography.SHA256]::Create()
    try {
        $hash = $sha.ComputeHash([IO.File]::ReadAllBytes($output))
        Write-Host "SHA256 $([BitConverter]::ToString($hash).Replace('-',''))"
    } finally { $sha.Dispose() }
}

function Install-DeskfolkApp($Stage) {
    $marker = Join-Path $installDir '.deskfolk-install'
    if (Test-Path -LiteralPath $installDir) {
        $item = Get-Item -LiteralPath $installDir -Force
        if (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -or
            !(Test-Path -LiteralPath $marker -PathType Leaf) -or
            (Test-Path -LiteralPath (Join-Path $installDir '.git'))) {
            throw "Unrecognized installation folder. No files changed in $installDir."
        }
    }
    Copy-DeskfolkFiles $Stage $installDir ($files + $assets)
    [IO.File]::WriteAllText($marker, $version)
    if (!$NoShortcuts) {
        $shell = New-Object -ComObject WScript.Shell
        foreach ($location in @('DesktopDirectory','Programs')) {
            $folder = [Environment]::GetFolderPath($location)
            if (!$folder) { continue }
            [IO.Directory]::CreateDirectory($folder) | Out-Null
            $path = Join-Path $folder 'Deskfolk.lnk'
            $link = $shell.CreateShortcut($path)
            $launcher = Join-Path $installDir 'Start Deskfolk.bat'
            if ($link.TargetPath -and $link.TargetPath -ne $launcher) {
                Write-Warning "Existing shortcut left unchanged at $path"
                continue
            }
            $link.TargetPath = $launcher
            $link.WorkingDirectory = $installDir
            $link.Description = 'Open your Deskfolk office'
            $link.Save()
        }
    }
    Write-Host "Installed Deskfolk $version in $installDir" -ForegroundColor Green
    Write-Host 'Run Start Deskfolk.bat there to open your office. Keep its console open.'
    $codex = Find-DeskfolkCodex
    & $codex login status
    if ($LASTEXITCODE -ne 0) {
        Write-Host 'Sign in with ChatGPT in the Codex app or run the following in PowerShell:'
        Write-Host "& '$codex' login"
    }
}

$work = $null
try {
    Set-Location -LiteralPath $root
    Write-Host "Deskfolk $version | $Action" -ForegroundColor Cyan
    if (!(Test-DeskfolkNode) -and $Action -ne 'Start') { Install-DeskfolkTool 'OpenJS.NodeJS.LTS' }
    if (!(Test-DeskfolkNode)) { throw 'Node.js 22.13+ is required. Run Install Deskfolk.bat or install Node.js LTS.' }
    if ($Action -eq 'Start') {
        if ($assets | Where-Object { !(Test-Path -LiteralPath $_ -PathType Leaf) }) {
            Install-DeskfolkAssets $root
        }
        if (!$NoOpen) { & node.exe server.js --open } else { & node.exe server.js }
        exit $LASTEXITCODE
    }
    if ($Action -eq 'Install') {
        if (!(Get-Command git.exe -ErrorAction SilentlyContinue)) { Install-DeskfolkTool 'Git.Git' }
        if (!(Find-DeskfolkCodex)) { Install-DeskfolkTool 'OpenAI.Codex' }
        if (!(Get-Command git.exe -ErrorAction SilentlyContinue) -or !(Find-DeskfolkCodex)) {
            throw 'Open a new terminal and retry after Git and Codex CLI are available.'
        }
    }
    $work = Join-Path ([IO.Path]::GetTempPath()) ('Deskfolk-stage-' + [guid]::NewGuid())
    $stage = Join-Path $work 'app'
    Copy-DeskfolkFiles $root $stage $files
    if ($Bundled) {
        Copy-DeskfolkFiles $root $stage $assets
    } else {
        $deps = Join-Path $work 'packages'
        Copy-DeskfolkFiles $root $deps @('package.json','package-lock.json')
        Install-DeskfolkAssets $deps
        Copy-DeskfolkFiles $deps $stage $assets
    }
    if ($Action -eq 'Build') { New-DeskfolkInstaller $stage $work }
    else { Install-DeskfolkApp $stage }
} catch {
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
} finally {
    if ($work -and (Test-Path -LiteralPath $work)) {
        $resolved = (Resolve-Path -LiteralPath $work).Path
        if ((Split-Path -Parent $resolved) -eq [IO.Path]::GetTempPath().TrimEnd('\') -and
            (Split-Path -Leaf $resolved) -match '^Deskfolk-stage-[a-f0-9-]{36}$') {
            Remove-Item -LiteralPath $resolved -Recurse
        }
    }
}
