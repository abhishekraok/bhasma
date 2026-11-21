# Lets the bot play in the editor's game mode (no cook) and saves a picture every few seconds of game time.
#   unreal/action.ps1                       level 1 from the start, 60 s, a picture every 4 s
#   unreal/action.ps1 -FromWell -Seconds 50 the boss fight
# Silent and off screen. Pictures: unreal/art-src/shots/action. One Unreal job at a time on this machine.
param([int]$Level = 1, [int]$Seconds = 60, [double]$Every = 4, [switch]$FromWell, [string]$Skill = 'good', [string]$Engine = 'I:/Epic/UE_5.8', [int]$Width = 1920, [int]$Height = 1080, [switch]$Packaged)
$ErrorActionPreference = 'Stop'
$project = Join-Path $PSScriptRoot 'Bhasma/Bhasma.uproject'
$art = (Join-Path $PSScriptRoot 'art').Replace('\', '/')
. (Join-Path $PSScriptRoot 'cache-path.ps1')
$log = Join-Path $PSScriptRoot 'Bhasma/Saved/Logs/action.log'
$exe = "$Engine/Engine/Binaries/Win64/UnrealEditor.exe"
$a = @("`"$project`"", '/Engine/Maps/Entry', '-game', "-BhasmaArtDir=`"$art`"")
$saved = Join-Path $PSScriptRoot 'Bhasma/Saved/BhasmaReview/action'
if ($Packaged) { $exe = Join-Path $PSScriptRoot 'build/Windows/Bhasma/Binaries/Win64/Bhasma.exe'; $a = @(); $saved = Join-Path $PSScriptRoot 'build/Windows/Bhasma/Saved/BhasmaReview/action' }
$a += @('-windowed', "-ResX=$Width", "-ResY=$Height", '-ForceRes', '-nosplash', '-unattended', '-nosound', '-RenderOffScreen', "-BhasmaLevel=$Level", "-BhasmaBot=$Skill", '-BhasmaSkip',
    "-BhasmaShotEvery=$Every", "-BhasmaExitAt=$Seconds", "-BhasmaMaxSeconds=$($Seconds + 30)", "-abslog=`"$log`"")
if ($FromWell) { $a += '-BhasmaFrom=well' }
if (Test-Path $saved) { Remove-Item "$saved\*.png" -ErrorAction SilentlyContinue }
$p = Start-Process $exe -ArgumentList $a -PassThru
if (-not $p.WaitForExit(($Seconds * 3 + 240) * 1000)) { Stop-Process -Id $p.Id -Force; throw "No end after $($Seconds * 3 + 240) s: see $log" }
$out = Join-Path $PSScriptRoot 'art-src/shots/action'
New-Item -ItemType Directory -Force $out | Out-Null
Remove-Item "$out\*.png" -ErrorAction SilentlyContinue
Copy-Item "$saved\*.png" $out
"$((Get-ChildItem "$out\*.png").Count) pictures in $out"
