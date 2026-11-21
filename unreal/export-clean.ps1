# Runs `npm run export` on the committed web source while the main folder holds someone's uncommitted edits in src/.
# Makes a throwaway worktree of HEAD, copies in the export tooling as it is on disk (src/export.js, tools/export.mjs,
# tools/browser.mjs), exports there, copies unreal/export back and removes the worktree.
# Prints which exported JSON files changed. Needs Edge; about a minute.
param([string]$Worktree = 'D:\repos\worktrees\bhasma\art-export')
$root = Split-Path $PSScriptRoot -Parent
if (Test-Path $Worktree) { throw "Folder already exists: $Worktree" }
git -C $root worktree add --detach $Worktree HEAD | Out-Null
if (-not (Test-Path "$Worktree\package.json")) { throw 'Could not make the worktree' }
try {
    cmd /c mklink /J "$Worktree\node_modules" "$root\node_modules" | Out-Null
    foreach ($f in 'src\export.js', 'tools\export.mjs', 'tools\browser.mjs') { Copy-Item (Join-Path $root $f) (Join-Path $Worktree $f) -Force }
    Push-Location $Worktree
    cmd /c "npm run export 2>&1" | Select-Object -Last 6
    $ok = $LASTEXITCODE -eq 0
    Pop-Location
    if (-not $ok) { throw 'The export failed; nothing was copied back.' }
    $src = "$Worktree\unreal\export"; $dst = "$root\unreal\export"
    foreach ($f in Get-ChildItem $src -Recurse -File) {
        $rel = $f.FullName.Substring($src.Length + 1); $to = Join-Path $dst $rel
        $isJson = $f.Extension -eq '.json'
        if (-not (Test-Path $to)) { if ($isJson) { "NEW  $rel" } } elseif ($isJson -and (Get-FileHash $f.FullName).Hash -ne (Get-FileHash $to).Hash) { "DIFF $rel" }
        New-Item -ItemType Directory -Force (Split-Path $to -Parent) | Out-Null
        Copy-Item $f.FullName $to -Force
    }
} finally {
    if (Test-Path "$Worktree\node_modules") { cmd /c rmdir "$Worktree\node_modules" }
    git -C $Worktree checkout -- . 2>$null
    git -C $Worktree clean -fdxq 2>$null
    git -C $root worktree remove $Worktree
    if (Test-Path $Worktree) { Write-Warning "Worktree not removed: $Worktree" } else { 'worktree removed' }
}
