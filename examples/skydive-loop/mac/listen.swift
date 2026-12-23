// Turns speech into text on this Mac, while it is spoken.
//
//   listen speech.aiff    a file, at the speed of speech
//   listen mic            the microphone, until you stop it
//
// It sends {"hearing":"..."} while you talk, {"text":"..."} for each finished
// piece, and {"end":true} at the end of a file. The sound stays on this Mac.
import AVFoundation
import Speech

func say(_ object: [String: Any]) {
  var line = try! JSONSerialization.data(withJSONObject: object)
  line.append(10)
  FileHandle.standardOutput.write(line)
}

func fail(_ text: String) -> Never {
  FileHandle.standardError.write((text + "\n").data(using: .utf8)!)
  exit(1)
}

/// Gives the sound to the recognizer.
///
/// The recognizer works through the sound in blocks of one second, and it
/// waits for about two seconds of silence before it calls a sentence final. So
/// when the voice stops for 0.4 seconds, it gets that silence at once.
final class Ear: @unchecked Sendable {
  private let feed: AsyncStream<AnalyzerInput>.Continuation
  private let converter: AVAudioConverter
  private let format: AVAudioFormat
  private let silence: AVAudioPCMBuffer
  private var quiet = 0.0
  private var spoke = false
  /// The noise of the room: the quietest sound of the last seconds.
  private var room: Float = 0

  init?(from: AVAudioFormat, to: AVAudioFormat, feed: AsyncStream<AnalyzerInput>.Continuation) {
    guard let converter = AVAudioConverter(from: from, to: to) else { return nil }
    self.converter = converter
    self.feed = feed
    format = to
    silence = AVAudioPCMBuffer(pcmFormat: to, frameCapacity: AVAudioFrameCount(to.sampleRate * 2))!
    silence.frameLength = silence.frameCapacity
    for part in UnsafeMutableAudioBufferListPointer(silence.mutableAudioBufferList) {
      memset(part.mData, 0, Int(part.mDataByteSize))
    }
  }

  func hear(_ sound: AVAudioPCMBuffer) {
    let rate = sound.format.sampleRate
    let space = AVAudioFrameCount(Double(sound.frameLength) * format.sampleRate / rate) + 64
    let converted = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: space)!
    var used = false
    converter.convert(to: converted, error: nil) { _, status in
      status.pointee = used ? .noDataNow : .haveData
      used = true
      return sound
    }
    feed.yield(AnalyzerInput(buffer: converted))

    let samples = UnsafeBufferPointer(start: sound.floatChannelData![0], count: Int(sound.frameLength))
    let peak = samples.reduce(Float(0)) { max($0, abs($1)) }
    room = peak < room ? peak : room * 1.03 + 0.00001
    if peak > max(0.01, room * 2.5) {
      spoke = true
      quiet = 0
      return
    }
    quiet += Double(sound.frameLength) / rate
    if spoke && quiet > 0.35 {
      spoke = false
      feed.yield(AnalyzerInput(buffer: silence))
    }
  }
}

let name = CommandLine.arguments[1]
let microphone = name == "mic"
let engine = AVAudioEngine()
var file: AVAudioFile?
if microphone {
  guard AVCaptureDevice.default(for: .audio) != nil else {
    fail("This Mac has no microphone now. Connect one, such as AirPods, a USB microphone or an iPhone.")
  }
  guard await AVCaptureDevice.requestAccess(for: .audio) else {
    fail("Give the app that started this the Microphone permission, in System Settings > Privacy & Security.")
  }
} else {
  file = try AVAudioFile(forReading: URL(fileURLWithPath: name))
}
let source = file?.processingFormat ?? engine.inputNode.outputFormat(forBus: 0)

let transcriber = SpeechTranscriber(locale: Locale(identifier: "en-US"), preset: .progressiveTranscription)
let (input, feed) = AsyncStream.makeStream(of: AnalyzerInput.self)
guard
  let format = await SpeechAnalyzer.bestAvailableAudioFormat(
    compatibleWith: [transcriber], considering: source),
  let ear = Ear(from: source, to: format, feed: feed)
else { fail("No speech model for this sound") }

let analyzer = SpeechAnalyzer(modules: [transcriber])
let results = Task {
  for try await result in transcriber.results {
    let text = String(result.text.characters).trimmingCharacters(in: .whitespaces)
    if text.contains(where: \.isLetter) { say([result.isFinal ? "text" : "hearing": text]) }
  }
}
try await analyzer.start(inputSequence: input)

if let file {
  say(["start": true])
  let clock = ContinuousClock()
  var next = clock.now
  while file.framePosition < file.length {
    let size = AVAudioFrameCount(source.sampleRate / 10)
    let sound = AVAudioPCMBuffer(pcmFormat: source, frameCapacity: size)!
    try file.read(into: sound, frameCount: size)
    ear.hear(sound)
    next += .milliseconds(100)
    try await clock.sleep(until: next)
  }
  feed.finish()
  try await analyzer.finalizeAndFinishThroughEndOfInput()
  try await results.value
  say(["end": true])
} else {
  // Another microphone needs another format, so start again with that one.
  let changed = NotificationCenter.default.addObserver(
    forName: .AVAudioEngineConfigurationChange, object: engine, queue: nil
  ) { _ in fail("The microphone changed. Start again.") }
  engine.inputNode.installTap(
    onBus: 0, bufferSize: AVAudioFrameCount(source.sampleRate / 10), format: source
  ) { @Sendable sound, _ in ear.hear(sound) }
  try engine.start()
  say(["start": true])
  try await results.value
  withExtendedLifetime(changed) {}
}
