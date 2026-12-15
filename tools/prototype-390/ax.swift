// PROTOTYPE for #390, never merged. Reads and presses an app's windows through macOS's accessibility.
// usage: ax dump <app name> | ax press <app name> <regex> [role regex] | ax click <app name> <regex> [role regex] | ax front
import AppKit
import ApplicationServices

let arguments = CommandLine.arguments
func value(_ element: AXUIElement, _ name: String) -> AnyObject? {
    var out: CFTypeRef?
    return AXUIElementCopyAttributeValue(element, name as CFString, &out) == .success ? out : nil
}
struct Node { let element: AXUIElement; let role: String; let text: String; let depth: Int; let frame: CGRect }
var nodes: [Node] = []
func walk(_ element: AXUIElement, _ depth: Int) {
    if nodes.count > 2500 || depth > 45 { return }
    let role = value(element, kAXRoleAttribute) as? String ?? "?"
    if role == "AXMenuBar" { return }
    var words: [String] = []
    for name in [kAXTitleAttribute, kAXDescriptionAttribute, kAXValueAttribute, kAXHelpAttribute] {
        if let word = value(element, name) { let said = String(describing: word); if !said.isEmpty && said.count < 600 && !words.contains(said) { words.append(said) } }
    }
    var point = CGPoint.zero, size = CGSize.zero
    if let p = value(element, kAXPositionAttribute) { AXValueGetValue(p as! AXValue, .cgPoint, &point) }
    if let s = value(element, kAXSizeAttribute) { AXValueGetValue(s as! AXValue, .cgSize, &size) }
    nodes.append(Node(element: element, role: role, text: words.joined(separator: " | "), depth: depth, frame: CGRect(origin: point, size: size)))
    for child in value(element, kAXChildrenAttribute) as? [AXUIElement] ?? [] { walk(child, depth + 1) }
}
if arguments.count < 2 || arguments[1] == "front" {
    print(NSWorkspace.shared.frontmostApplication?.localizedName ?? "none")
    exit(0)
}
func click(_ middle: CGPoint) {
    for type in [CGEventType.mouseMoved, .leftMouseDown, .leftMouseUp] {
        CGEvent(mouseEventSource: nil, mouseType: type, mouseCursorPosition: middle, mouseButton: .left)?.post(tap: .cghidEventTap)
        usleep(80_000)
    }
}
if arguments[1] == "at" {
    click(CGPoint(x: Double(arguments[2])!, y: Double(arguments[3])!))
    print("clicked")
    exit(0)
}
for app in NSWorkspace.shared.runningApplications where app.localizedName == arguments[2] {
    let element = AXUIElementCreateApplication(app.processIdentifier)
    AXUIElementSetAttributeValue(element, "AXManualAccessibility" as CFString, kCFBooleanTrue)
    walk(element, 0)
}
if arguments[1] == "dump" {
    for node in nodes where !node.text.isEmpty || node.depth < 3 {
        print(String(repeating: " ", count: node.depth) + node.role + " " + node.text.replacingOccurrences(of: "\n", with: " ") + " [\(Int(node.frame.minX)),\(Int(node.frame.minY)),\(Int(node.frame.width)),\(Int(node.frame.height))]")
    }
    exit(0)
}
let pattern = try! NSRegularExpression(pattern: arguments[3])
let roles = try! NSRegularExpression(pattern: arguments.count > 4 ? arguments[4] : "Button|CheckBox|Row|Cell|MenuItem|Link")
func matches(_ expression: NSRegularExpression, _ text: String) -> Bool { expression.firstMatch(in: text, range: NSRange(text.startIndex..., in: text)) != nil }
guard let hit = nodes.first(where: { node in matches(roles, node.role) && node.text.components(separatedBy: " | ").contains { matches(pattern, $0) } }) else {
    print("nothing to press")
    exit(0)
}
if arguments[1] == "click" || AXUIElementPerformAction(hit.element, kAXPressAction as CFString) != .success {
    click(CGPoint(x: hit.frame.midX, y: hit.frame.midY))
    print("clicked \(hit.role) \(hit.text)")
} else {
    print("pressed \(hit.role) \(hit.text)")
}
