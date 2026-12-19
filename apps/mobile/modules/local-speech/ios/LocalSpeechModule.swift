import AVFoundation
import ExpoModulesCore
import Foundation
import FoundationModels
import Speech

public class LocalSpeechModule: Module {
  private var engine: AVAudioEngine?
  private var inputContinuation: Any?
  private var analysisTask: Task<Void, Never>?
  private var resultTask: Task<Void, Never>?
  private var analyzer: Any?
  private var lastText = ""
  private var listening = false
  private var cancelled = false

  public func definition() -> ModuleDefinition {
    Name("LocalSpeech")
    Events("onSpeechEvent")

    AsyncFunction("probeSpeech") { () async -> [String: Any] in
      await self.probeSpeech()
    }

    AsyncFunction("downloadSpeech") { () async throws in
      try await self.downloadSpeech()
    }

    AsyncFunction("startListening") { () async throws in
      try await self.startListening()
    }

    AsyncFunction("stopListening") { () async in
      await self.stopListening(emitFinal: true)
    }

    AsyncFunction("cancelListening") { () async in
      await self.stopListening(emitFinal: false)
    }

    AsyncFunction("probeLanguage") { () -> [String: Any] in
      self.probeLanguage()
    }

    AsyncFunction("downloadLanguage") { () async throws in
      // Apple's on-device model ships with the system. Nothing to download.
    }

    AsyncFunction("interpret") { (phrases: [String], today: String) async throws -> [String: Any] in
      try await self.interpret(phrases: phrases, today: today)
    }

    AsyncFunction("suggestReview") { (input: [String: Any]) async throws -> [String: Any] in
      try await self.suggestReview(input: input)
    }
  }

  private func probeSpeech() async -> [String: Any] {
    guard #available(iOS 26.0, *) else {
      return status("unavailable", reason: "On-device speech needs iOS 26 or later.")
    }
    if SpeechTranscriber.isAvailable,
       let locale = await SpeechTranscriber.supportedLocale(equivalentTo: Locale.current) {
      let transcriber = SpeechTranscriber(locale: locale, preset: .progressiveTranscription)
      return await assetStatus(for: transcriber, locale: locale)
    }
    if let locale = await DictationTranscriber.supportedLocale(equivalentTo: Locale.current) {
      let transcriber = DictationTranscriber(locale: locale, preset: .progressiveLongDictation)
      return await assetStatus(for: transcriber, locale: locale)
    }
    return status("unavailable", reason: "This device has no on-device speech model for the current language.")
  }

  @available(iOS 26.0, *)
  private func assetStatus(for module: any SpeechModule, locale: Locale) async -> [String: Any] {
    let asset = await AssetInventory.status(forModules: [module])
    switch asset {
    case .installed:
      return status("ready", locale: locale.identifier)
    case .supported, .downloading:
      return status("needs_download", locale: locale.identifier, reason: "Download the on-device speech model for this language.")
    case .unsupported:
      return status("unavailable", reason: "On-device speech does not support this language.")
    }
  }

  private func downloadSpeech() async throws {
    guard #available(iOS 26.0, *) else {
      throw LocalSpeechError.unavailable("On-device speech needs iOS 26 or later.")
    }
    let module = try await currentSpeechModule()
    if let request = try await AssetInventory.assetInstallationRequest(supporting: [module]) {
      try await request.downloadAndInstall()
    }
  }

  @available(iOS 26.0, *)
  private func currentSpeechModule() async throws -> any SpeechModule {
    if SpeechTranscriber.isAvailable,
       let locale = await SpeechTranscriber.supportedLocale(equivalentTo: Locale.current) {
      return SpeechTranscriber(locale: locale, preset: .progressiveTranscription)
    }
    if let locale = await DictationTranscriber.supportedLocale(equivalentTo: Locale.current) {
      return DictationTranscriber(locale: locale, preset: .progressiveLongDictation)
    }
    throw LocalSpeechError.unavailable("This device has no on-device speech model for the current language.")
  }

  private func startListening() async throws {
    guard #available(iOS 26.0, *) else {
      throw LocalSpeechError.unavailable("On-device speech needs iOS 26 or later.")
    }
    if listening {
      await stopListening(emitFinal: false)
    }
    try await requestSpeechAccess()
    let probe = await probeSpeech()
    guard probe["state"] as? String == "ready" else {
      throw LocalSpeechError.unavailable((probe["reason"] as? String) ?? "On-device speech is not ready.")
    }

    cancelled = false
    lastText = ""
    listening = true

    let module = try await currentSpeechModule()
    guard let format = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [module]) else {
      listening = false
      throw LocalSpeechError.unavailable("The speech model has no compatible audio format.")
    }

    let (stream, continuation) = AsyncStream.makeStream(of: AnalyzerInput.self)
    inputContinuation = continuation
    let analyzer = SpeechAnalyzer(modules: [module])
    self.analyzer = analyzer

    resultTask = Task { [weak self] in
      await self?.readResults(from: module)
    }
    analysisTask = Task { [weak self] in
      do {
        let last = try await analyzer.analyzeSequence(stream)
        if let last {
          try await analyzer.finalizeAndFinish(through: last)
        } else {
          try await analyzer.finalizeAndFinishThroughEndOfInput()
        }
      } catch {
        self?.emit(type: "error", message: error.localizedDescription)
      }
    }

    try startEngine(format: format, continuation: continuation)
  }

  @available(iOS 26.0, *)
  private func startEngine(
    format: AVAudioFormat,
    continuation: AsyncStream<AnalyzerInput>.Continuation
  ) throws {
    let engine = AVAudioEngine()
    let input = engine.inputNode
    let hardware = input.outputFormat(forBus: 0)
    let converter: Any?
    if #available(iOS 27.0, *) {
      converter = AnalyzerInputConverter(analyzerFormat: format)
    } else {
      converter = nil
    }
    input.installTap(onBus: 0, bufferSize: 4096, format: hardware) { buffer, time in
      if #available(iOS 27.0, *), let converter = converter as? AnalyzerInputConverter {
        let inputs = (try? converter.convert(buffer, at: time)) ?? []
        for item in inputs {
          continuation.yield(item)
        }
      } else {
        continuation.yield(AnalyzerInput(buffer: buffer))
      }
    }
    engine.prepare()
    try engine.start()
    self.engine = engine
  }

  @available(iOS 26.0, *)
  private func readResults(from module: any SpeechModule) async {
    do {
      if let transcriber = module as? SpeechTranscriber {
        for try await result in transcriber.results {
          let text = String(result.text.characters)
          lastText = text
          emit(type: result.isFinal ? "final" : "partial", text: text)
        }
      } else if let transcriber = module as? DictationTranscriber {
        for try await result in transcriber.results {
          let text = String(result.text.characters)
          lastText = text
          emit(type: result.isFinal ? "final" : "partial", text: text)
        }
      }
    } catch {
      if !cancelled {
        emit(type: "error", message: error.localizedDescription)
      }
    }
  }

  private func stopListening(emitFinal: Bool) async {
    guard listening else { return }
    listening = false
    cancelled = !emitFinal
    engine?.inputNode.removeTap(onBus: 0)
    engine?.stop()
    engine = nil
    if #available(iOS 26.0, *) {
      (inputContinuation as? AsyncStream<AnalyzerInput>.Continuation)?.finish()
    }
    inputContinuation = nil
    if !emitFinal, #available(iOS 26.0, *), let analyzer = analyzer as? SpeechAnalyzer {
      await analyzer.cancelAndFinishNow()
    }
    await analysisTask?.value
    analysisTask = nil
    resultTask?.cancel()
    resultTask = nil
    analyzer = nil
    if emitFinal {
      emit(type: "final", text: lastText)
    }
  }

  private func requestSpeechAccess() async throws {
    let speech = await withCheckedContinuation { continuation in
      SFSpeechRecognizer.requestAuthorization { status in
        continuation.resume(returning: status == .authorized)
      }
    }
    let microphone = await withCheckedContinuation { continuation in
      AVAudioApplication.requestRecordPermission { granted in
        continuation.resume(returning: granted)
      }
    }
    if !speech {
      throw LocalSpeechError.unavailable("Speech recognition permission was denied.")
    }
    if !microphone {
      throw LocalSpeechError.unavailable("Microphone permission was denied.")
    }
  }

  private func probeLanguage() -> [String: Any] {
    guard #available(iOS 26.0, *) else {
      return status("unavailable", reason: "The on-device language model needs iOS 26 or later.")
    }
    switch SystemLanguageModel.default.availability {
    case .available:
      return status("ready", locale: Locale.current.identifier)
    case .unavailable(.modelNotReady):
      return status("needs_download", reason: "The on-device language model is still preparing.")
    case .unavailable(.appleIntelligenceNotEnabled):
      return status("unavailable", reason: "Turn on Apple Intelligence to use the on-device language model.")
    case .unavailable(.deviceNotEligible):
      return status("unavailable", reason: "This device does not support the on-device language model.")
    case .unavailable:
      return status("unavailable", reason: "The on-device language model is unavailable.")
    }
  }

  private func interpret(phrases: [String], today: String) async throws -> [String: Any] {
    guard #available(iOS 26.0, *), SystemLanguageModel.default.isAvailable else {
      throw LocalSpeechError.unavailable("The on-device language model is unavailable.")
    }
    let prompt = """
    Today is \(today). Map these unmatched task phrases onto fields.
    Fields: title, notes, estimateMinutes (integer 1-1440 or null), priority (high, medium, low, or null), scheduledDate (YYYY-MM-DD or null), dueDate (YYYY-MM-DD or null), status (todo, in_progress, done, or cancelled).
    Return only JSON with those keys and an unmatched array of phrases you could not map. Omit fields you cannot fill.
    Phrases:
    \(phrases.map { "- \($0)" }.joined(separator: "\n"))
    """
    let session = LanguageModelSession(instructions: "You map spoken task updates. Reply with JSON only.")
    let response = try await session.respond(to: prompt)
    return jsonObject(from: response.content, fallback: phrases)
  }

  private func suggestReview(input: [String: Any]) async throws -> [String: Any] {
    guard #available(iOS 26.0, *), SystemLanguageModel.default.isAvailable else {
      throw LocalSpeechError.unavailable("The on-device language model is unavailable.")
    }
    let title = input["title"] as? String ?? ""
    let notes = input["notes"] as? String ?? ""
    let estimate = input["estimateMinutes"] as? Int
    let prompt = """
    Suggest one small improvement for this task. Return only JSON with optional title, optional notes, optional estimateMinutes, and a short note explaining the suggestion.
    Title: \(title)
    Description: \(notes)
    Estimate minutes: \(estimate.map(String.init) ?? "none")
    """
    let session = LanguageModelSession(instructions: "You review one task. Reply with JSON only.")
    let response = try await session.respond(to: prompt)
    return jsonObject(from: response.content, fallback: [])
  }

  private func jsonObject(from text: String, fallback: [String]) -> [String: Any] {
    let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
    let jsonText: String
    if let start = trimmed.firstIndex(of: "{"), let end = trimmed.lastIndex(of: "}") {
      jsonText = String(trimmed[start...end])
    } else {
      return ["unmatched": fallback]
    }
    guard let data = jsonText.data(using: .utf8),
          let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
      return ["unmatched": fallback]
    }
    return object
  }

  private func emit(type: String, text: String? = nil, message: String? = nil) {
    var payload: [String: Any] = ["type": type]
    if let text { payload["text"] = text }
    if let message { payload["message"] = message }
    sendEvent("onSpeechEvent", payload)
  }

  private func status(_ state: String, locale: String? = nil, reason: String? = nil) -> [String: Any] {
    var payload: [String: Any] = ["state": state]
    if let locale { payload["locale"] = locale }
    if let reason { payload["reason"] = reason }
    return payload
  }
}

private enum LocalSpeechError: Error, LocalizedError {
  case unavailable(String)
  var errorDescription: String? {
    switch self {
    case .unavailable(let message):
      return message
    }
  }
}
