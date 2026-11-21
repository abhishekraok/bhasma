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
$levels = @((Get-Content (Join-Path $PSScriptRoot 'export/manifest.json') -Raw | ConvertFrom-Json).levels)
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
    foreach ($n in $levels) { if (-not (Test-Path (Join-Path $PSScriptRoot "export/l$n/z0_stone.glb"))) { throw "Grey-box meshes of level $n are missing: run ``npm run export``." } }

    Step 'data and fonts'
    uv run --quiet --with fonttools python unreal/scripts/install_data.py
    if ($LASTEXITCODE) { throw 'install_data.py failed' }

    if (-not $SkipChecks) {
        Step 'simulation checks (level answers, 200 bot runs per skill, each level)'
        cmd /c "`"$PSScriptRoot\tools\simcheck\build.cmd`"" | Select-Object -Last 1
        if ($LASTEXITCODE) { throw 'simcheck did not compile' }
        New-Item -ItemType Directory -Force (Join-Path $root 'checks') | Out-Null
        foreach ($n in $levels) {
            $tag = if ($n -eq 1) { 'm1' } else { "l$n" } # level 1 keeps the file names it had before there were two
            $sim = & "$PSScriptRoot\tools\simcheck\build\simcheck.exe" unreal/export checks --level $n --golden --flow --bot 200
            $sim | Select-Object -Last 2
            if (-not ($sim -match '^flow: .*: ok$')) { throw "Level ${n}: the end of the level does not go where it should (simcheck --flow)" }
            if (-not (Select-String -LiteralPath (Join-Path $root "checks/$tag-golden.json") -Pattern '"passed": true' -Quiet)) { throw "Level ${n}: C++ level functions disagree with the web game: see checks/$tag-golden.json" }
            node tools/bot-compare.mjs --level $n | Select-Object -Last 1
            if ($LASTEXITCODE) { throw "Level ${n}: bot results differ from the web baseline: see checks/$tag-bot-compare.json" }
        }
    }

    Step 'editor module'
    & "$Engine/Engine/Build/BatchFiles/Build.bat" BhasmaEditor Win64 Development $project -WaitMutex -NoHotReloadFromIDE | Select-Object -Last 3
    if ($LASTEXITCODE) { throw 'Editor module build failed' }

    if (-not $SkipContent) {
        Step 'meshes and materials (editor Python)'
        if (Test-Path $assets) { Remove-Item $assets }
        # start from no meshes, so that a part the export no longer has is not cooked into the game
        $scene = Join-Path $PSScriptRoot 'Bhasma/Content/Scene'
        if (Test-Path $scene) { Remove-Item $scene -Recurse -Force }
        $script = (Join-Path $PSScriptRoot 'scripts/build_content.py').Replace('\', '/')
        $log = Join-Path $PSScriptRoot 'Bhasma/Saved/Logs/build-content.log'
        $p = Start-Process "$Engine/Engine/Binaries/Win64/UnrealEditor-Cmd.exe" -ArgumentList @("`"$project`"", '-run=pythonscript', "-script=`"$script`"", '-unattended', '-nosplash', "-abslog=`"$log`"") -WindowStyle Hidden -PassThru
        $p.WaitForExit()
        if (-not (Test-Path $assets)) { throw "build_content.py wrote no assets.json; see $log" }
    } elseif (-not (Test-Path $assets)) { throw 'No imported content yet: run without -SkipContent.' }
    # every level's meshes must be listed, also when an older import is reused
    $listed = (Get-Content $assets -Raw | ConvertFrom-Json).levels
    foreach ($n in $levels) {
        $count = ($listed."$n").Count # no @(): ConvertFrom-Json hands an array over as one object
        $want = (Get-Content (Join-Path $PSScriptRoot "export/l$n/parts.json") -Raw | ConvertFrom-Json).Count
        if ($count -ne $want) { throw "Level ${n}: $count of $want meshes are imported. Run without -SkipContent; the import log is Bhasma/Saved/Logs/build-content.log" }
    }

    if ($Package) {
        Step 'package (build, cook, stage, pak)'
        & "$Engine/Engine/Build/BatchFiles/RunUAT.bat" BuildCookRun "-project=$project" -noP4 -platform=Win64 -clientconfig=Development -target=Bhasma -build -cook -stage -pak -archive "-archivedirectory=$PSScriptRoot/build" -unattended -utf8output | Select-Object -Last 6
        if ($LASTEXITCODE) { throw 'Packaging failed' }
        if (-not (Test-Path (Join-Path $PSScriptRoot 'build/Windows/Bhasma/Binaries/Win64/Bhasma.exe'))) { throw 'Packaging reported success but wrote no Bhasma.exe' }
    }
    Step 'done'
} finally { Pop-Location }
