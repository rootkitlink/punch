# Генерирует PNG-иконки «Панча» в public/icons без внешних зависимостей.
# Запуск из корня проекта:  powershell -NoProfile -ExecutionPolicy Bypass -File scripts/make-icons.ps1
Add-Type -AssemblyName System.Drawing

$outDir = Join-Path $PSScriptRoot '..\public\icons'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$sand   = [System.Drawing.ColorTranslator]::FromHtml('#E6D5B7')
$navy   = [System.Drawing.ColorTranslator]::FromHtml('#1E223D')
$orange = [System.Drawing.ColorTranslator]::FromHtml('#F54F1B')
$spark  = [System.Drawing.ColorTranslator]::FromHtml('#E6D5B7')

function Get-BurstPoints([float]$cx, [float]$cy, [float]$outer, [float]$inner, [int]$spikes) {
  $pts = New-Object 'System.Collections.Generic.List[System.Drawing.PointF]'
  for ($i = 0; $i -lt $spikes * 2; $i++) {
    $ang = ($i * 180.0 / $spikes - 90.0) * [Math]::PI / 180.0
    $r = if ($i % 2 -eq 0) { $outer } else { $inner }
    $pts.Add([System.Drawing.PointF]::new([float]($cx + $r * [Math]::Cos($ang)), [float]($cy + $r * [Math]::Sin($ang))))
  }
  return $pts.ToArray()
}

function Draw-Icon([int]$size, [string]$name, [double]$contentScale = 1.0, [bool]$rounded = $false) {
  $bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $bmp.SetResolution(96, 96)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.Clear($sand)

  # Логическая система координат: квадрат 512x512 с центром в (0,0).
  $k = ($size / 512.0) * $contentScale
  $g.TranslateTransform([float]($size / 2.0), [float]($size / 2.0))
  $g.ScaleTransform([float]$k, [float]$k)

  if ($rounded) {
    # Тонкая рамка-«стикер» по краю для обычных иконок.
    $pad = 34.0 / $contentScale
    $w = 512.0 / $contentScale - 2 * $pad
    $r = 96.0 / $contentScale
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $d = $r * 2
    $path.AddArc([float](-256 + $pad), [float](-256 + $pad), [float]$d, [float]$d, 180, 90)
    $path.AddArc([float](256 - $pad - $d), [float](-256 + $pad), [float]$d, [float]$d, 270, 90)
    $path.AddArc([float](256 - $pad - $d), [float](256 - $pad - $d), [float]$d, [float]$d, 0, 90)
    $path.AddArc([float](-256 + $pad), [float](256 - $pad - $d), [float]$d, [float]$d, 90, 90)
    $path.CloseFigure()
    $fill = New-Object System.Drawing.SolidBrush($sand)
    $g.FillPath($fill, $path)
    $framePen = New-Object System.Drawing.Pen($navy, [float](18.0 / $contentScale))
    $framePen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
    $g.DrawPath($framePen, $path)
  }

  $g.RotateTransform(-9.0)

  # Тёмно-синяя тень-подложка (смещение вправо-вниз) — фирменный офсет.
  $shadowPts = Get-BurstPoints 14 16 190 142 12
  $shadowBrush = New-Object System.Drawing.SolidBrush($navy)
  $g.FillPolygon($shadowBrush, $shadowPts)

  # Оранжевая «взрывная» звезда с тёмно-синим контуром.
  $burstPts = Get-BurstPoints 0 0 190 142 12
  $burstBrush = New-Object System.Drawing.SolidBrush($orange)
  $g.FillPolygon($burstBrush, $burstPts)
  $outline = New-Object System.Drawing.Pen($navy, 16)
  $outline.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
  $g.DrawPolygon($outline, $burstPts)

  # Песочный круг.
  $circleBrush = New-Object System.Drawing.SolidBrush($spark)
  $g.FillEllipse($circleBrush, -84, -84, 168, 168)
  $circlePen = New-Object System.Drawing.Pen($navy, 14)
  $g.DrawEllipse($circlePen, -84, -84, 168, 168)

  # Восклицательный знак.
  $markPen = New-Object System.Drawing.Pen($navy, 36)
  $markPen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $markPen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $g.DrawLine($markPen, [float]0, [float]-44, [float]0, [float]-2)
  $markBrush = New-Object System.Drawing.SolidBrush($navy)
  $g.FillEllipse($markBrush, -20, 26, 40, 40)

  $g.Dispose()
  $target = Join-Path $outDir $name
  $bmp.Save($target, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  Write-Output ("{0} ({1}px)" -f $name, $size)
}

Draw-Icon 192 'icon-192.png' 1.0 $true
Draw-Icon 512 'icon-512.png' 1.0 $true
Draw-Icon 512 'icon-maskable-512.png' 0.78 $false
Draw-Icon 180 'apple-touch-icon.png' 1.0 $true
Draw-Icon 32  'favicon-32.png' 1.12 $false
