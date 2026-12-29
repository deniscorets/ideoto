// Draws the background of the disk image window. Usage: swift dmg-background.swift <folder>
import AppKit

let size = NSSize(width: 600, height: 380)
for scale in [1, 2] {
    let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(size.width) * scale, pixelsHigh: Int(size.height) * scale, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    rep.size = size
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
    NSGradient(starting: .white, ending: NSColor(srgbRed: 0.89, green: 0.93, blue: 0.99, alpha: 1))!.draw(in: NSRect(origin: .zero, size: size), angle: -90)
    let middle = NSMutableParagraphStyle()
    middle.alignment = .center
    NSAttributedString(string: "Перетащите Ideoto в «Программы»", attributes: [.font: NSFont.systemFont(ofSize: 19, weight: .semibold), .foregroundColor: NSColor(srgbRed: 0.11, green: 0.13, blue: 0.15, alpha: 1), .paragraphStyle: middle])
        .draw(in: NSRect(x: 0, y: size.height - 62, width: size.width, height: 28))
    // An arrow from the app to the folder, at the height of the icons.
    let y = size.height - 185, arrow = NSBezierPath()
    arrow.move(to: NSPoint(x: 262, y: y)); arrow.line(to: NSPoint(x: 336, y: y))
    arrow.move(to: NSPoint(x: 312, y: y + 24)); arrow.line(to: NSPoint(x: 336, y: y)); arrow.line(to: NSPoint(x: 312, y: y - 24))
    arrow.lineWidth = 7
    arrow.lineCapStyle = .round
    arrow.lineJoinStyle = .round
    NSColor(srgbRed: 0.06, green: 0.42, blue: 0.94, alpha: 1).setStroke()
    arrow.stroke()
    NSGraphicsContext.restoreGraphicsState()
    try rep.representation(using: .png, properties: [:])!.write(to: URL(filePath: CommandLine.arguments[1] + "/background\(scale == 2 ? "@2x" : "").png"))
}
