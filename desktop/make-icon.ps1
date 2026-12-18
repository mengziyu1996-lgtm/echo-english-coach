# Build the native Windows icon from the same shapes as public/logo.svg.
# Run with Windows PowerShell 5.1 or PowerShell 7 on Windows.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

function New-EchoIconFrame([int]$Size) {
    # Supersample so the rounded corners and line caps retain smooth alpha.
    $scale = 4
    $side = $Size * $scale
    $large = [Drawing.Bitmap]::new($side, $side)
    $canvas = [Drawing.Graphics]::FromImage($large)
    $path = [Drawing.Drawing2D.GraphicsPath]::new()
    $green = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml('#125949'))
    $pen = [Drawing.Pen]::new([Drawing.Color]::White)
    try {
        $canvas.ScaleTransform($scale, $scale)
        $canvas.SmoothingMode = [Drawing.Drawing2D.SmoothingMode]::AntiAlias
        $canvas.PixelOffsetMode = [Drawing.Drawing2D.PixelOffsetMode]::Half
        $d = [single]($Size * 26 / 40)
        $far = [single]($Size - $d)
        $path.AddArc(0.0, 0.0, $d, $d, 180.0, 90.0)
        $path.AddArc($far, 0.0, $d, $d, 270.0, 90.0)
        $path.AddArc($far, $far, $d, $d, 0.0, 90.0)
        $path.AddArc(0.0, $far, $d, $d, 90.0, 90.0)
        $path.CloseFigure()
        $canvas.FillPath($green, $path)

        $pen.StartCap = $pen.EndCap = [Drawing.Drawing2D.LineCap]::Round
        $pen.Color = [Drawing.ColorTranslator]::FromHtml('#fffbeb')
        # Snap narrow bars to the pixel grid for the smaller taskbar sizes.
        $bars = switch ($Size) {
            16 { (3.5, 7, 9, 1.25), (5.5, 5, 11, 1.25), (8, 4, 12, 2), (12.5, 7, 9, 1.25), (10.5, 5.5, 10.5, 1.25) }
            24 { (5, 11, 13, 2), (8, 8, 16, 2), (12, 5, 19, 2), (19, 10, 14, 2), (16, 8, 16, 2) }
            default {
                $canvas.ScaleTransform(($Size / 40), ($Size / 40))
                (9, 18, 23, 3.1), (14, 13, 27, 3.1), (20, 9, 31, 3.1), (31, 17, 23, 3.1), (26, 14, 26, 3.2)
            }
        }
        for ($i = 0; $i -lt $bars.Length; $i++) {
            $bar = $bars[$i]
            if ($i -eq 4) { $pen.Color = [Drawing.ColorTranslator]::FromHtml('#ffae74') }
            $pen.Width = $bar[3]
            $canvas.DrawLine($pen, [single]$bar[0], [single]$bar[1], [single]$bar[0], [single]$bar[2])
        }
        $frame = [Drawing.Bitmap]::new($Size, $Size, [Drawing.Imaging.PixelFormat]::Format32bppArgb)
        $output = [Drawing.Graphics]::FromImage($frame)
        $edges = [Drawing.Imaging.ImageAttributes]::new()
        try {
            $output.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBilinear
            $output.PixelOffsetMode = [Drawing.Drawing2D.PixelOffsetMode]::Half
            $edges.SetWrapMode([Drawing.Drawing2D.WrapMode]::TileFlipXY)
            $output.DrawImage($large, [Drawing.Rectangle]::new(0, 0, $Size, $Size),
                0, 0, $side, $side, [Drawing.GraphicsUnit]::Pixel, $edges)
        } finally { $edges.Dispose(); $output.Dispose() }
        return $frame
    } finally {
        $green.Dispose(); $pen.Dispose(); $path.Dispose(); $canvas.Dispose(); $large.Dispose()
    }
}

function Write-EchoIconFrame([IO.BinaryWriter]$Writer, [Drawing.Bitmap]$Frame) {
    $size = $Frame.Width
    if ($size -eq 256) {
        $Frame.Save($Writer.BaseStream, [Drawing.Imaging.ImageFormat]::Png)
        return
    }
    # Legacy-compatible BGRA DIB, bottom-up. The header counts both image and mask.
    $stride = [int]([Math]::Ceiling($size / 32) * 4)
    $mask = [byte[]]::new($stride * $size)
    $Writer.Write([int]40)
    $Writer.Write([int]$size)
    $Writer.Write([int]($size * 2))
    $Writer.Write([uint16]1)
    $Writer.Write([uint16]32)
    $Writer.Write([byte[]]::new(24))
    for ($row = 0; $row -lt $size; $row++) {
        for ($x = 0; $x -lt $size; $x++) {
            $pixel = $Frame.GetPixel($x, ($size - $row - 1))
            $Writer.Write($pixel.ToArgb())
            if ($pixel.A -eq 0) {
                $mask[$row * $stride + ($x -shr 3)] = $mask[$row * $stride + ($x -shr 3)] -bor (128 -shr ($x % 8))
            }
        }
    }
    $Writer.Write($mask)
}

$sizes = 16, 24, 32, 48, 64, 128, 256
$stream = [IO.MemoryStream]::new()
$icon = [IO.BinaryWriter]::new($stream)
try {
    $icon.Write([uint16]0)
    $icon.Write([uint16]1)
    $icon.Write([uint16]$sizes.Length)
    $icon.Write([byte[]]::new(16 * $sizes.Length))
    for ($index = 0; $index -lt $sizes.Length; $index++) {
        $size = $sizes[$index]
        $frame = New-EchoIconFrame $size
        $data = [IO.MemoryStream]::new()
        $writer = [IO.BinaryWriter]::new($data)
        try {
            Write-EchoIconFrame $writer $frame
            $writer.Flush()
            $stream.Position = 6 + 16 * $index
            $icon.Write([byte]($size % 256))
            $icon.Write([byte]($size % 256))
            $icon.Write([uint16]0)
            $icon.Write([uint16]1)
            $icon.Write([uint16]32)
            $icon.Write([uint32]$data.Length)
            $icon.Write([uint32]$stream.Length)
            $stream.Position = $stream.Length
            $icon.Write($data.ToArray())
        } finally { $writer.Dispose(); $data.Dispose(); $frame.Dispose() }
    }
    $icon.Flush()
    [IO.File]::WriteAllBytes((Join-Path $PSScriptRoot 'Echo.ico'), $stream.ToArray())
} finally { $icon.Dispose(); $stream.Dispose() }
