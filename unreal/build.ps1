# Builds the Unreal version of Bhasma from the web export.
#   unreal/build.ps1            export check, data and fonts, simulation checks, editor module, content
#   unreal/build.ps1 -Package   the same, then a packaged Windows build in unreal/build/Windows
#   -SkipContent                reuse the imported meshes and materials (nothing in the export or build_content.py changed)
# One Unreal job at a time on this machine. Each step is judged by the file it writes, not only by its exit code.
param([string]$Engine = 'I:/Epic/UE_5.8', [switch]$Package, [switch]$SkipContent, [switch]$SkipChecks)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$project = Join-Path $PSScriptRoot 'Bhasma/Bhasma.uproject'
$assets = Join-Path $PSScriptRoot 'Bhasma/Content/Bhasma/assets.json'
function Step($name) { Write-Output "== $(Get-Date -Format HH:mm:ss) $name" }
. (Join-Path $PSScriptRoot 'cache-path.ps1')
Push-Location $root
try {
    Step 'export is current'
    node tools/export.mjs --check
    if ($LASTEXITCODE) {
        # Another session may have uncommitted edits in src/. The export is still usable if it matches what git has.
        node tools/export.mjs --check --index
        if ($LASTEXITCODE) { throw 'The export is older than the game source: run `npm run export`.' }
        Write-Warning 'Files in src/ have uncommitted changes that are not exported yet. Building from the export of the committed source.'
    }
    if (-not (Test-Path (Join-Path $PSScriptRoot 'export/z0_stone.glb'))) { throw 'Grey-box meshes are missing: run `npm run export`.' }

    Step 'data and fonts'
    uv run --quiet --with fonttools python unreal/scripts/install_data.py
    if ($LASTEXITCODE) { throw 'install_data.py failed' }

    if (-not $SkipChecks) {
        Step 'simulation checks (level answers, 200 bot runs per skill)'
        cmd /c "`"$PSScriptRoot\tools\simcheck\build.cmd`"" | Select-Object -Last 1
        if ($LASTEXITCODE) { throw 'simcheck did not compile' }
        New-Item -ItemType Directory -Force (Join-Path $root 'checks') | Out-Null
        & "$PSScriptRoot\tools\simcheck\build\simcheck.exe" unreal/export checks --golden --bot 200 | Select-Object -Last 1
        if (-not (Select-String -LiteralPath (Join-Path $root 'checks/m1-golden.json') -Pattern '"passed": true' -Quiet)) { throw 'C++ level functions disagree with the web game: see checks/m1-golden.json' }
        node tools/bot-compare.mjs
        if ($LASTEXITCODE) { throw 'Bot results differ from the web baseline: see checks/m1-bot-compare.json' }
    }

    Step 'editor module'
    & "$Engine/Engine/Build/BatchFiles/Build.bat" BhasmaEditor Win64 Development $project -WaitMutex -NoHotReloadFromIDE | Select-Object -Last 3
    if ($LASTEXITCODE) { throw 'Editor module build failed' }

    if (-not $SkipContent) {
        Step 'meshes and materials (editor Python)'
        if (Test-Path $assets) { Remove-Item $assets }
        $script = (Join-Path $PSScriptRoot 'scripts/build_content.py').Replace('\', '/')
        $log = Join-Path $PSScriptRoot 'Bhasma/Saved/Logs/build-content.log'
        $p = Start-Process "$Engine/Engine/Binaries/Win64/UnrealEditor-Cmd.exe" -ArgumentList @("`"$project`"", '-run=pythonscript', "-script=`"$script`"", '-unattended', '-nosplash', "-abslog=`"$log`"") -WindowStyle Hidden -PassThru
        $p.WaitForExit()
        if (-not (Test-Path $assets)) { throw "build_content.py wrote no assets.json; see $log" }
        $count = (Get-Content $assets -Raw | ConvertFrom-Json).parts.Count
        $want = (Get-Content (Join-Path $PSScriptRoot 'export/parts.json') -Raw | ConvertFrom-Json).Count
        if ($count -ne $want) { throw "Imported $count of $want meshes; see $log" }
    } elseif (-not (Test-Path $assets)) { throw 'No imported content yet: run without -SkipContent.' }

    if ($Package) {
        Step 'package (build, cook, stage, pak)'
        & "$Engine/Engine/Build/BatchFiles/RunUAT.bat" BuildCookRun "-project=$project" -noP4 -platform=Win64 -clientconfig=Development -target=Bhasma -build -cook -stage -pak -archive "-archivedirectory=$PSScriptRoot/build" -unattended -utf8output | Select-Object -Last 6
        if ($LASTEXITCODE) { throw 'Packaging failed' }
        if (-not (Test-Path (Join-Path $PSScriptRoot 'build/Windows/Bhasma/Binaries/Win64/Bhasma.exe'))) { throw 'Packaging reported success but wrote no Bhasma.exe' }
    }
    Step 'done'
} finally { Pop-Location }
