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
let transcriber = SpeechTranscriber(locale: Locale(identifier: "en-US"), preset: .transcription)
guard
  let format = await SpeechAnalyzer.bestAvailableAudioFormat(
    compatibleWith: [transcriber], considering: file.processingFormat),
  let converter = AVAudioConverter(from: file.processingFormat, to: format)
else { fatalError("No speech model for this audio") }

let (input, feed) = AsyncStream.makeStream(of: AnalyzerInput.self)
let analyzer = SpeechAnalyzer(modules: [transcriber])
let results = Task {
  for try await result in transcriber.results where result.isFinal {
    let text = String(result.text.characters).trimmingCharacters(in: .whitespacesAndNewlines)
    if !text.isEmpty { say(["text": text]) }
  }
}
try await analyzer.start(inputSequence: input)
say(["start": true])

// A tenth of a second of sound, each tenth of a second.
let rate = file.processingFormat.sampleRate
let clock = ContinuousClock()
var next = clock.now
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
  next += .milliseconds(100)
  try await clock.sleep(until: next)
}
feed.finish()
try await analyzer.finalizeAndFinishThroughEndOfInput()
try await results.value
say(["end": true])
