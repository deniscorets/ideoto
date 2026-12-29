// Draws the app icon from app/icon.svg with the margins and the shadow of Mac icons. Usage: swift icon.swift <svg> <iconset folder>
import AppKit

let image = NSImage(contentsOf: URL(filePath: CommandLine.arguments[1]))!
for size in [16, 32, 128, 256, 512] {
    for scale in [1, 2] {
        let px = CGFloat(size * scale)
        let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(px), pixelsHigh: Int(px), bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
        let shadow = NSShadow()
        shadow.shadowColor = .black.withAlphaComponent(0.3)
        shadow.shadowBlurRadius = px * 0.02
        shadow.shadowOffset = NSSize(width: 0, height: -px * 0.01)
        shadow.set()
        let side = px * 824 / 1024
        image.draw(in: NSRect(x: (px - side) / 2, y: (px - side) / 2, width: side, height: side))
        NSGraphicsContext.restoreGraphicsState()
        try rep.representation(using: .png, properties: [:])!.write(to: URL(filePath: CommandLine.arguments[2] + "/icon_\(size)x\(size)\(scale == 2 ? "@2x" : "").png"))
    }
}
