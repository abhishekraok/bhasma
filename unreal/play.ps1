# Starts the Unreal version of Bhasma, or runs its smoke test.
#   unreal/play.cmd           play (the packaged build if there is one, else the project through the editor).
#                             The start menu lists the levels; -Level 2 opens it on the second.
#   unreal/play.cmd -Demo     the game plays itself: the bot runs a whole level in real time (about
#                             6 minutes at the default skill, a new seed each time), then hands the
#                             controls back, as the web game's ?demo does.
#                             -Skill novice|average|good picks how well it plays, -Level which level.
#                             Alt+F4 closes the game.
#   unreal/play.cmd -Smoke    automated runs of the packaged build, each in a throwaway user folder. Per level:
#                               1. the bot plays the whole level at 8x speed and must clear it
#                               2. the bot fights the boss from the last fire in real time for 45 s
#                             Then two runs that start on level 1 and must end on level 2: one presses its way
#                             through the start menu, one moves there directly and fights the boss.
#                             Each must exit 0 and leave a fresh JSON report with "passed": true.
param([switch]$Smoke, [switch]$Demo, [ValidateSet('novice', 'average', 'good')][string]$Skill = 'good', [int]$Level = 1,
    [string]$Engine = 'I:/Epic/UE_5.8', [int]$TimeoutSeconds = 300)
$ErrorActionPreference = 'Stop'
$project = Join-Path $PSScriptRoot 'Bhasma/Bhasma.uproject'
$packaged = Join-Path $PSScriptRoot 'build/Windows/Bhasma/Binaries/Win64/Bhasma.exe'
$launcher = Join-Path $PSScriptRoot 'build/Windows/Bhasma.exe'

if (-not $Smoke) {
    # Progress is not saved yet, so there is no user folder to protect.
    $gameArgs = @()
    if ($Level -ne 1) { $gameArgs += "-BhasmaLevel=$Level" }
    if ($Demo) { $gameArgs += @('-BhasmaDemo', "-BhasmaBot=$Skill", "-BhasmaSeed=$(Get-Random -Maximum 1000000)") }
    if (Test-Path $launcher) {
        if ($gameArgs) { Start-Process $launcher -ArgumentList $gameArgs } else { Start-Process $launcher }
    } elseif (Test-Path (Join-Path $PSScriptRoot 'Bhasma/Binaries/Win64/UnrealEditor-Bhasma.dll')) {
        Write-Warning 'No packaged build: running the project through the editor. unreal/build.ps1 -Package makes one.'
        Start-Process (Join-Path $Engine 'Engine/Binaries/Win64/UnrealEditor.exe') -ArgumentList (@("`"$project`"", '-game') + $gameArgs)
    } else { throw 'Nothing to run yet: unreal/build.ps1 first.' }
    return
}

if (-not (Test-Path $packaged)) { throw "No packaged build at $packaged. Run unreal/build.ps1 -Package." }
$checks = Join-Path (Split-Path $PSScriptRoot -Parent) 'checks/m1-smoke'
New-Item -ItemType Directory -Force $checks | Out-Null
# level 1 keeps the report names it had before there were two levels
$stages = @(
    @{ Name = 'full'; Report = 'smoke-full.json'; Args = '-BhasmaBot=average -BhasmaSpeed=8 -BhasmaSeed=20261119 -BhasmaShotAt=150 -BhasmaReport=smoke-full.json' },
    @{ Name = 'boss'; Report = 'smoke-boss.json'; Args = '-BhasmaBot=good -BhasmaFrom=well -BhasmaSeed=20261119 -BhasmaMaxSeconds=45 -BhasmaShotAt=24 -BhasmaReport=smoke-boss.json' },
    @{ Name = 'l2-full'; Report = 'smoke-l2-full.json'; Args = '-BhasmaLevel=2 -BhasmaBot=average -BhasmaSpeed=8 -BhasmaSeed=20261119 -BhasmaShotAt=60 -BhasmaReport=smoke-l2-full.json' },
    @{ Name = 'l2-boss'; Report = 'smoke-l2-boss.json'; Args = '-BhasmaLevel=2 -BhasmaBot=good -BhasmaFrom=well -BhasmaSeed=20261119 -BhasmaMaxSeconds=45 -BhasmaShotAt=30 -BhasmaReport=smoke-l2-boss.json' },
    # works the start menu: one press to the right, then confirm; the report must come from level 2
    @{ Name = 'menu'; Report = 'smoke-menu.json'; Level = 2; Args = '-BhasmaMenuTest=2 -BhasmaExitAt=6 -BhasmaReport=smoke-menu.json' },
    # starts on level 1 and moves to level 2 as the start menu does; the report must come from level 2
    @{ Name = 'travel'; Report = 'smoke-travel.json'; Level = 2; Args = '-BhasmaTravelTo=2 -BhasmaBot=good -BhasmaFrom=well -BhasmaSeed=20261119 -BhasmaMaxSeconds=25 -BhasmaReport=smoke-travel.json' })
foreach ($stage in $stages) {
    $started = [DateTime]::UtcNow
    $out = & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'run.ps1') -Packaged -GameArgs $stage.Args -Name ('smoke-' + $stage.Name) -TimeoutSeconds $TimeoutSeconds
    $code = $LASTEXITCODE
    $userDir = ($out | Select-Object -Last 1) -replace '^\S+\s+', ''
    $reportPath = Join-Path $userDir ('Saved/BhasmaReview/' + $stage.Report)
    $passed = $false; $why = $null
    try {
        $file = Get-Item -LiteralPath $reportPath
        if ($file.LastWriteTimeUtc -lt $started.AddSeconds(-2)) { throw 'Report predates this run.' }
        $report = Get-Content -LiteralPath $reportPath -Raw | ConvertFrom-Json
        $passed = $report.passed -is [bool] -and $report.passed
        if (-not $passed) { $why = 'Failed: ' + ($report.failures -join '; ') }
        elseif ($stage.Level -and $report.level -ne $stage.Level) { $passed = $false; $why = "The report is from level $($report.level), not level $($stage.Level)." }
        Copy-Item -LiteralPath $reportPath -Destination $checks -Force
        $shot = [IO.Path]::ChangeExtension($reportPath, '.png')
        if (Test-Path -LiteralPath $shot) { Copy-Item -LiteralPath $shot -Destination $checks -Force }
    } catch { $why = $_.Exception.Message }
    Write-Output "$($stage.Name): exit=$code report_passed=$passed $reportPath"
    if ($code -ne 0 -or -not $passed) { throw "Smoke stage '$($stage.Name)' failed. $why See $userDir" }
}
Write-Output "Smoke passed. Reports and screenshots: $checks"
