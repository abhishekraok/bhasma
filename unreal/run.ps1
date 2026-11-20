# Runs the game once with the given flags in a throwaway user folder and waits for it to exit.
# Used by the smoke test and for look-dev captures. Prints the folder that holds reports and screenshots.
#   unreal/run.ps1 -GameArgs '-BhasmaSkip -BhasmaShotAt=3 -BhasmaExitAt=5' [-Packaged] [-Show]
param([string]$GameArgs = '', [switch]$Packaged, [switch]$Show, [int]$TimeoutSeconds = 300,
    [string]$Engine = 'I:/Epic/UE_5.8', [string]$Name = 'dev')
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'cache-path.ps1') | Out-Null
$project = Join-Path $PSScriptRoot 'Bhasma/Bhasma.uproject'
$packagedExe = Join-Path $PSScriptRoot 'build/Windows/Bhasma/Binaries/Win64/Bhasma.exe'
$userDir = Join-Path $PSScriptRoot ('smoke-runs/' + $Name + '-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Force $userDir | Out-Null
if ($Packaged) {
    if (-not (Test-Path $packagedExe)) { throw "No packaged build at $packagedExe. Run unreal/build.ps1 -Package." }
    $exe = $packagedExe; $argList = @()
} else {
    $exe = Join-Path $Engine 'Engine/Binaries/Win64/UnrealEditor.exe'; $argList = @("`"$project`"", '-game')
}
$argList += @('-windowed', '-ResX=1600', '-ResY=900', '-unattended', '-nosplash', "-UserDir=`"$userDir`"") + ($GameArgs -split ' ' | Where-Object { $_ })
$style = if ($Show) { 'Normal' } else { 'Hidden' }
$process = Start-Process $exe -ArgumentList $argList -WindowStyle $style -PassThru
if (-not $process.WaitForExit($TimeoutSeconds * 1000)) {
    $process.Kill(); $null = $process.WaitForExit(10000)   # this process belongs to this run only
    Write-Output "timed-out $userDir"; exit 2
}
Write-Output "exit=$($process.ExitCode) $userDir"
exit $process.ExitCode
