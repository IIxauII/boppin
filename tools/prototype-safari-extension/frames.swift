// PROTOTYPE for #405, never merged. Reads every frame of each video in a folder and says what it shows: how much of
// the screen is the page's magenta (the music app's page, which nothing else on the screen has), how much is black
// (the record) and white. Writes <video>.csv, and a picture of each frame where the page comes or goes.
//
// usage: frames <video folder> <out folder>
import AVFoundation
import CoreImage
import Foundation

let (videos, out) = (CommandLine.arguments[1], CommandLine.arguments[2])
let files = FileManager.default
try? files.createDirectory(atPath: out, withIntermediateDirectories: true)
let drawing = CIContext()

func save(_ buffer: CVPixelBuffer, as name: String) {
    let image = CIImage(cvPixelBuffer: buffer).transformed(by: CGAffineTransform(scaleX: 0.5, y: 0.5))
    let url = URL(fileURLWithPath: out).appendingPathComponent(name + ".png")
    try? drawing.writePNGRepresentation(of: image, to: url, format: .RGBA8, colorSpace: CGColorSpace(name: CGColorSpace.sRGB)!)
}

for file in (try? files.contentsOfDirectory(atPath: videos).sorted()) ?? [] where file.hasSuffix(".mp4") {
    let name = String(file.dropLast(4))
    let asset = AVURLAsset(url: URL(fileURLWithPath: videos).appendingPathComponent(file))
    guard let track = asset.tracks(withMediaType: .video).first, let reader = try? AVAssetReader(asset: asset) else {
        print("\(name): can't be read")
        continue
    }
    let output = AVAssetReaderTrackOutput(track: track, outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA])
    reader.add(output)
    reader.startReading()
    var rows = ["seconds,magenta,black,white,firstMagentaRow,lastMagentaRow"]
    var pageShown: Bool?
    var before: (CVPixelBuffer, String)?
    var saved = 0
    var frames = 0
    while let sample = output.copyNextSampleBuffer() {
        guard let buffer = CMSampleBufferGetImageBuffer(sample) else { continue }
        frames += 1
        let at = String(format: "%.3f", CMSampleBufferGetPresentationTimeStamp(sample).seconds)
        CVPixelBufferLockBaseAddress(buffer, .readOnly)
        let (width, height, row) = (CVPixelBufferGetWidth(buffer), CVPixelBufferGetHeight(buffer), CVPixelBufferGetBytesPerRow(buffer))
        let pixels = CVPixelBufferGetBaseAddress(buffer)!.assumingMemoryBound(to: UInt8.self)
        var (magenta, black, white, all, first, last) = (0, 0, 0, 0, -1, -1)
        for y in stride(from: 0, to: height, by: 6) {
            for x in stride(from: 0, to: width, by: 6) {
                let p = pixels + y * row + x * 4
                let (b, g, r) = (Int(p[0]), Int(p[1]), Int(p[2]))
                all += 1
                if r - g > 50, b - g > 35 {
                    magenta += 1
                    if first < 0 { first = y }
                    last = y
                } else if r < 40, g < 40, b < 40 {
                    black += 1
                } else if r > 235, g > 235, b > 235 {
                    white += 1
                }
            }
        }
        CVPixelBufferUnlockBaseAddress(buffer, .readOnly)
        let share = { (n: Int) in String(format: "%.4f", Double(n) / Double(all)) }
        rows.append("\(at),\(share(magenta)),\(share(black)),\(share(white)),\(first),\(last)")
        let shown = Double(magenta) / Double(all) > 0.001
        if pageShown != shown, saved < 24 {
            if let before { save(before.0, as: "\(name)-\(before.1)-before") }
            save(buffer, as: "\(name)-\(at)-\(shown ? "page-shows" : "no-page")")
            saved += 1
        }
        pageShown = shown
        before = (buffer, at)
    }
    try? rows.joined(separator: "\n").write(toFile: "\(out)/\(name).csv", atomically: true, encoding: .utf8)
    print("\(name): \(frames) frames, the page came or went \(saved) times")
}
