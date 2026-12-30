<#
.SYNOPSIS
  Servidor HTTP local zero-instalação (Windows PowerShell) para testar o PWA no PC e no Android na mesma rede Wi-Fi.
#>
param(
  [int]$Port = 8080
)

$Root = [System.IO.Path]::GetFullPath((Split-Path -Parent $MyInvocation.MyCommand.Path))
$RootPrefix = $Root.TrimEnd('\') + '\'
$MimeTypes = @{
  '.html'        = 'text/html; charset=utf-8'
  '.js'          = 'application/javascript; charset=utf-8'
  '.css'         = 'text/css; charset=utf-8'
  '.json'        = 'application/json; charset=utf-8'
  '.webmanifest' = 'application/manifest+json; charset=utf-8'
  '.png'         = 'image/png'
  '.svg'         = 'image/svg+xml'
  '.ico'         = 'image/x-icon'
}

$Listener = New-Object System.Net.HttpListener
$Listener.Prefixes.Add("http://+:$Port/")

try {
  $Listener.Start()
} catch {
  # Fallback para localhost caso não tenha permissão de bind em '+'
  $Listener = New-Object System.Net.HttpListener
  $Listener.Prefixes.Add("http://localhost:$Port/")
  $Listener.Start()
  Write-Host "[Aviso] Rodando apenas em localhost. Para acessar pelo celular via Wi-Fi, execute o PowerShell como Administrador ou hospede grátis no Netlify Drop." -ForegroundColor Yellow
}

$LocalIPs = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
  Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } |
  Select-Object -ExpandProperty IPAddress

Write-Host ""
Write-Host "Cartao -> Sheets PWA rodando!" -ForegroundColor Green
Write-Host "  No computador: http://localhost:$Port" -ForegroundColor Cyan
foreach ($ip in $LocalIPs) {
  Write-Host "  No celular (mesmo Wi-Fi): http://${ip}:$Port" -ForegroundColor Cyan
}
Write-Host "Pressione Ctrl+C para encerrar." -ForegroundColor DarkGray
Write-Host ""

try {
  while ($Listener.IsListening) {
    $Context = $Listener.GetContext()
    $ReqPath = [System.Uri]::UnescapeDataString($Context.Request.Url.AbsolutePath)
    if ($ReqPath -eq '/') { $ReqPath = '/index.html' }

    $SafeRelative = $ReqPath.TrimStart('/').Replace('/', '\')
    $FullPath = [System.IO.Path]::GetFullPath((Join-Path $Root $SafeRelative))

    if (-not $FullPath.StartsWith($RootPrefix, [System.StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path -LiteralPath $FullPath -PathType Leaf)) {
      $Context.Response.StatusCode = 404
      $Bytes = [System.Text.Encoding]::UTF8.GetBytes('404 Not Found')
      $Context.Response.OutputStream.Write($Bytes, 0, $Bytes.Length)
      $Context.Response.Close()
      continue
    }

    $Ext = [System.IO.Path]::GetExtension($FullPath).ToLowerInvariant()
    $Context.Response.ContentType = if ($MimeTypes.ContainsKey($Ext)) { $MimeTypes[$Ext] } else { 'application/octet-stream' }
    $Context.Response.Headers.Add('Cache-Control', 'no-cache')
    $Bytes = [System.IO.File]::ReadAllBytes($FullPath)
    $Context.Response.ContentLength64 = $Bytes.Length
    $Context.Response.OutputStream.Write($Bytes, 0, $Bytes.Length)
    $Context.Response.Close()
  }
} finally {
  $Listener.Stop()
  $Listener.Close()
}
