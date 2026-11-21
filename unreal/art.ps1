# Runs one editor Python script of the art pass and shows its ART lines.
#   unreal/art.ps1 build_art            import the CC0 scans into /Game/Art (long the first time)
#   unreal/art.ps1 build_art_mats       build the art materials
# One Unreal job at a time on this machine. The step is judged by the file the script writes.
param([Parameter(Mandatory)][string]$Script, [string]$Engine = 'I:/Epic/UE_5.8', [string[]]$Extra = @())
$ErrorActionPreference = 'Stop'
$project = Join-Path $PSScriptRoot 'Bhasma/Bhasma.uproject'
. (Join-Path $PSScriptRoot 'cache-path.ps1')
$path = (Join-Path $PSScriptRoot "scripts/$Script.py").Replace('\', '/')
if (-not (Test-Path $path)) { throw "No script $path" }
$log = Join-Path $PSScriptRoot "Bhasma/Saved/Logs/$Script.log"
$a = @("`"$project`"", '-run=pythonscript', "-script=`"$path`"", '-unattended', '-nosplash', "-abslog=`"$log`"") + $Extra
$p = Start-Process "$Engine/Engine/Binaries/Win64/UnrealEditor-Cmd.exe" -ArgumentList $a -WindowStyle Hidden -PassThru
$p.WaitForExit()
Select-String -LiteralPath $log -Pattern 'ART |Traceback|AssertionError|Error: .*\.py|LogPython: Error' | ForEach-Object { $_.Line -replace '^\[[^\]]*\]\[[^\]]*\]', '' } | Select-Object -Last 60
"log: $log"
