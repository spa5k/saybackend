// Turns speech into text on this Mac, while it is spoken.
//
//   listen speech.aiff
//
// It reads the file at the speed of speech, as a microphone would, and sends
// {"text":"..."} for each finished sentence, then {"end":true}.
import AVFoundation
import Speech

func say(_ object: [String: Any]) {
  var line = try! JSONSerialization.data(withJSONObject: object)
  line.append(10)
  FileHandle.standardOutput.write(line)
}

let file = try AVAudioFile(forReading: URL(fileURLWithPath: CommandLine.arguments[1]))
let transcriber = SpeechTranscriber(locale: Locale(identifier: "en-US"), preset: .progressiveTranscription)
guard
  let format = await SpeechAnalyzer.bestAvailableAudioFormat(
    compatibleWith: [transcriber], considering: file.processingFormat),
  let converter = AVAudioConverter(from: file.processingFormat, to: format)
else { fatalError("No speech model for this audio") }

let (input, feed) = AsyncStream.makeStream(of: AnalyzerInput.self)
let analyzer = SpeechAnalyzer(modules: [transcriber])

/// What was heard since the last sentence. The recognizer corrects it while it
/// listens, and it calls it final about two seconds after the last word. That
/// is a long wait, so a short silence ends the sentence, and the words that
/// were sent are left out of the final text.
actor Sentence {
  var words: [Substring] = []
  var sent = 0

  func heard(_ text: String, final: Bool) {
    words = Array(text.split(separator: " ").dropFirst(sent))
    guard final else { return }
    send()
    sent = 0
  }

  func send() {
    if !words.isEmpty { say(["text": words.joined(separator: " ")]) }
    sent += words.count
    words = []
  }
}

let sentence = Sentence()
let results = Task {
  for try await result in transcriber.results {
    await sentence.heard(String(result.text.characters), final: result.isFinal)
  }
}
try await analyzer.start(inputSequence: input)
say(["start": true])

// A tenth of a second of sound, each tenth of a second.
let rate = file.processingFormat.sampleRate
let clock = ContinuousClock()
var next = clock.now
var quiet = 0
var spoke = false
while file.framePosition < file.length {
  let size = AVAudioFrameCount(rate / 10)
  let sound = AVAudioPCMBuffer(pcmFormat: file.processingFormat, frameCapacity: size)!
  try file.read(into: sound, frameCount: size)
  let space = AVAudioFrameCount(Double(size) * format.sampleRate / rate) + 64
  let converted = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: space)!
  var used = false
  converter.convert(to: converted, error: nil) { _, status in
    status.pointee = used ? .noDataNow : .haveData
    used = true
    return sound
  }
  feed.yield(AnalyzerInput(buffer: converted))
  let samples = UnsafeBufferPointer(start: sound.floatChannelData![0], count: Int(sound.frameLength))
  if samples.contains(where: { abs($0) > 0.01 }) {
    spoke = true
    quiet = 0
  } else {
    quiet += 1
  }
  if spoke && quiet == 8 {
    spoke = false
    await sentence.send()
  }
  next += .milliseconds(100)
  try await clock.sleep(until: next)
}
feed.finish()
try await analyzer.finalizeAndFinishThroughEndOfInput()
try await results.value
say(["end": true])
