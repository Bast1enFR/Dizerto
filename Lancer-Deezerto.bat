@echo off
setlocal
set "EXE=%~dp0src\Deezerto.App\bin\Release\net10.0-windows10.0.19041.0\Dizerto.exe"

if not exist "%EXE%" (
    echo Compilation de Dizerto en mode Release...
    pushd "%~dp0ui"
    call pnpm run build
    popd
    pushd "%~dp0src\Deezerto.App"
    dotnet build -c Release
    popd
)

if exist "%EXE%" (
    start "" "%EXE%"
) else (
    echo Impossible de trouver ou compiler Dizerto.
    pause
)
