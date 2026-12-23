// The eyes and hands for live.mjs. It works with the window that is in front,
// and it reads that window on this Mac: the text with OCR, and the names of
// buttons and fields from the accessibility tree. No picture leaves the Mac.
//
//   live            one JSON command for each line on stdin, answers on stdout
//   live read x.png the same reading for a picture, for a test
//
//   {"id":1,"op":"read"}                 the window and the things in it
//   {"id":2,"op":"click","x":10,"y":20,"times":1}   places on the screen
//   {"id":3,"op":"drag","x":1,"y":2,"toX":3,"toY":4}
//   {"id":4,"op":"scroll","x":1,"y":2,"by":-3}
//   {"id":5,"op":"text","text":"hello"}
//   {"id":6,"op":"key","key":"cmd+a"}
//   {"id":7,"op":"open","name":"Safari"}
//   {"id":8,"op":"show","text":"...","kind":"hear"}  a line at the bottom of
//                                        the screen, kind hear, do, ask or off
//   {"id":9,"op":"ready"}                answers when you leave the mouse alone
import AppKit
import ScreenCaptureKit
import Vision

/// The loop never reads or controls these: passwords, and a command line.
let privateApps: Set<String> = [
  "com.apple.Passwords", "com.apple.keychainaccess", "com.apple.loginwindow", "com.apple.SecurityAgent",
  "com.1password.1password", "com.agilebits.onepassword7", "com.bitwarden.desktop", "com.lastpass.LastPass",
  "com.dashlane.dashlanephonefinal", "org.keepassxc.keepassxc", "me.proton.pass.electron",
  "com.apple.Terminal", "com.googlecode.iterm2", "com.mitchellh.ghostty", "dev.warp.Warp-Stable",
  "net.kovidgoyal.kitty", "com.github.wez.wezterm", "org.alacritty",
]
func isPrivate(_ app: NSRunningApplication) -> Bool {
  // Without an id nobody can tell what it is.
  guard let id = app.bundleIdentifier else { return true }
  return privateApps.contains(id) || app.localizedName == "Rex"
}

// MARK: - Reading

func corners(_ box: CGRect) -> [Int] {
  [Int(box.minX), Int(box.minY), Int(box.maxX), Int(box.maxY)]
}

/// The lines of text in a picture, with a box for each word.
func lines(in image: CGImage, at frame: CGRect) throws -> [[String: Any]] {
  let request = VNRecognizeTextRequest()
  request.recognitionLevel = .accurate
  request.usesLanguageCorrection = false
  try VNImageRequestHandler(cgImage: image).perform([request])
  func place(_ box: CGRect) -> [Int] {
    corners(CGRect(
      x: frame.minX + box.minX * frame.width, y: frame.minY + (1 - box.maxY) * frame.height,
      width: box.width * frame.width, height: box.height * frame.height))
  }
  return (request.results ?? []).compactMap { line in
    guard let best = line.topCandidates(1).first else { return nil }
    let words = best.string.split(separator: " ").compactMap { word -> [String: Any]? in
      guard let box = try? best.boundingBox(for: word.startIndex..<word.endIndex) else { return nil }
      return ["text": String(word), "box": place(box.boundingBox)]
    }
    return ["kind": "text", "text": best.string, "box": place(line.boundingBox), "words": words]
  }
}

/// Read a small picture with a word in it.
func prepare() throws {
  let size = CGSize(width: 1280, height: 800)
  let context = CGContext(
    data: nil, width: 1280, height: 800, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(),
    bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
  context.setFillColor(.white)
  context.fill(CGRect(origin: .zero, size: size))
  context.textPosition = CGPoint(x: 100, y: 400)
  let words = NSAttributedString(string: "Hello there", attributes: [.font: NSFont.systemFont(ofSize: 30)])
  CTLineDraw(CTLineCreateWithAttributedString(words), context)
  _ = try lines(in: context.makeImage()!, at: CGRect(origin: .zero, size: size))
}

func attribute(_ element: AXUIElement, _ name: String) -> CFTypeRef? {
  var value: CFTypeRef?
  AXUIElementCopyAttributeValue(element, name as CFString, &value)
  return value
}

let kinds = [
  "AXButton": "button", "AXTextField": "field", "AXTextArea": "field", "AXComboBox": "field", "AXSearchField": "field",
  "AXCheckBox": "checkbox", "AXRadioButton": "option", "AXPopUpButton": "menu", "AXMenuButton": "menu",
  "AXMenuItem": "menu item", "AXLink": "link", "AXSlider": "slider", "AXTab": "tab", "AXDisclosureTriangle": "arrow",
]

/// Buttons, fields and links by their name. Big pages have thousands of them,
/// so it stops after a moment.
func controls(of pid: pid_t, in area: CGRect) -> [[String: Any]] {
  let app = AXUIElementCreateApplication(pid)
  AXUIElementSetMessagingTimeout(app, 0.15)
  // Apps made with Electron build the tree only when somebody asks for it.
  AXUIElementSetAttributeValue(app, "AXManualAccessibility" as CFString, kCFBooleanTrue)
  let end = Date().addingTimeInterval(0.35)
  let names = [
    kAXRoleAttribute, kAXPositionAttribute, kAXSizeAttribute, kAXTitleAttribute, kAXDescriptionAttribute,
    kAXChildrenAttribute, kAXPlaceholderValueAttribute, kAXSubroleAttribute, kAXFocusedAttribute, kAXHelpAttribute,
  ] as CFArray
  var found: [[String: Any]] = []
  var queue: [AXUIElement] = []
  if let window = attribute(app, kAXFocusedWindowAttribute) { queue.append(window as! AXUIElement) }
  var next = 0
  while next < queue.count, found.count < 250, Date() < end {
    let element = queue[next]
    next += 1
    AXUIElementSetMessagingTimeout(element, 0.15)
    var values: CFArray?
    guard AXUIElementCopyMultipleAttributeValues(element, names, [], &values) == .success,
      let all = values as? [AnyObject], all.count == 10
    else { continue }
    var (origin, size) = (CGPoint.zero, CGSize.zero)
    if CFGetTypeID(all[1]) == AXValueGetTypeID() { AXValueGetValue(all[1] as! AXValue, .cgPoint, &origin) }
    if CFGetTypeID(all[2]) == AXValueGetTypeID() { AXValueGetValue(all[2] as! AXValue, .cgSize, &size) }
    let box = CGRect(origin: origin, size: size)
    // What is scrolled away has a place too, but not in the window.
    if size.width > 1, size.height > 1, !box.intersects(area) { continue }
    if let children = all[5] as? [AXUIElement] { queue.append(contentsOf: children.prefix(400)) }
    guard let role = all[0] as? String, let kind = kinds[role], size.width > 3, size.height > 3,
      area.contains(CGPoint(x: box.midX, y: box.midY))
    else { continue }
    let name = [all[3], all[4], all[6], all[9]].lazy.compactMap { $0 as? String }.first { !$0.isEmpty } ?? ""
    let secret = all[7] as? String == kAXSecureTextFieldSubrole
    if name.isEmpty && kind != "field" { continue }
    found.append([
      "kind": secret ? "password" : kind, "text": String(name.prefix(80)), "box": corners(box),
      "focused": all[8] as? Bool ?? false,
    ])
  }
  return found
}

struct Front {
  let app: NSRunningApplication
  let area: CGRect
  let windows: [CGWindowID]
}

/// The window in front, together with its open menus and dialogs.
@MainActor func front() throws -> Front {
  guard let app = NSWorkspace.shared.frontmostApplication else { throw Failure("no app is in front") }
  if isPrivate(app) { throw Failure("private: \(app.localizedName ?? "this app")") }
  let all = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID)
    as? [[String: Any]] ?? []
  var area = CGRect.null
  var ids: [CGWindowID] = []
  for item in all {
    guard item[kCGWindowOwnerPID as String] as? pid_t == app.processIdentifier,
      item[kCGWindowAlpha as String] as? Double ?? 1 > 0,
      let layer = item[kCGWindowLayer as String] as? Int, (0...101).contains(layer), layer != 24, layer != 25,
      let dict = item[kCGWindowBounds as String] as? NSDictionary,
      let bounds = CGRect(dictionaryRepresentation: dict), bounds.width > 40, bounds.height > 20,
      let id = item[kCGWindowNumber as String] as? CGWindowID
    else { continue }
    area = area.union(bounds)
    ids.append(id)
    if layer == 0, bounds.width > 300, bounds.height > 200 { break }
  }
  if ids.isEmpty { throw Failure("\(app.localizedName ?? "the app") has no window") }
  return Front(app: app, area: area.integral, windows: ids)
}

@MainActor func picture(of front: Front) async throws -> (CGImage, CGRect) {
  let content = try await SCShareableContent.excludingDesktopWindows(true, onScreenWindowsOnly: true)
  let middle = CGPoint(x: front.area.midX, y: front.area.midY)
  guard let display = content.displays.first(where: { $0.frame.contains(middle) }) ?? content.displays.first
  else { throw Failure("no display") }
  let area = front.area.intersection(display.frame)
  let setup = SCStreamConfiguration()
  setup.sourceRect = area.offsetBy(dx: -display.frame.minX, dy: -display.frame.minY)
  setup.width = Int(area.width)
  setup.height = Int(area.height)
  setup.showsCursor = false
  let windows = content.windows.filter { front.windows.contains($0.windowID) }
  let image = try await SCScreenshotManager.captureImage(
    contentFilter: SCContentFilter(display: display, including: windows), configuration: setup)
  return (image, area)
}

// MARK: - The line at the bottom of the screen

@MainActor final class Sign {
  let panel = NSPanel(
    contentRect: .zero, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
  let label = NSTextField(wrappingLabelWithString: "")

  init() {
    panel.level = .screenSaver
    panel.ignoresMouseEvents = true
    panel.isOpaque = false
    panel.backgroundColor = .clear
    panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary]
    let view = NSView()
    view.wantsLayer = true
    view.layer?.backgroundColor = NSColor(white: 0.08, alpha: 0.92).cgColor
    view.layer?.cornerRadius = 16
    label.font = .systemFont(ofSize: 17, weight: .medium)
    label.alignment = .center
    label.maximumNumberOfLines = 3
    view.addSubview(label)
    panel.contentView = view
  }

  func show(_ text: String, _ kind: String) {
    guard kind != "off", !text.isEmpty, let screen = NSScreen.main else { return panel.orderOut(nil) }
    label.stringValue = text
    label.textColor = ["hear": .lightGray, "ask": .systemYellow][kind] ?? .white
    let size = label.sizeThatFits(NSSize(width: 640, height: 200))
    let (width, height) = (min(640, size.width) + 48, size.height + 26)
    panel.setFrame(
      NSRect(x: screen.frame.midX - width / 2, y: screen.visibleFrame.minY + 36, width: width, height: height),
      display: true)
    label.frame = NSRect(x: 24, y: 13, width: width - 48, height: size.height)
    panel.orderFrontRegardless()
  }
}

// MARK: - Apps

/// An installed app by the name that somebody said, such as "text edit".
func findApp(_ name: String) -> URL? {
  let plain = { (text: String) in text.lowercased().filter { $0.isLetter || $0.isNumber } }
  let wanted = plain(name)
  if wanted.isEmpty { return nil }
  let home = FileManager.default.homeDirectoryForCurrentUser.path
  let folders = [
    "/Applications", "/System/Applications", "/System/Applications/Utilities", "\(home)/Applications",
    "/System/Cryptexes/App/System/Applications", "/System/Library/CoreServices",
  ]
  let apps = folders.flatMap { folder in
    ((try? FileManager.default.contentsOfDirectory(atPath: folder)) ?? []).filter { $0.hasSuffix(".app") }
      .map { URL(fileURLWithPath: folder).appendingPathComponent($0) }
  }
  let named = { (app: URL) in plain(app.deletingPathExtension().lastPathComponent) }
  return apps.first { named($0) == wanted }
    ?? apps.filter { named($0).contains(wanted) }.min { named($0).count < named($1).count }
}

@MainActor func open(_ name: String) async throws {
  if user.hasTheMouse { throw Failure("user") }
  guard let url = findApp(name) else { throw Failure("there is no app \(name)") }
  if let id = Bundle(url: url)?.bundleIdentifier, privateApps.contains(id) {
    throw Failure("private: \(name)")
  }
  let app = try await NSWorkspace.shared.openApplication(at: url, configuration: .init())
  for _ in 0..<40 {
    try await Task.sleep(for: .milliseconds(100))
    if NSWorkspace.shared.frontmostApplication?.processIdentifier == app.processIdentifier,
      (try? front()) != nil
    { return }
  }
}

// MARK: - Start

let arguments = CommandLine.arguments
if arguments.count == 3, arguments[1] == "read" {
  guard let image = NSImage(contentsOfFile: arguments[2])?.cgImage(forProposedRect: nil, context: nil, hints: nil)
  else { fail("no picture") }
  let area = CGRect(x: 0, y: 0, width: image.width, height: image.height)
  say(["app": "Test", "area": corners(area), "things": try lines(in: image, at: area)])
  exit(0)
}
guard CGPreflightScreenCaptureAccess() else {
  CGRequestScreenCaptureAccess()
  fail("Give the app that started this the Screen Recording permission, then start again.")
}

@MainActor func run() async throws {
  user.watch()
  let hands = Hands(area: .zero, pids: [], hidden: [], readOnly: [])
  let sign = Sign()
  // The first time, macOS prepares its text recognition for this program.
  let began = Date()
  let slow = Task {
    try await Task.sleep(for: .seconds(2))
    FileHandle.standardError.write(
      "macOS prepares the text recognition. The first time this takes about a minute.\n".data(using: .utf8)!)
    sign.show("Getting ready. The first time this takes about a minute.", "do")
  }
  try await Task.detached { try prepare() }.value
  slow.cancel()
  if began.timeIntervalSinceNow < -2 { sign.show("", "off") }
  say(["event": "open"])
  for try await line in FileHandle.standardInput.bytes.lines {
    guard let order = try JSONSerialization.jsonObject(with: Data(line.utf8)) as? [String: Any]
    else { continue }
    var reply: [String: Any] = ["id": order["id"] ?? 0, "ok": true]
    let point = CGPoint(x: number(order["x"]), y: number(order["y"]))
    do {
      let op = order["op"] as? String
      if ["click", "drag", "scroll", "text", "key"].contains(op) {
        // The app that it read must still be the app in front.
        let now = try front()
        guard hands.pids == [now.app.processIdentifier] else { throw Failure("another app is in front") }
        hands.pid = now.app.processIdentifier
      }
      switch op {
      case "read":
        let now = try front()
        let pid = now.app.processIdentifier
        let (image, area) = try await picture(of: now)
        async let words = Task.detached { try lines(in: image, at: area) }.value
        async let parts = Task.detached { controls(of: pid, in: area) }.value
        hands.area = area
        hands.pids = [pid]
        reply["app"] = now.app.localizedName ?? "an app"
        reply["area"] = corners(area)
        reply["things"] = try await parts + words
      case "click": try await hands.click(point, times: max(1, Int(number(order["times"]))))
      case "drag":
        try await hands.drag(point, CGPoint(x: number(order["toX"]), y: number(order["toY"])))
      case "scroll": try await hands.scroll(point, Int(number(order["by"])))
      case "text": try await hands.type(order["text"] as? String ?? "")
      case "key": try await hands.key(order["key"] as? String ?? "")
      case "open": try await open(order["name"] as? String ?? "")
      case "show": sign.show(order["text"] as? String ?? "", order["kind"] as? String ?? "do")
      case "ready":
        while user.quietFor < 1 { try await Task.sleep(for: .milliseconds(100)) }
        user.giveBack()
      default: throw Failure("unknown op")
      }
    } catch let failure as Failure {
      reply["ok"] = false
      reply["error"] = failure.text
    } catch {
      reply["ok"] = false
      reply["error"] = error.localizedDescription
    }
    say(reply)
  }
  exit(0)
}

Task { @MainActor in
  do { try await run() } catch { fail("\(error)") }
}
let application = NSApplication.shared
application.setActivationPolicy(.accessory)
application.run()
