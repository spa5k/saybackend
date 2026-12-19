// The hands and eyes of the loop on a Mac. It sees and controls one app only.
//
//   screen "App name" frame.rgb [recording.mp4]
//
// It reads one JSON command for each line on stdin and answers on stdout:
//   {"id":1,"op":"look"}                 writes the newest frame to frame.rgb
//   {"id":2,"op":"click","x":10,"y":20}  places are pixels in the frame
//   {"id":3,"op":"drag","x":1,"y":2,"toX":3,"toY":4}
//   {"id":4,"op":"scroll","x":1,"y":2,"by":-3}
//   {"id":5,"op":"text","text":"hello"}
//   {"id":6,"op":"key","key":"cmd+a"}
//   {"id":7,"op":"ready"}                answers when you leave the mouse alone
//
// It also sends {"event":"user"} when you use the mouse or the keyboard, and
// {"event":"stop"} when you press Esc twice.
//
// macOS asks if your terminal may record the screen. Answer that yourself: the
// helper never clicks on a window of another app, and that includes the system.
import AppKit
import ScreenCaptureKit

func say(_ object: [String: Any]) {
  var line = try! JSONSerialization.data(withJSONObject: object)
  line.append(10)
  FileHandle.standardOutput.write(line)
}

struct Failure: Error {
  let text: String
  init(_ text: String) { self.text = text }
}

func fail(_ text: String) -> Never {
  FileHandle.standardError.write((text + "\n").data(using: .utf8)!)
  exit(1)
}

// MARK: - Who moves the mouse?

/// Our own events carry this mark, so every other event is yours.
let ours: Int64 = 0x5d17e

final class User: @unchecked Sendable {
  private let lock = NSLock()
  private var last = Date.distantPast
  private var took = false
  private var lastEscape = Date.distantPast
  private var travel = 0.0

  /// True from your first input until `ready` gave the mouse back.
  var hasTheMouse: Bool { lock.withLock { took } }
  var quietFor: TimeInterval { lock.withLock { -last.timeIntervalSinceNow } }
  func giveBack() { lock.withLock { took = false; travel = 0 } }

  func saw(_ type: CGEventType, _ event: CGEvent) {
    if event.getIntegerValueField(.eventSourceUserData) == ours { return }
    let (first, stop) = lock.withLock { () -> (Bool, Bool) in
      let now = Date()
      if type == .mouseMoved {
        // A table that shakes is not a person who wants the mouse.
        if now.timeIntervalSince(last) > 0.5 { travel = 0 }
        travel += abs(event.getDoubleValueField(.mouseEventDeltaX))
        travel += abs(event.getDoubleValueField(.mouseEventDeltaY))
        last = now
        if travel < 8 { return (false, false) }
      }
      last = now
      var stop = false
      if type == .keyDown, event.getIntegerValueField(.keyboardEventKeycode) == 53 {
        stop = now.timeIntervalSince(lastEscape) < 0.6
        lastEscape = now
      }
      defer { took = true }
      return (!took, stop)
    }
    if first { say(["event": "user"]) }
    if stop { say(["event": "stop"]) }
  }

  func watch() {
    let types: [CGEventType] = [
      .mouseMoved, .leftMouseDown, .rightMouseDown, .leftMouseDragged, .scrollWheel, .keyDown,
    ]
    let mask = types.reduce(CGEventMask(0)) { $0 | (1 << $1.rawValue) }
    let tap = CGEvent.tapCreate(
      tap: .cgSessionEventTap, place: .headInsertEventTap, options: .listenOnly,
      eventsOfInterest: mask,
      callback: { _, type, event, info in
        Unmanaged<User>.fromOpaque(info!).takeUnretainedValue().saw(type, event)
        return Unmanaged.passUnretained(event)
      }, userInfo: Unmanaged.passUnretained(self).toOpaque())
    guard let tap else { fail("Give this terminal the Accessibility permission.") }
    let source = CFMachPortCreateRunLoopSource(nil, tap, 0)
    CFRunLoopAddSource(CFRunLoopGetMain(), source, .commonModes)
  }
}
let user = User()

// MARK: - The eyes

/// Keeps the newest frame. ScreenCaptureKit sends one only when pixels change.
final class Eyes: NSObject, SCStreamOutput, SCRecordingOutputDelegate, @unchecked Sendable {
  private let lock = NSLock()
  private var newest: CVPixelBuffer?
  var onEnd: (() -> Void)?

  func stream(_: SCStream, didOutputSampleBuffer buffer: CMSampleBuffer, of _: SCStreamOutputType) {
    let info = CMSampleBufferGetSampleAttachmentsArray(buffer, createIfNecessary: false)
      as? [[SCStreamFrameInfo: Any]]
    guard info?.first?[.status] as? Int == SCFrameStatus.complete.rawValue else { return }
    lock.withLock { newest = buffer.imageBuffer }
  }

  func recordingOutputDidStartRecording(_: SCRecordingOutput) { say(["event": "recording"]) }
  func recordingOutputDidFinishRecording(_: SCRecordingOutput) { onEnd?() }

  /// Write the newest frame as rows of RGB.
  func write(to path: String) throws -> (Int, Int) {
    guard let frame = lock.withLock({ newest }) else { throw Failure("no picture yet") }
    CVPixelBufferLockBaseAddress(frame, .readOnly)
    defer { CVPixelBufferUnlockBaseAddress(frame, .readOnly) }
    let (width, height) = (CVPixelBufferGetWidth(frame), CVPixelBufferGetHeight(frame))
    let stride = CVPixelBufferGetBytesPerRow(frame)
    let from = CVPixelBufferGetBaseAddress(frame)!.assumingMemoryBound(to: UInt8.self)
    var rgb = Data(count: width * height * 3)
    rgb.withUnsafeMutableBytes { (raw: UnsafeMutableRawBufferPointer) in
      let to = raw.bindMemory(to: UInt8.self).baseAddress!
      for y in 0..<height {
        for x in 0..<width {
          let (i, o) = (y * stride + x * 4, (y * width + x) * 3)
          to[o] = from[i + 2]
          to[o + 1] = from[i + 1]
          to[o + 2] = from[i]
        }
      }
    }
    try rgb.write(to: URL(fileURLWithPath: path))
    return (width, height)
  }
}

// MARK: - The hands

struct Hands {
  let pid: pid_t
  let window: CGRect
  let source = CGEventSource(stateID: .hidSystemState)

  func onScreen(_ x: Double, _ y: Double) -> CGPoint {
    CGPoint(x: window.minX + x, y: window.minY + y)
  }

  /// Only touch a place when the app is really what is there.
  func check(_ point: CGPoint) throws {
    if user.hasTheMouse { throw Failure("user") }
    guard window.contains(point) else { throw Failure("outside the window") }
    let all = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID)
      as? [[String: Any]] ?? []
    for item in all {
      guard let dict = item[kCGWindowBounds as String] as? NSDictionary,
        let bounds = CGRect(dictionaryRepresentation: dict), bounds.contains(point),
        item[kCGWindowAlpha as String] as? Double ?? 1 > 0
      else { continue }
      if item[kCGWindowOwnerPID as String] as? pid_t == pid { return }
      // Layers above the menus are the cursor and system overlays.
      if item[kCGWindowLayer as String] as? Int ?? 0 > 101 { continue }
      throw Failure("another app is in front")
    }
  }

  func mouse(_ type: CGEventType, _ point: CGPoint) {
    let event = CGEvent(
      mouseEventSource: source, mouseType: type, mouseCursorPosition: point, mouseButton: .left)
    event?.setIntegerValueField(.eventSourceUserData, value: ours)
    event?.setIntegerValueField(.mouseEventClickState, value: type == .mouseMoved ? 0 : 1)
    event?.post(tap: .cghidEventTap)
  }

  /// Move in small steps, and stop as soon as you take the mouse.
  func glide(to end: CGPoint, as type: CGEventType = .mouseMoved) async throws {
    let start = CGEvent(source: nil)?.location ?? end
    let steps = max(1, min(24, Int(hypot(end.x - start.x, end.y - start.y) / 20)))
    for step in 1...steps {
      if user.hasTheMouse { throw Failure("user") }
      let t = Double(step) / Double(steps)
      let ease = t * t * (3 - 2 * t)
      mouse(type, CGPoint(
        x: start.x + (end.x - start.x) * ease, y: start.y + (end.y - start.y) * ease))
      try await Task.sleep(for: .milliseconds(8))
    }
  }

  func click(_ point: CGPoint) async throws {
    try check(point)
    try await glide(to: point)
    try check(point)
    mouse(.leftMouseDown, point)
    // The button always comes up again, also when you take the mouse.
    defer { mouse(.leftMouseUp, point) }
    try await Task.sleep(for: .milliseconds(40))
  }

  func drag(_ from: CGPoint, _ to: CGPoint) async throws {
    try check(from)
    guard window.contains(to) else { throw Failure("outside the window") }
    try await glide(to: from)
    try check(from)
    mouse(.leftMouseDown, from)
    defer { mouse(.leftMouseUp, CGEvent(source: nil)?.location ?? to) }
    try await Task.sleep(for: .milliseconds(80))
    try await glide(to: to, as: .leftMouseDragged)
    try await Task.sleep(for: .milliseconds(80))
  }

  func scroll(_ point: CGPoint, _ by: Int) async throws {
    try check(point)
    try await glide(to: point)
    let event = CGEvent(
      scrollWheelEvent2Source: source, units: .line, wheelCount: 1, wheel1: Int32(by), wheel2: 0,
      wheel3: 0)
    event?.setIntegerValueField(.eventSourceUserData, value: ours)
    event?.post(tap: .cghidEventTap)
  }

  /// Keys go to this app and never to the app that you use now.
  private func press(_ code: CGKeyCode, _ flags: CGEventFlags = [], _ text: String? = nil) async throws {
    if user.hasTheMouse { throw Failure("user") }
    for down in [true, false] {
      let event = CGEvent(keyboardEventSource: source, virtualKey: code, keyDown: down)
      event?.flags = flags
      event?.setIntegerValueField(.eventSourceUserData, value: ours)
      if let text {
        let units = Array(text.utf16)
        event?.keyboardSetUnicodeString(stringLength: units.count, unicodeString: units)
      }
      event?.postToPid(pid)
    }
    try await Task.sleep(for: .milliseconds(8))
  }

  func type(_ text: String) async throws {
    for character in text { try await press(0, [], String(character)) }
  }

  static let codes: [String: CGKeyCode] = [
    "return": 36, "enter": 36, "tab": 48, "space": 49, "delete": 51, "backspace": 51, "escape": 53, "left": 123,
    "right": 124, "down": 125, "up": 126, "a": 0, "c": 8, "v": 9, "x": 7, "z": 6, "n": 45, "f": 3,
    "b": 11, "i": 34,
  ]

  func key(_ combo: String) async throws {
    let names = combo.lowercased().split(separator: "+").map(String.init)
    guard let last = names.last, let code = Self.codes[last] else {
      throw Failure("unknown key \(combo)")
    }
    var flags: CGEventFlags = []
    if names.contains("cmd") { flags.insert(.maskCommand) }
    if names.contains("shift") { flags.insert(.maskShift) }
    if names.contains("alt") { flags.insert(.maskAlternate) }
    if names.contains("ctrl") { flags.insert(.maskControl) }
    try await press(code, flags)
  }
}

// MARK: - Start

let arguments = CommandLine.arguments
guard arguments.count >= 3 else { fail("usage: screen \"App name\" frame.rgb [recording.mp4]") }
guard CGPreflightScreenCaptureAccess() else {
  CGRequestScreenCaptureAccess()
  fail("Give this terminal the Screen Recording permission.")
}

func number(_ value: Any?) -> Double { (value as? NSNumber)?.doubleValue ?? 0 }

@MainActor func run() async throws {
  let running = NSWorkspace.shared.runningApplications.first { $0.localizedName == arguments[1] }
  guard let running else { fail("\(arguments[1]) is not open.") }
  running.activate(options: [.activateAllWindows])
  try await Task.sleep(for: .milliseconds(400))

  let content = try await SCShareableContent.excludingDesktopWindows(true, onScreenWindowsOnly: true)
  let pid = running.processIdentifier
  let windows = content.windows.filter {
    $0.owningApplication?.processID == pid && $0.windowLayer == 0
  }
  guard
    let window = windows.max(by: {
      $0.frame.width * $0.frame.height < $1.frame.width * $1.frame.height
    }),
    let display = content.displays.first(where: { $0.frame.intersects(window.frame) }),
    let app = window.owningApplication
  else { fail("\(arguments[1]) has no window.") }

  // Every window of this app, such as its menus and dialogs, and nothing else.
  var filter = SCContentFilter(display: display, including: [app], exceptingWindows: [])
  let frame = window.frame
  func setup(cursor: Bool, scale: Int) -> SCStreamConfiguration {
    let setup = SCStreamConfiguration()
    setup.sourceRect = frame.offsetBy(dx: -display.frame.minX, dy: -display.frame.minY)
    setup.width = Int(frame.width) * scale
    setup.height = Int(frame.height) * scale
    setup.pixelFormat = kCVPixelFormatType_32BGRA
    setup.minimumFrameInterval = CMTime(value: 1, timescale: 60)
    setup.showsCursor = cursor
    return setup
  }

  // The loop must not see the cursor, or each move would look like a change.
  let eyes = Eyes()
  let live = SCStream(filter: filter, configuration: setup(cursor: false, scale: 1), delegate: nil)
  try live.addStreamOutput(eyes, type: .screen, sampleHandlerQueue: DispatchQueue(label: "frames"))
  try await live.startCapture()

  // macOS now puts a small "this window is shared" sign in the title bar. It
  // blinks, so leave it out, or every look would find a change there.
  try await Task.sleep(for: .milliseconds(600))
  let now = try await SCShareableContent.excludingDesktopWindows(true, onScreenWindowsOnly: true)
  let signs = now.windows.filter {
    $0.owningApplication?.processID == pid && $0.frame.height < 40 && $0.frame.width < 120
      && $0.frame.minY < frame.minY + 40
  }
  if !signs.isEmpty, let app = now.applications.first(where: { $0.processID == pid }) {
    filter = SCContentFilter(display: display, including: [app], exceptingWindows: signs)
    try await live.updateContentFilter(filter)
    try await Task.sleep(for: .milliseconds(200))
  }

  var recorder: SCStream?
  if arguments.count > 3 {
    let output = SCRecordingOutputConfiguration()
    output.outputURL = URL(fileURLWithPath: arguments[3])
    let stream = SCStream(filter: filter, configuration: setup(cursor: true, scale: 1), delegate: nil)
    try stream.addRecordingOutput(SCRecordingOutput(configuration: output, delegate: eyes))
    try await stream.startCapture()
    recorder = stream
  }

  user.watch()
  let hands = Hands(pid: pid, window: frame)
  say(["event": "open", "width": Int(frame.width), "height": Int(frame.height)])

  for try await line in FileHandle.standardInput.bytes.lines {
    guard let order = try JSONSerialization.jsonObject(with: Data(line.utf8)) as? [String: Any]
    else { continue }
    var reply: [String: Any] = ["id": order["id"] ?? 0, "ok": true]
    let point = hands.onScreen(number(order["x"]), number(order["y"]))
    do {
      switch order["op"] as? String {
      case "look":
        let (width, height) = try eyes.write(to: arguments[2])
        reply["width"] = width
        reply["height"] = height
      case "click": try await hands.click(point)
      case "drag":
        try await hands.drag(point, hands.onScreen(number(order["toX"]), number(order["toY"])))
      case "scroll": try await hands.scroll(point, Int(number(order["by"])))
      case "text": try await hands.type(order["text"] as? String ?? "")
      case "key": try await hands.key(order["key"] as? String ?? "")
      case "ready":
        while user.quietFor < 1.5 { try await Task.sleep(for: .milliseconds(100)) }
        user.giveBack()
        running.activate(options: [.activateAllWindows])
        try await Task.sleep(for: .milliseconds(200))
      default: throw Failure("unknown op")
      }
    } catch let failure as Failure {
      reply["ok"] = false
      reply["error"] = failure.text
    }
    say(reply)
  }

  try await live.stopCapture()
  if let recorder {
    // The file is complete only after the recorder says so.
    eyes.onEnd = { exit(0) }
    try await recorder.stopCapture()
    try await Task.sleep(for: .seconds(5))
  }
  exit(0)
}

Task { @MainActor in
  do { try await run() } catch { fail("\(error)") }
}
// The event tap and the capture both need a running main loop.
let application = NSApplication.shared
application.setActivationPolicy(.accessory)
application.run()
