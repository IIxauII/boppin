// PROTOTYPE for #390, never merged. The Saved music app installed on a Mac: takes standin-music: links.
import AppKit
final class Delegate: NSObject, NSApplicationDelegate {
    var window: NSWindow?
    func application(_ application: NSApplication, open urls: [URL]) {
        let link = urls.map(\.absoluteString).joined(separator: " ")
        var note = URLComponents(string: "http://127.0.0.1:8787/note")!
        note.queryItems = [.init(name: "who", value: "stand-in music app"), .init(name: "what", value: "opened"), .init(name: "link", value: link)]
        _ = try? Data(contentsOf: note.url!)
        let label = NSTextField(labelWithString: "Stand-in music app\n\nopened \(link)")
        label.font = .systemFont(ofSize: 18); label.textColor = .white; label.alignment = .center
        label.frame = NSRect(x: 20, y: 60, width: 520, height: 120); label.maximumNumberOfLines = 0
        let window = NSWindow(contentRect: NSRect(x: 260, y: 260, width: 560, height: 240), styleMask: [.titled, .closable], backing: .buffered, defer: false)
        window.title = "Stand-in music"; window.backgroundColor = NSColor(red: 0.1, green: 0.37, blue: 0.23, alpha: 1)
        window.contentView?.addSubview(label); window.isReleasedWhenClosed = false; window.makeKeyAndOrderFront(nil)
        self.window = window
        NSApp.activate()
    }
}
let delegate = Delegate()
NSApplication.shared.delegate = delegate
NSApplication.shared.setActivationPolicy(.regular)
NSApplication.shared.run()
