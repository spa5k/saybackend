// The parts that both Mac helpers use: who has the mouse, and the hands.
import AppKit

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

// MARK: - The hands

final class Hands {
  var area: CGRect
  var pids: Set<pid_t>
  /// Windows of these apps that the loop must not see or touch.
  let hidden: Set<CGWindowID>
  /// Apps that the loop can only read.
  let readOnly: Set<pid_t>
  /// The app of the last click. It gets the keys.
  var pid: pid_t
  let source = CGEventSource(stateID: .hidSystemState)

  init(area: CGRect, pids: [pid_t], hidden: Set<CGWindowID>, readOnly: Set<pid_t>) {
    self.area = area
    self.pids = Set(pids)
    self.hidden = hidden
    self.readOnly = readOnly
    pid = pids.first { !readOnly.contains($0) } ?? 0
  }

  func onScreen(_ x: Double, _ y: Double) -> CGPoint {
    CGPoint(x: area.minX + x, y: area.minY + y)
  }

  /// Only touch a place when one of the apps is really what is there.
  func check(_ point: CGPoint) throws {
    if user.hasTheMouse { throw Failure("user") }
    guard area.contains(point) else { throw Failure("outside the window") }
    let all = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID)
      as? [[String: Any]] ?? []
    for item in all {
      guard let dict = item[kCGWindowBounds as String] as? NSDictionary,
        let bounds = CGRect(dictionaryRepresentation: dict), bounds.contains(point),
        item[kCGWindowAlpha as String] as? Double ?? 1 > 0
      else { continue }
      if let owner = item[kCGWindowOwnerPID as String] as? pid_t, pids.contains(owner),
        let id = item[kCGWindowNumber as String] as? CGWindowID, !hidden.contains(id)
      {
        if readOnly.contains(owner) { throw Failure("you can only read this window") }
        pid = owner
        return
      }
      // Layers above the menus are the cursor and system overlays.
      if item[kCGWindowLayer as String] as? Int ?? 0 > 101 { continue }
      throw Failure("another app is in front")
    }
  }

  func mouse(_ type: CGEventType, _ point: CGPoint, count: Int64 = 1) {
    let event = CGEvent(
      mouseEventSource: source, mouseType: type, mouseCursorPosition: point, mouseButton: .left)
    event?.setIntegerValueField(.eventSourceUserData, value: ours)
    event?.setIntegerValueField(.mouseEventClickState, value: type == .mouseMoved ? 0 : count)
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

  func click(_ point: CGPoint, times: Int) async throws {
    try check(point)
    try await glide(to: point)
    try check(point)
    for count in 1...Int64(max(1, min(2, times))) {
      mouse(.leftMouseDown, point, count: count)
      // The button always comes up again, also when you take the mouse.
      defer { mouse(.leftMouseUp, point, count: count) }
      try await Task.sleep(for: .milliseconds(40))
    }
  }

  func drag(_ from: CGPoint, _ to: CGPoint) async throws {
    try check(from)
    guard area.contains(to) else { throw Failure("outside the window") }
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
    // A line is 16 pixels. Many small steps look like a hand, not like a jump.
    let (pixels, steps) = (Double(by) * 16, 30)
    var done = 0.0
    for step in 1...steps {
      if user.hasTheMouse { throw Failure("user") }
      let t = Double(step) / Double(steps)
      let next = (pixels * t * (2 - t)).rounded()
      let event = CGEvent(
        scrollWheelEvent2Source: source, units: .pixel, wheelCount: 1, wheel1: Int32(next - done),
        wheel2: 0, wheel3: 0)
      event?.setIntegerValueField(.eventSourceUserData, value: ours)
      event?.post(tap: .cghidEventTap)
      done = next
      try await Task.sleep(for: .milliseconds(12))
    }
  }

  /// Keys go to this app and never to the app that you use now.
  private func press(_ code: CGKeyCode, _ flags: CGEventFlags = [], _ text: String? = nil) async throws {
    if user.hasTheMouse { throw Failure("user") }
    guard pid != 0 else { throw Failure("you can only read this window") }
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
    "right": 124, "down": 125, "up": 126, "home": 115, "end": 119, "pageup": 116, "pagedown": 121,
    "a": 0, "b": 11, "c": 8, "d": 2, "e": 14, "f": 3, "g": 5, "h": 4, "i": 34, "j": 38, "k": 40, "l": 37,
    "m": 46, "n": 45, "o": 31, "p": 35, "q": 12, "r": 15, "s": 1, "t": 17, "u": 32, "v": 9, "w": 13,
    "x": 7, "y": 16, "z": 6, "0": 29, "1": 18, "2": 19, "3": 20, "4": 21, "5": 23, "6": 22, "7": 26,
    "8": 28, "9": 25,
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

func number(_ value: Any?) -> Double { (value as? NSNumber)?.doubleValue ?? 0 }
