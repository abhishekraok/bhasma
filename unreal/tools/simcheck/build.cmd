@echo off
rem Builds simcheck.exe (the simulation core plus its checks) with MSVC, no Unreal needed.
rem   build.cmd            full build
rem   build.cmd level      level functions only (golden check), while the rest is being written
setlocal
rem Set VCVARS yourself if the Visual Studio build tools live elsewhere.
if not defined VCVARS set "VCVARS=I:\BuildTools\VS2022\VC\Auxiliary\Build\vcvars64.bat"
call "%VCVARS%" >nul || exit /b 1
set "SIM=%~dp0..\..\Bhasma\Source\Bhasma\Sim"
set "OUT=%~dp0build"
if not exist "%OUT%" mkdir "%OUT%"
set "SRC=%~dp0simcheck.cpp %SIM%\BhCore.cpp %SIM%\BhLevel.cpp"
set "DEF="
if "%1"=="level" (set "DEF=/DSIMCHECK_LEVEL_ONLY") else (set "SRC=%SRC% %SIM%\BhGame.cpp %SIM%\BhBot.cpp %SIM%\BhRig.cpp")
cl /nologo /std:c++20 /O2 /EHsc /W4 /WX /wd4100 /fp:precise %DEF% /Fo"%OUT%\\" /Fe"%OUT%\simcheck.exe" %SRC% || exit /b 1
echo built %OUT%\simcheck.exe
