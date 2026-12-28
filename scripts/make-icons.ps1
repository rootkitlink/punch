# Генерирует PNG-иконки «Панча» в public/icons без внешних зависимостей.
# Знак «Разряд»: пузырь реплики с молнией на тёмной неоновой сцене.
# Запуск из корня проекта:  powershell -NoProfile -ExecutionPolicy Bypass -File scripts/make-icons.ps1
Add-Type -AssemblyName System.Drawing

$outDir = Join-Path $PSScriptRoot '..\public\icons'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$bgTop = [System.Drawing.ColorTranslator]::FromHtml('#1B1438')
$bgBottom = [System.Drawing.ColorTranslator]::FromHtml('#070611')
$navy = [System.Drawing.ColorTranslator]::FromHtml('#1E223D')
$orange = [System.Drawing.ColorTranslator]::FromHtml('#F54F1B')
$cream = [System.Drawing.ColorTranslator]::FromHtml('#F8F1E5')

function New-BubblePath([float]$dx = 0, [float]$dy = 0) {
  # Пузырь реплики из логотипа «Разряд», viewBox 512x512.
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $p.AddArc([float](32 + $dx), [float](88 + $dy), [float]128, [float]128, [float]180, [float]90)
  $p.AddArc([float](352 + $dx), [float](88 + $dy), [float]128, [float]128, [float]270, [float]90)
  $p.AddArc([float](352 + $dx), [float](240 + $dy), [float]128, [float]128, [float]0, [float]90)
  $p.AddLine([float](416 + $dx), [float](368 + $dy), [float](268 + $dx), [float](368 + $dy))
  $p.AddLine([float](268 + $dx), [float](368 + $dy), [float](176 + $dx), [float](440 + $dy))
  $p.AddLine([float](176 + $dx), [float](440 + $dy), [float](176 + $dx), [float](368 + $dy))
  $p.AddLine([float](176 + $dx), [float](368 + $dy), [float](96 + $dx), [float](368 + $dy))
  $p.AddArc([float](32 + $dx), [float](240 + $dy), [float]128, [float]128, [float]90, [float]90)
  $p.CloseFigure()
  return $p
}

function Add-Glow($g, [float]$cx, [float]$cy, [float]$rx, [float]$ry, [System.Drawing.Color]$color) {
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $path.AddEllipse([float]($cx - $rx), [float]($cy - $ry), [float]($rx * 2), [float]($ry * 2))
  $brush = New-Object System.Drawing.Drawing2D.PathGradientBrush($path)
  $brush.CenterColor = $color
  $clear = [System.Drawing.Color]::FromArgb(0, $color.R, $color.G, $color.B)
  $brush.SurroundColors = [System.Drawing.Color[]]@($clear)
  $g.FillPath($brush, $path)
  $brush.Dispose()
  $path.Dispose()
}

function Draw-Icon([int]$size, [string]$name, [double]$contentScale = 1.0) {
  $bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $bmp.SetResolution(96, 96)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

  # Фон «Неон-сцены»: тёмный градиент и мягкие фиолетово-коралловые свечения.
  $rect = New-Object System.Drawing.Rectangle(0, 0, $size, $size)
  $bgBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush($rect, $bgTop, $bgBottom, [float]60)
  $g.FillRectangle($bgBrush, $rect)
  $bgBrush.Dispose()

  Add-Glow $g ([float]($size * 0.86)) ([float]($size * 0.06)) ([float]($size * 0.58)) ([float]($size * 0.58)) ([System.Drawing.Color]::FromArgb(130, 124, 92, 255))
  Add-Glow $g ([float]($size * 0.1)) ([float]($size * 0.94)) ([float]($size * 0.54)) ([float]($size * 0.54)) ([System.Drawing.Color]::FromArgb(95, 255, 90, 60))
  Add-Glow $g ([float]($size * 0.78)) ([float]($size * 0.98)) ([float]($size * 0.4)) ([float]($size * 0.4)) ([System.Drawing.Color]::FromArgb(55, 0, 224, 255))

  # Логическая система координат: квадрат 512x512, центр знака в (260,268).
  $k = ($size / 512.0) * $contentScale
  $g.TranslateTransform([float]($size / 2.0), [float]($size / 2.0))
  $g.ScaleTransform([float]$k, [float]$k)
  $g.TranslateTransform([float]-260, [float]-268)

  # Тёмная подложка-тень со смещением вправо-вниз.
  $shadowPath = New-BubblePath 16 16
  $shadowBrush = New-Object System.Drawing.SolidBrush($navy)
  $g.FillPath($shadowBrush, $shadowPath)

  # Коралловый пузырь с тёмно-синим контуром.
  $bubblePath = New-BubblePath 0 0
  $bubbleBrush = New-Object System.Drawing.SolidBrush($orange)
  $g.FillPath($bubbleBrush, $bubblePath)
  $bubblePen = New-Object System.Drawing.Pen($navy, [float]24)
  $bubblePen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
  $g.DrawPath($bubblePen, $bubblePath)

  # Кремовая молния-разряд.
  $boltPts = [System.Drawing.PointF[]]@(
    [System.Drawing.PointF]::new([float]292, [float]140),
    [System.Drawing.PointF]::new([float]184, [float]266),
    [System.Drawing.PointF]::new([float]250, [float]266),
    [System.Drawing.PointF]::new([float]220, [float]350),
    [System.Drawing.PointF]::new([float]344, [float]212),
    [System.Drawing.PointF]::new([float]272, [float]212)
  )
  $boltBrush = New-Object System.Drawing.SolidBrush($cream)
  $g.FillPolygon($boltBrush, $boltPts)
  $boltPen = New-Object System.Drawing.Pen($navy, [float]20)
  $boltPen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
  $g.DrawPolygon($boltPen, $boltPts)

  $g.Dispose()
  $target = Join-Path $outDir $name
  $bmp.Save($target, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  Write-Output ("{0} ({1}px)" -f $name, $size)
}

Draw-Icon 192 'icon-192.png' 0.86
Draw-Icon 512 'icon-512.png' 0.86
Draw-Icon 512 'icon-maskable-512.png' 0.68
Draw-Icon 180 'apple-touch-icon.png' 0.86
Draw-Icon 32  'favicon-32.png' 1.0
