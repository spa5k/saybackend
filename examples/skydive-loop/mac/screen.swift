// The hands and eyes of the loop on a Mac. It sees and controls only the apps
// that you name.
//
//   screen "Calendar,Mail:Lunch" frame.rgb [recording.mp4]
//
// "Mail:Lunch" is only the Mail window with "Lunch" in its title. The other
// windows of Mail are never captured, and the helper stops if Mail opens one.
// With "Mail:Lunch:read" the loop can read that window, but it can't click or
// type in it.
//
// It reads one JSON command for each line on stdin and answers on stdout:
//   {"id":1,"op":"look"}                 writes the newest frame to frame.rgb
//   {"id":2,"op":"click","x":10,"y":20}  places are pixels in the frame, and
//                                        "times":2 is a double click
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

// MARK: - Start

let arguments = CommandLine.arguments
guard arguments.count >= 3 else { fail("usage: screen \"App,App:title\" frame.rgb [recording.mp4]") }
guard CGPreflightScreenCaptureAccess() else {
  CGRequestScreenCaptureAccess()
  fail("Give this terminal the Screen Recording permission.")
}

/// The windows of this app that people see as windows, not menus or signs.
func normalWindows(_ pids: Set<pid_t>) -> Set<CGWindowID> {
  let all = CGWindowListCopyWindowInfo([.optionOnScreenOnly], kCGNullWindowID) as? [[String: Any]] ?? []
  return Set(all.compactMap { item in
    guard let owner = item[kCGWindowOwnerPID as String] as? pid_t, pids.contains(owner),
      item[kCGWindowLayer as String] as? Int == 0,
      let dict = item[kCGWindowBounds as String] as? NSDictionary,
      let bounds = CGRect(dictionaryRepresentation: dict), bounds.width > 250, bounds.height > 250
    else { return nil }
    return item[kCGWindowNumber as String] as? CGWindowID
  })
}

@MainActor func run() async throws {
  // "Mail:Lunch" is an app and a part of a window title.
  let targets = arguments[1].split(separator: ",").map { $0.split(separator: ":", maxSplits: 2).map(String.init) }
  let running = targets.map { target in
    guard let app = NSWorkspace.shared.runningApplications.first(where: { $0.localizedName == target[0] })
    else { fail("\(target[0]) is not open.") }
    return app
  }
  for app in running.reversed() {
    app.activate()
    try await Task.sleep(for: .milliseconds(400))
  }

  let content = try await SCShareableContent.excludingDesktopWindows(true, onScreenWindowsOnly: true)
  let chosen = zip(targets, running).map { target, app in
    let windows = content.windows.filter {
      $0.owningApplication?.processID == app.processIdentifier && $0.windowLayer == 0
        && (target.count == 1 || ($0.title ?? "").contains(target[1]))
    }
    guard
      let window = windows.max(by: {
        $0.frame.width * $0.frame.height < $1.frame.width * $1.frame.height
      })
    else { fail("\(target.joined(separator: ":")) has no window.") }
    return window
  }
  let frame = chosen.dropFirst().reduce(chosen[0].frame) { $0.union($1.frame) }
  guard let display = content.displays.first(where: { $0.frame.contains(frame) }) else {
    fail("The windows must be on one display.")
  }
  let pids = running.map(\.processIdentifier)
  let apps = content.applications.filter { pids.contains($0.processID) }
  // An app with a title shows one window only. Its other windows stay private.
  let strict = Set(zip(targets, pids).filter { $0.0.count > 1 }.map(\.1))
  let readOnly = Set(zip(targets, pids).filter { $0.0.last == "read" && $0.0.count == 3 }.map(\.1))
  let mine = Set(chosen.map(\.windowID))
  let others = content.windows.filter {
    strict.contains($0.owningApplication?.processID ?? 0) && !mine.contains($0.windowID)
  }
  let hidden = Set(others.map(\.windowID))

  // The menus and dialogs of these apps are in the picture, and nothing else.
  var filter = SCContentFilter(display: display, including: apps, exceptingWindows: others)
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
  let signs = now.windows.filter { sign in
    pids.contains(sign.owningApplication?.processID ?? 0) && sign.frame.height < 40
      && sign.frame.width < 120
      && chosen.contains { sign.frame.minY < $0.frame.minY + 40 && $0.frame.intersects(sign.frame) }
  }
  if !signs.isEmpty {
    filter = SCContentFilter(display: display, including: apps, exceptingWindows: others + signs)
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
  let hands = Hands(area: frame, pids: pids, hidden: hidden, readOnly: readOnly)
  say([
    "event": "open", "width": Int(frame.width), "height": Int(frame.height),
    "windows": zip(targets, chosen).map { target, window in
      [
        "app": target[0], "readOnly": target.count == 3 && target[2] == "read", "left": Int(window.frame.minX - frame.minX),
        "top": Int(window.frame.minY - frame.minY), "right": Int(window.frame.maxX - frame.minX),
        "bottom": Int(window.frame.maxY - frame.minY),
      ] as [String: Any]
    },
  ])

  for try await line in FileHandle.standardInput.bytes.lines {
    guard let order = try JSONSerialization.jsonObject(with: Data(line.utf8)) as? [String: Any]
    else { continue }
    var reply: [String: Any] = ["id": order["id"] ?? 0, "ok": true]
    let point = hands.onScreen(number(order["x"]), number(order["y"]))
    if !normalWindows(strict).subtracting(hidden).isSubset(of: mine) {
      fail("An app opened another window. The helper stops, so that nobody sees it.")
    }
    do {
      switch order["op"] as? String {
      case "look":
        let (width, height) = try eyes.write(to: arguments[2])
        reply["width"] = width
        reply["height"] = height
      case "click": try await hands.click(point, times: max(1, Int(number(order["times"]))))
      case "drag":
        try await hands.drag(point, hands.onScreen(number(order["toX"]), number(order["toY"])))
      case "scroll": try await hands.scroll(point, Int(number(order["by"])))
      case "text": try await hands.type(order["text"] as? String ?? "")
      case "key": try await hands.key(order["key"] as? String ?? "")
      case "ready":
        while user.quietFor < 1.5 { try await Task.sleep(for: .milliseconds(100)) }
        user.giveBack()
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
