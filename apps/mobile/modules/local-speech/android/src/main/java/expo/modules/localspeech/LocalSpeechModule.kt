package expo.modules.localspeech

import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import com.google.mlkit.genai.common.DownloadStatus
import com.google.mlkit.genai.common.FeatureStatus
import com.google.mlkit.genai.prompt.Generation
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.util.Locale

class LocalSpeechModule : Module() {
  private val main = Handler(Looper.getMainLooper())
  private var recognizer: SpeechRecognizer? = null
  private var lastText = ""
  private var listening = false
  private var cancelled = false

  override fun definition() = ModuleDefinition {
    Name("LocalSpeech")
    Events("onSpeechEvent")

    AsyncFunction("probeSpeech") Coroutine { ->
      probeSpeech()
    }

    AsyncFunction("downloadSpeech") Coroutine { ->
      downloadSpeech()
    }

    AsyncFunction("startListening") Coroutine { ->
      startListening()
    }

    AsyncFunction("stopListening") Coroutine { ->
      stopListening(emitFinal = true)
    }

    AsyncFunction("cancelListening") Coroutine { ->
      stopListening(emitFinal = false)
    }

    AsyncFunction("probeLanguage") Coroutine { ->
      probeLanguage()
    }

    AsyncFunction("downloadLanguage") Coroutine { ->
      downloadLanguage()
    }

    AsyncFunction("interpret") Coroutine { phrases: List<String>, today: String ->
      interpret(phrases, today)
    }

    AsyncFunction("suggestReview") Coroutine { input: Map<String, Any?> ->
      suggestReview(input)
    }

    OnDestroy {
      main.post { destroyRecognizer() }
    }
  }

  private fun context() = appContext.reactContext ?: throw IllegalStateException("Android context is unavailable.")

  private fun probeSpeech(): Map<String, Any?> {
    val context = context()
    if (!SpeechRecognizer.isRecognitionAvailable(context)) {
      return status("unavailable", reason = "This phone has no speech recognizer.")
    }
    if (android.os.Build.VERSION.SDK_INT < 31 || !SpeechRecognizer.isOnDeviceRecognitionAvailable(context)) {
      return status(
        "needs_download",
        locale = Locale.getDefault().toLanguageTag(),
        reason = "Install the offline speech language for this phone.",
      )
    }
    return status("ready", locale = Locale.getDefault().toLanguageTag())
  }

  private fun downloadSpeech() {
    val intent = Intent(Settings.ACTION_VOICE_INPUT_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    context().startActivity(intent)
  }

  private suspend fun startListening() {
    val probe = probeSpeech()
    if (probe["state"] != "ready") {
      throw IllegalStateException((probe["reason"] as? String) ?: "On-device speech is not ready.")
    }
    withContext(Dispatchers.Main) {
      destroyRecognizer()
      cancelled = false
      lastText = ""
      listening = true
      val created = SpeechRecognizer.createOnDeviceSpeechRecognizer(context())
      recognizer = created
      created.setRecognitionListener(object : RecognitionListener {
        override fun onReadyForSpeech(params: Bundle?) {}
        override fun onBeginningOfSpeech() {}
        override fun onRmsChanged(rmsdB: Float) {}
        override fun onBufferReceived(buffer: ByteArray?) {}
        override fun onEndOfSpeech() {}
        override fun onError(error: Int) {
          if (cancelled) return
          listening = false
          emit("error", message = speechError(error))
        }
        override fun onResults(results: Bundle?) {
          val text = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty()
          lastText = text
          listening = false
          if (!cancelled) emit("final", text = text)
        }
        override fun onPartialResults(partialResults: Bundle?) {
          val text = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty()
          if (text.isNotEmpty()) {
            lastText = text
            emit("partial", text = text)
          }
        }
        override fun onEvent(eventType: Int, params: Bundle?) {}
      })
      val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
        putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
        putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
        putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault().toLanguageTag())
      }
      created.startListening(intent)
    }
  }

  private suspend fun stopListening(emitFinal: Boolean) {
    withContext(Dispatchers.Main) {
      cancelled = !emitFinal
      recognizer?.stopListening()
      if (!emitFinal) {
        destroyRecognizer()
        listening = false
      } else if (listening && lastText.isNotEmpty()) {
        // Final results arrive in onResults. If the recognizer already finished, keep that text.
      }
    }
  }

  private fun destroyRecognizer() {
    recognizer?.cancel()
    recognizer?.destroy()
    recognizer = null
  }

  private suspend fun probeLanguage(): Map<String, Any?> {
    return try {
      val model = Generation.getClient()
      when (model.checkStatus()) {
        FeatureStatus.AVAILABLE -> status("ready", locale = Locale.getDefault().toLanguageTag())
        FeatureStatus.DOWNLOADABLE, FeatureStatus.DOWNLOADING ->
          status("needs_download", reason = "Download Gemini Nano to use the on-device language model.")
        else -> status("unavailable", reason = "This phone does not support Gemini Nano.")
      }
    } catch (error: Exception) {
      status("unavailable", reason = error.message ?: "Gemini Nano is unavailable.")
    }
  }

  private suspend fun downloadLanguage() {
    val model = Generation.getClient()
    model.download().collect { status ->
      if (status is DownloadStatus.DownloadFailed) {
        throw IllegalStateException(status.e.message ?: "Gemini Nano download failed.")
      }
    }
  }

  private suspend fun interpret(phrases: List<String>, today: String): Map<String, Any?> {
    val prompt = """
      Today is $today. Map these unmatched task phrases onto fields.
      Fields: title, notes, estimateMinutes (integer 1-1440 or null), priority (high, medium, low, or null), scheduledDate (YYYY-MM-DD or null), dueDate (YYYY-MM-DD or null), status (todo, in_progress, done, or cancelled).
      Return only JSON with those keys and an unmatched array of phrases you could not map. Omit fields you cannot fill.
      Phrases:
      ${phrases.joinToString("\n") { "- $it" }}
    """.trimIndent()
    return jsonObject(generate(prompt), phrases)
  }

  private suspend fun suggestReview(input: Map<String, Any?>): Map<String, Any?> {
    val prompt = """
      Suggest one small improvement for this task. Return only JSON with optional title, optional notes, optional estimateMinutes, and a short note explaining the suggestion.
      Title: ${input["title"] ?: ""}
      Description: ${input["notes"] ?: ""}
      Estimate minutes: ${input["estimateMinutes"] ?: "none"}
    """.trimIndent()
    return jsonObject(generate(prompt), emptyList())
  }

  private suspend fun generate(prompt: String): String {
    val model = Generation.getClient()
    if (model.checkStatus() != FeatureStatus.AVAILABLE) {
      throw IllegalStateException("Gemini Nano is not ready.")
    }
    val response = model.generateContent(prompt)
    return response.candidates.firstOrNull()?.text ?: ""
  }

  private fun jsonObject(text: String, fallback: List<String>): Map<String, Any?> {
    val start = text.indexOf('{')
    val end = text.lastIndexOf('}')
    if (start < 0 || end <= start) return mapOf("unmatched" to fallback)
    return try {
      val json = JSONObject(text.substring(start, end + 1))
      json.keys().asSequence().associateWith { key -> json.opt(key) }
    } catch (_: Exception) {
      mapOf("unmatched" to fallback)
    }
  }

  private fun emit(type: String, text: String? = null, message: String? = null) {
    val payload = mutableMapOf<String, Any>("type" to type)
    if (text != null) payload["text"] = text
    if (message != null) payload["message"] = message
    sendEvent("onSpeechEvent", payload)
  }

  private fun status(state: String, locale: String? = null, reason: String? = null): Map<String, Any?> {
    val payload = mutableMapOf<String, Any?>("state" to state)
    if (locale != null) payload["locale"] = locale
    if (reason != null) payload["reason"] = reason
    return payload
  }

  private fun speechError(error: Int): String = when (error) {
    SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "Microphone permission was denied."
    SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED -> "Offline speech does not support this language."
    SpeechRecognizer.ERROR_NO_MATCH -> "No speech was detected."
    SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "No speech was detected."
    else -> "On-device speech failed. Try again."
  }
}
