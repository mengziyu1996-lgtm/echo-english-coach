param(
    [string]$WorkDir = (Join-Path $env:TEMP "EchoEnglishBuild"),
    [string]$OutFile = (Join-Path $PSScriptRoot '..\..\Echo.exe'),
    [switch]$TestApp
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$RootPath = (Resolve-Path -LiteralPath "$PSScriptRoot\..").Path
$OutFile = [IO.Path]::GetFullPath($OutFile)
$WorkDir = [IO.Path]::GetFullPath($WorkDir)
New-Item -ItemType Directory -Path $WorkDir -Force | Out-Null
$archive=Join-Path $WorkDir 'webview2.zip'
if (-not (Test-Path -LiteralPath $archive)) {
    Invoke-WebRequest -Uri 'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.3405.78/microsoft.web.webview2.1.0.3405.78.nupkg' -OutFile $archive
}
if ((Get-FileHash -Algorithm SHA256 -LiteralPath $archive).Hash -ne 'D035807B2AABA871E8C014759626F566E96934E6CE6F0587056EE81D5228C373') {
    throw 'Unexpected WebView2 SDK hash'
}
$SdkDir=Join-Path $WorkDir 'sdk'
Expand-Archive -LiteralPath $archive -DestinationPath $SdkDir -Force
$Core=Join-Path $SdkDir 'lib\net462\Microsoft.Web.WebView2.Core.dll'
$Forms=Join-Path $SdkDir 'lib\net462\Microsoft.Web.WebView2.WinForms.dll'
$Loader=Join-Path $SdkDir 'runtimes\win-x64\native\WebView2Loader.dll'
$bundle=Join-Path $WorkDir 'app.zip'
$Stream=[IO.File]::Open($bundle, [IO.FileMode]::Create)
$Zip=[IO.Compression.ZipArchive]::new($Stream,[IO.Compression.ZipArchiveMode]::Create)
function Add-EchoAsset([string]$Source,[string]$Name) {
    [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($Zip,$Source,$Name.Replace('\','/'),[IO.Compression.CompressionLevel]::Optimal) | Out-Null
}
try {
    foreach($folder in @('public','src')) {
        foreach($file in (Get-ChildItem -LiteralPath (Join-Path $RootPath $folder) -Recurse -File | Sort-Object FullName)) {
            if ($file.Extension -in @('.js','.html','.svg','.css','.mp3')) {
                Add-EchoAsset $file.FullName $file.FullName.Substring($RootPath.Length+1)
            }
        }
    }
    Add-EchoAsset "$RootPath\package.json" 'package.json'
    foreach($file in @($Core,$Forms,$Loader)) { Add-EchoAsset $file ([IO.Path]::GetFileName($file)) }
    Add-EchoAsset "$SdkDir\LICENSE.txt" 'WebView2-LICENSE.txt'
    Add-EchoAsset "$SdkDir\NOTICE.txt" 'WebView2-NOTICE.txt'
} finally { $Zip.Dispose(); $Stream.Dispose() }
$Csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$Speech = Join-Path (Split-Path -Parent $Csc) 'WPF\System.Speech.dll'
$Params = @('/nologo','/target:winexe','/optimize+','/platform:x64','/codepage:65001',"/out:$OutFile","/win32icon:$PSScriptRoot\Echo.ico","/win32manifest:$PSScriptRoot\Echo.manifest",
    "/resource:$bundle,Echo.zip", '/r:System.Windows.Forms.dll','/r:System.Drawing.dll','/r:System.IO.Compression.dll',"/r:$Forms","/r:$Core")
if($TestApp){ $Params+=@('/define:ECHO_TEST',"$PSScriptRoot\Smoke.cs") }
$Params+=@("/r:$Speech","$PSScriptRoot\Voice.cs","$PSScriptRoot\GeminiLauncher.cs","$PSScriptRoot\Program.cs")
& $Csc @Params
if($LASTEXITCODE -ne 0) {throw 'Failed to build Echo'}
Get-Item -LiteralPath $OutFile | Select-Object FullName,Length
