// Throwaway (#432): which way of asking Vision works on the xcode-27 runners.
import AppKit
import Foundation
import Metal
import Vision
let path = CommandLine.arguments[1]
setbuf(stdout, nil)
print("macOS", ProcessInfo.processInfo.operatingSystemVersionString, "| Metal:", MTLCreateSystemDefaultDevice()?.name ?? "none")
let image = NSImage(contentsOfFile: path)!
let cg = image.cgImage(forProposedRect: nil, context: nil, hints: nil)!
func report(_ name: String, _ body: () throws -> [String]) {
  let start = Date()
  do {
    let lines = try body()
    print("OK   \(name): \(lines.count) lines in \(String(format: "%.1f", Date().timeIntervalSince(start)))s: \(lines.prefix(4).joined(separator: " | "))")
  } catch {
    let e = error as NSError
    print("FAIL \(name): \(e.domain) \(e.code) \(e.localizedDescription) \(e.userInfo)")
  }
}
func classic(_ setup: (VNRecognizeTextRequest) throws -> Void) throws -> [String] {
  let r = VNRecognizeTextRequest()
  r.recognitionLevel = .accurate
  r.recognitionLanguages = ["en-US", "zh-Hant"]
  r.usesLanguageCorrection = false
  try setup(r)
  try VNImageRequestHandler(cgImage: cg, options: [:]).perform([r])
  return (r.results ?? []).compactMap { $0.topCandidates(1).first?.string }
}
print("revisions:", VNRecognizeTextRequest.supportedRevisions, "default", VNRecognizeTextRequest.defaultRevision)
report("languages") { try VNRecognizeTextRequest().supportedRecognitionLanguages() }
report("as now") { try classic { _ in } }
report("as now, again") { try classic { _ in } }
report("CPU compute device") {
  try classic { r in
    for (stage, devices) in try r.supportedComputeStageDevices {
      print("     stage", stage.rawValue, devices.map { "\($0)".prefix(40) })
      for device in devices { if case .cpu = device { r.setComputeDevice(device, for: stage) } }
    }
  }
}
report("usesCPUOnly") { try classic { $0.usesCPUOnly = true } }
for revision in VNRecognizeTextRequest.supportedRevisions.sorted() {
  report("revision \(revision)") { try classic { $0.revision = revision } }
  report("revision \(revision) on the CPU") { try classic { $0.revision = revision; $0.usesCPUOnly = true } }
}
report("English only") { try classic { $0.recognitionLanguages = ["en-US"] } }
report("Chinese only") { try classic { $0.recognitionLanguages = ["zh-Hant"] } }
report("fast, English") { try classic { $0.recognitionLevel = .fast; $0.recognitionLanguages = ["en-US"] } }
report("from the file") {
  let r = VNRecognizeTextRequest()
  r.recognitionLanguages = ["en-US", "zh-Hant"]
  try VNImageRequestHandler(url: URL(fileURLWithPath: path)).perform([r])
  return (r.results ?? []).compactMap { $0.topCandidates(1).first?.string }
}
let done = DispatchSemaphore(value: 0)
Task.detached {
  let start = Date()
  do {
    var r = RecognizeTextRequest()
    r.recognitionLevel = .accurate
    r.recognitionLanguages = [Locale.Language(identifier: "en-US"), Locale.Language(identifier: "zh-Hant")]
    r.usesLanguageCorrection = false
    let found = try await r.perform(on: cg)
    print("OK   new Swift request: \(found.count) lines in \(Date().timeIntervalSince(start))s")
  } catch { print("FAIL new Swift request: \(error)") }
  done.signal()
}
done.wait()
