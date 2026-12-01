$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path $PSScriptRoot -Parent
$extensionRoot = Join-Path $projectRoot 'quickdraw-sidepanel'
$manifest = Get-Content -LiteralPath (Join-Path $extensionRoot 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$outputDir = Join-Path $projectRoot 'dist'
New-Item -ItemType Directory -Path $outputDir -Force | Out-Null
$archive = Join-Path $outputDir "quickdraw-sidepanel-v$($manifest.version).zip"
# Package only current runtime entry points, modules, assets and licenses.
# Legacy root scripts and smoke tests are retained in source, not shipped.
$runtimeNames = @('manifest.json','background.js','sidepanel.html','sidepanel.css','help.html','help.css','ai-visual-editor.html','ai-visual-editor.css','ai-visual-modal.css','opencv-sandbox.html','LICENSE_QUICKDRAW.txt','LICENSE_OPENCV.txt','src','vendor','icons')
$files = @($runtimeNames | ForEach-Object { Join-Path $extensionRoot $_ })
foreach ($file in $files) { if (-not (Test-Path -LiteralPath $file)) { throw "Missing runtime path: $file" } }
Compress-Archive -LiteralPath $files -DestinationPath $archive -Force
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::OpenRead($archive)
try {
  foreach ($name in @(
    'manifest.json',
    'sidepanel.html',
    'help.html',
    'help.css',
    'background.js',
    'ai-visual-editor.html',
    'ai-visual-editor.css',
    'ai-visual-modal.css',
    'opencv-sandbox.html',
    'src/core/core-utils.js',
    'src/core/document-model.js',
    'src/core/storage.js',
    'src/core/zip-utils.js',
    'src/canvas/sidepanel.js',
    'src/canvas/editing-tools.js',
    'src/canvas/mindmap-xmind.js',
    'src/canvas/pptx-export.js',
    'src/canvas/svg-import.js',
    'src/services/update-checker.js',
    'src/services/koukoutu-client.js',
    'src/services/opencv-sandbox.js',
    'src/ai/ai-protocol.js',
    'src/ai/ai-router.js',
    'src/ai/providers/ai-gemini-provider.js',
    'src/ai/content/gemini-content.js',
    'src/ai/visual/ai-visual-editor.js',
    'src/ai/visual/ai-visual-core.js',
    'src/ai/visual/ai-visual-mentions.js',
    'src/ai/visual/ai-visual-transfer.js',
    'vendor/koukoutu-recaptcha.wasm',
    'vendor/opencv-4.13.0.js'
  )) {
    if (-not ($zip.Entries | Where-Object { $_.FullName.Replace('\','/') -eq $name })) { throw "Missing ZIP entry: $name" }
  }
  if ($zip.Entries | Where-Object { $_.FullName -match '(^|/)(\.git|tests|node_modules|dist|log)(/|$)|\.test\.js$|\-ui-smoke\.py$|VISUAL_EDITING_PLAN\.md$' }) { throw 'Unexpected development files in ZIP' }
} finally { $zip.Dispose() }
$hash = (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant()
Set-Content -LiteralPath (Join-Path $outputDir 'SHA256SUMS.txt') -Value "$hash  $([IO.Path]::GetFileName($archive))" -Encoding utf8
Write-Output "Package: $archive"
Write-Output "SHA256: $hash"
