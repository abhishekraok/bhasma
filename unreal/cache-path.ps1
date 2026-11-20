# Dot-sourced by build.ps1 and run.ps1.
# On this machine Unreal's shared cache folder (%LOCALAPPDATA%\UnrealEngine\Common\DerivedDataCache) is a
# junction to another drive. New folders made through that junction did not appear (seen 2026-11-19: the
# create call succeeds, the folder is not there), which fails the cook's Zen store with "Failed to establish
# oplog on the ZenServer". Unreal's own override points both the cache and the Zen store at the real folder.
$bhCache = Get-Item (Join-Path $env:LOCALAPPDATA 'UnrealEngine/Common/DerivedDataCache') -ErrorAction SilentlyContinue
if ($bhCache -and $bhCache.LinkType -eq 'Junction' -and -not [Environment]::GetEnvironmentVariable('UE-LocalDataCachePath')) {
    $bhTarget = @($bhCache.Target)[0]
    if ($bhTarget -and (Test-Path $bhTarget)) {
        [Environment]::SetEnvironmentVariable('UE-LocalDataCachePath', $bhTarget, 'Process')
        $bhZen = Join-Path $bhTarget 'Zen'
        if (Test-Path $bhZen) { [Environment]::SetEnvironmentVariable('UE-ZenDataPath', $bhZen, 'Process') }
        Write-Output "Unreal cache: using $bhTarget directly instead of the junction."
    }
}
