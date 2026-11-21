# Renders the fixed views of a level with the editor's game mode (no cook, no package) and prints where they are.
#   unreal/shots.ps1                 level 1, the views in unreal/art/l1/shots.json, 1920x1080, off screen
#   unreal/shots.ps1 -Watch          keeps running: edit look.json or scene.json, then touch shots.json to render again
#   unreal/shots.ps1 -Grey           the grey-box look, for comparison
# Needs the editor module built (unreal/build.ps1). One Unreal job at a time on this machine.
param([int]$Level = 1, [string]$Engine = 'I:/Epic/UE_5.8', [int]$Width = 1920, [int]$Height = 1080, [string]$Out, [string]$Shots, [switch]$Watch, [switch]$Grey, [switch]$Window, [switch]$Packaged, [int]$TimeoutSec = 1500)
$ErrorActionPreference = 'Stop'
$project = Join-Path $PSScriptRoot 'Bhasma/Bhasma.uproject'
$art = (Join-Path $PSScriptRoot 'art').Replace('\', '/')
if (-not $Shots) { $Shots = "$art/l$Level/shots.json" }
if (-not $Out) { $Out = (Join-Path $PSScriptRoot "art-src/shots/l$Level").Replace('\', '/') }
New-Item -ItemType Directory -Force $Out | Out-Null
# the list is copied with the output folder written into it, so the tracked file names no machine path
$job = Get-Content $Shots -Raw | ConvertFrom-Json
$job | Add-Member -NotePropertyName out -NotePropertyValue $Out -Force
$jobFile = "$Out/_job.json"
[IO.File]::WriteAllText($jobFile, ($job | ConvertTo-Json -Depth 6), (New-Object Text.UTF8Encoding($false)))
Remove-Item "$Out/done.txt" -ErrorAction SilentlyContinue
. (Join-Path $PSScriptRoot 'cache-path.ps1')
$log = Join-Path $PSScriptRoot 'Bhasma/Saved/Logs/shots.log'
$exe = "$Engine/Engine/Binaries/Win64/UnrealEditor.exe"
$a = @("`"$project`"", '/Engine/Maps/Entry', '-game', "-BhasmaArtDir=`"$art`"")
if ($Packaged) { # the cooked game with the look and scene that were staged with it
    $exe = Join-Path $PSScriptRoot 'build/Windows/Bhasma/Binaries/Win64/Bhasma.exe'
    if (-not (Test-Path $exe)) { throw 'No packaged build: unreal/build.ps1 -Package' }
    $a = @()
}
$a += @('-windowed', "-ResX=$Width", "-ResY=$Height", '-ForceRes', '-nosplash', '-unattended', '-nosound', "-BhasmaLevel=$Level", "-BhasmaShots=`"$jobFile`"", "-abslog=`"$log`"")
if (-not $Window) { $a += '-RenderOffScreen' }
if ($Watch) { $a += '-BhasmaShotsWatch' }
if ($Grey) { $a += '-BhasmaGrey' }
$p = Start-Process $exe -ArgumentList $a -PassThru
if ($Watch) { "watching (pid $($p.Id)); stop it with: Stop-Process -Id $($p.Id)"; $p.Id | Set-Content (Join-Path $Out '_pid.txt'); return }
if (-not $p.WaitForExit($TimeoutSec * 1000)) { Stop-Process -Id $p.Id -Force; throw "No result after $TimeoutSec s: see $log" }
if (-not (Test-Path "$Out/done.txt")) { throw "The run ended without rendering: see $log" }
Get-Content "$Out/done.txt"
"views: $Out"
