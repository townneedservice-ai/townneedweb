$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$rootFull = [System.IO.Path]::GetFullPath($root).TrimEnd([System.IO.Path]::DirectorySeparatorChar, [System.IO.Path]::AltDirectorySeparatorChar)
$prefix = 'http://127.0.0.1:4000/'

function Get-MimeType {
  param([string]$Path)
  switch ([System.IO.Path]::GetExtension($Path).ToLowerInvariant()) {
    '.html' { 'text/html; charset=utf-8' }
    '.css' { 'text/css; charset=utf-8' }
    '.js' { 'application/javascript; charset=utf-8' }
    '.json' { 'application/json; charset=utf-8' }
    '.png' { 'image/png' }
    '.jpg' { 'image/jpeg' }
    '.jpeg' { 'image/jpeg' }
    '.svg' { 'image/svg+xml' }
    '.ico' { 'image/x-icon' }
    '.txt' { 'text/plain; charset=utf-8' }
    default { 'application/octet-stream' }
  }
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add($prefix)
$listener.Start()
Write-Host "Prizma Studio serving at $prefix"

try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    try {
      $requestPath = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath)
      if ([string]::IsNullOrWhiteSpace($requestPath) -or $requestPath -eq '/') {
        $requestPath = '/index.html'
      }

      $candidate = [System.IO.Path]::GetFullPath((Join-Path $root ('.' + $requestPath)))
      if (-not $candidate.StartsWith($rootFull, [System.StringComparison]::OrdinalIgnoreCase)) {
        $ctx.Response.StatusCode = 403
        $bytes = [System.Text.Encoding]::UTF8.GetBytes('Forbidden')
        $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
        continue
      }

      if (Test-Path $candidate -PathType Container) {
        $candidate = Join-Path $candidate 'index.html'
      }

      if (-not (Test-Path $candidate -PathType Leaf)) {
        $ctx.Response.StatusCode = 404
        $bytes = [System.Text.Encoding]::UTF8.GetBytes('Not found')
        $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
        continue
      }

      $bytes = [System.IO.File]::ReadAllBytes($candidate)
      $ctx.Response.ContentType = Get-MimeType -Path $candidate
      $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
    } catch {
      $ctx.Response.StatusCode = 500
      $message = [System.Text.Encoding]::UTF8.GetBytes($_.Exception.Message)
      $ctx.Response.OutputStream.Write($message, 0, $message.Length)
    } finally {
      $ctx.Response.OutputStream.Close()
    }
  }
} finally {
  $listener.Stop()
  $listener.Close()
}
