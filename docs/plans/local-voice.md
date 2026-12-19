---
type: plan
id: plans-local-voice
title: Local voice on iPhone, iPad, and Android
status: proposed
summary: Free on-device models for transcription and task updates, with Grok Bot kept for conversation.
tags:
  - yatma
  - voice
  - mobile
---

# Local voice

Planning date 2026-12-19. Revised the same day to split local task work from the Grok Bot conversation.

## Context

People already dictate into Conversation and into New task capture. [useDictation](../../apps/mobile/src/features/dictation/index.ts) records with `expo-audio`, then [transcribeWithWhisperRpc](../../apps/mobile/src/features/dictation/whisper.ts) sends the audio to the Worker `transcribe` method. The Worker runs Cloudflare Workers AI Whisper or an HTTPS Whisper endpoint ([UserSpace](../../apps/worker/src/UserSpace.ts)). The recording is deleted after the call. The transcript is placed in the draft, or sent immediately when **Auto-send after dictate** is on.

The microphone is hidden until that connection exists. Conversation passes `onMic` only when `connected || dictation.recording` ([ChatDetailScreen](../../apps/mobile/src/features/chat/ChatDetailScreen.tsx)). Capture does the same with `canDictate` ([CaptureSheet](../../apps/mobile/src/features/capture/CaptureSheet.tsx)). A signed-out or offline phone can type a task and cannot speak one.

Task titles on [Tasks](../../apps/mobile/src/features/tasks/TasksScreen.tsx), [Today](../../apps/mobile/src/features/today/TodayScreen.tsx), and a [project list](../../apps/mobile/src/features/project/ProjectTaskList.tsx) are typed fields. [TaskSheet](../../apps/mobile/src/features/task/TaskSheet.tsx) is the selected-task dialog. Its header runs from the task code through Discuss, Today, Delete, and the sheet close control. The fields a person can already edit there are Task name, Description, Estimate, Priority, Scheduled date, Due date, and Status. Actual time appears only after the task is done.

Morning review reuses `useDictation` and tells the person that recording uses connected transcription ([morning review plan](morning-review.md)). [audioSession](../../apps/mobile/src/application/audioSession.ts) is the single owner signal between focus ambience and microphone capture. The private-alpha voice gate still asks for on-device transcription plus a cloud fallback, and records that real microphone input is unverified ([private-alpha V1](private-alpha.md)).

Grok Bot is the remote-operations path. From a task, a person can preview a title and an instruction and send them to a connected routine. The Bot keeps working after Yatma closes. The first Grok delivery does not import the reply back into the task ([Grok Bot plan](grok-bot.md)). Discuss on the task sheet opens the Yatma conversation. Everyday Yatma chat stays on the connected model.

The app is Expo SDK 58 and React Native 0.88, built with the iOS 27 SDK, and the iOS target supports iPad. Microphone copy already exists in [app.json](../../apps/mobile/app.json). There is no speech-recognition usage string and no local model catalog.

Decisions from this request:

- Cloud models stay available when the person chooses them.
- Yatma presents the free on-device models the phone can run, and the person picks which of those to use.
- Local models take transcription and the small inference jobs around a task: filling fields, enriching, and reviewing.
- Grok Bot remains the conversation that can do remote work. A spoken task update does not become a Grok turn.
- The task sheet grows a microphone at the trailing end of its header. A tap narrates changes to the open task.
- People learn a functional pattern. They say a label, then the answer, and they finish with “update”.

Assumptions, so a later fact can replace them:

- Spoken audio is not stored. A composer listen becomes text. A task-sheet listen becomes a field patch.
- The first acceptance language is the device locale. English on a current iPhone, iPad, and Android phone is the set that must pass.
- Web keeps connected transcription and has no local model catalog. This plan’s local outcome is iOS, iPadOS, and Android.
- “Free” means no Yatma or provider charge for the inference. Apple’s on-device speech model and the on-device Foundation Model stay in system storage ([WWDC25 session 277](https://developer.apple.com/videos/play/wwdc2025/277/), [Foundation Models](https://developer.apple.com/documentation/foundationmodels), accessed 2026-12-19). Gemini Nano, reached through ML Kit GenAI, also runs on the device with no server cost ([Gemini Nano](https://developer.android.com/ai/gemini-nano), updated 2026-12-14). A bundled Whisper or Llama checkpoint is a later catalog entry, because tiny and base speech models already cost roughly 151–291 MB to download ([speech-to-text size notes](https://micdrop.dev/blog/speech-to-text-react-native), accessed 2026-12-19).

Unknown until T1: which phones report SpeechTranscriber, the on-device Foundation Model, Android on-device speech, and Gemini Nano. Also unknown: whether a listen can run while focus ambience holds the audio session.

## Constraints

- Shared domain code stays in `@yatma/core` and still imports only `effect`. Speech engines and language-model calls stay in the mobile host. They do not import the Worker.
- The existing `transcribe` RPC stays the connected speech contract ([TranscribeRpc](../../packages/core/src/rpc.ts)). A local listen does not call it.
- Conversation send, Discuss, and **Delegate to Grok Bot** keep their current destinations. The task-sheet microphone never calls `chat.send` and never calls the Grok webhook.
- The person opts in before audio or a transcript leaves the device. The catalog shows connected transcription, and a separate connected field helper, as choices. Both default off.
- Android on-device speech uses `SpeechRecognizer.createOnDeviceSpeechRecognizer` when `isOnDeviceRecognitionAvailable` is true, and fails closed otherwise. `EXTRA_PREFER_OFFLINE` may have no effect ([RecognizerIntent](https://developer.android.com/reference/android/speech/RecognizerIntent), updated 2026-12-17). Those factory methods are deprecated at API level 10000. T1 re-reads the page and keeps the fail-closed behaviour if the replacement cannot prove the audio stayed on the device.
- A task narration may change only Task name, Description, Estimate, Priority, Scheduled date, Due date, and Status. Delete, cover, project, todos, and reported time stay on their existing controls.
- The patch is validated before any write. An unknown label, an estimate outside 1–1440, or a date the parser cannot resolve stays unmatched. Unmatched text does not change a field. Fields the person did not name stay as they are.
- “Update” saves only when every recognised answer mapped. Anything unmatched leaves the preview on screen and writes nothing.
- The save uses the existing task writer, one undoable update. A second edit of the same field after that save follows the writer’s normal last-write behaviour.
- Listening acquires `audioSession.acquireRecording` for the whole listen, so focus ambience yields the session and gets it back.
- iOS needs `NSSpeechRecognitionUsageDescription`. The microphone and speech strings say that transcription and task updates stay on the device unless a connected choice is on.
- The native module ships in the dev client and in EAS builds. Expo Go cannot load it.
- UI code stays functional React. Swift and Kotlin may use the platform types those APIs require. The TypeScript boundary is functions and plain results.
- Morning review keeps confirm-before-apply. It gains the local transcript and does not gain the field-patch command.

## Outcomes

On a signed-out iPhone, iPad, or Android phone, with the network off and the chosen local speech model installed:

- Conversation, New task capture, and a new-task title field show a microphone without an account.
- With the field empty, that microphone is the round primary button. After words are in the field, the same button is Send or Save.
- A tap starts listening. Partial text appears in the field. Stop leaves an editable transcript. Cancel clears the words from that listen.
- Sending a chat line still starts the connected conversation, including a turn that can delegate work to Grok Bot. The local model does not answer the conversation.

On the open task sheet, with a local speech model installed:

- The trailing header control is a microphone, labelled “Narrate changes to this task”.
- The sheet shows the speaking pattern: say the label, say the answer, say update.
- “Task name, Call the printer. Estimate, 15 minutes. Priority, high. Due date, Friday. Description, waiting on the quote. Update.” fills those fields and leaves Scheduled date and Status untouched.
- The person can read the preview, change a field by hand, and undo the update after it saves.
- A phrase that matches no label, such as “Cover, the workshop photo”, appears under Not applied, and the other answers wait unsaved until the person fixes or drops that phrase.

Settings lists the free local models this phone can run, with ready, download, or unavailable on each row. Connected transcription and connected field help are separate rows, off until the person turns them on. The connected field helper, once implemented, returns the same patch and does not post a conversation message.

The following horizon, after narration works, uses the same local language model to enrich and review a task: a clearer task name, a description drafted from the fields already there, or a note that the estimate and the description disagree. Each suggestion waits for an explicit accept. Grok Bot remains the place for remote work.

## Outputs

| Horizon | Output | Required contents | Acceptance evidence |
| --- | --- | --- | --- |
| This plan | This document | The split between local task work and Grok, the speaking pattern, the patch shape | Linked from [the documentation index](../README.md) |
| First delivery | Local speech adapter | The shape in [Interfaces](#interfaces) | Tests for ready, needs-download, unavailable, partial, final, cancel. A device note that the local path issued no `transcribe` RPC |
| First delivery | Model catalog | One row per free local model the probe can see, plus the two connected choices defaulting off | A fresh install shows the connected rows off. A ready speech row is enough to show the microphone |
| First delivery | Voice entry | Composer, capture, and the three title fields | Speak a task title and a chat line, edit one character, save, reload |
| First delivery | Task narration | Header mic, the label script, preview, Update | The printer example saves the five named fields and no others. An unknown label blocks the save |
| Device gate | Ledger on this plan | Device, OS, which models reported ready, airplane-mode result, whether audio or the transcript left the device | iPhone, iPad, and one Android phone each have a row. A simulator transcript does not satisfy the row |
| Next horizon | Local enrich and review | A suggestion the person accepts or discards, produced by the installed local language model | No Grok call and no write before accept |

## Approach

Two local jobs, and one cloud conversation.

Transcription turns speech into text for the composer, capture, a new-task title, and morning review. The task sheet does the second job: it turns a finished utterance into a field patch. Grok Bot, reached from Discuss or **Delegate to Grok Bot**, remains the conversation that can keep working away from the phone.

The catalog is the chooser. Each row names the model, the job it does, and whether it is ready, needs a system download, or is unavailable on this phone. The first rows are the system models, which are free of a Yatma charge:

| Model | Job | Platform |
| --- | --- | --- |
| SpeechTranscriber, with DictationTranscriber when that module is unavailable | Transcription | iOS and iPadOS, through SpeechAnalyzer |
| On-device Apple Foundation Model | Field patch, and later enrich and review | iPhone and iPad that support Apple Intelligence |
| On-device SpeechRecognizer | Transcription | Android, when the offline pack is installed |
| Gemini Nano through ML Kit GenAI | Transcription and the field patch | Android devices with AICore |

A person can turn a ready row on. Yatma downloads a system asset only after they ask. Connected transcription stays the existing Worker path. Connected field help is off until its read-only call exists, and it returns the patch below without writing the task or posting into the thread.

Speech on Apple uses the analyzer input sequence from the microphone, so the app does not record a file in order to upload it. `expo-speech-recognition` stays unused. It wraps `SFSpeechRecognizer`, and a request for on-device recognition could continue over the network when the locale had no on-device model ([jamsch/expo-speech-recognition#169](https://github.com/jamsch/expo-speech-recognition/issues/169)).

The composer’s round button follows the field. Empty and idle, it is Dictate. While listening, it is Stop. With text, it is Send. Title fields use Save in place of Send. The morning-review plan already rules out a pulsing microphone. This plan keeps that.

The task sheet teaches the pattern in one line under the header while the mic is available:

> Say the label, then the answer. Say update to save. Task name. Description. Estimate. Priority. Scheduled date. Due date. Status.

The words match the labels on the sheet. “15 minutes” and “an hour” are estimates. Priority accepts high, medium, low, and none. Status accepts to do, in progress, done, and cancelled. Scheduled date accepts today, this week, next week, and later. Due date accepts today, tomorrow, a weekday, and a spoken calendar date. The local language model resolves “Friday” against the device’s today. The deterministic parser handles the labelled form, the minute and hour estimates, the priority and status words, and the schedule words. Weekday names and loose phrasing wait for the language model. When that model is not installed, those phrases stay in Not applied and the labelled fields the parser understood still appear in the preview.

Saying update, or tapping Update, validates the patch. A clean patch saves through the existing task writer. A patch with an unmatched phrase stays on screen. Cancel discards the listen and does not touch the saved task.

Web `probeLocalSpeech` resolves unavailable. A signed-in web session can keep using connected transcription. The task-sheet mic is hidden on web until a local model or the connected field helper is on.

Enrich and review come after the narration gate. They use the installed language model, show a suggestion, and write only on accept. They are not a second conversation.

## Interfaces

Speech and the language model are mobile adapters. The patch schema is the shared contract between the parser, the model, and TaskSheet. Proposed speech module: `apps/mobile/modules/local-speech`, with a wrapper at `apps/mobile/src/features/dictation/localSpeech.ts`. Proposed patch module: a pure function in `@yatma/core`, consumed by the sheet and by the model adapter. The patch type below is a proposal until T8 lands it. T8 is the coordination point for that schema.

```ts
type LocalSpeechStatus =
  | { readonly state: "ready"; readonly locale: string }
  | { readonly state: "needs_download"; readonly locale: string }
  | { readonly state: "unavailable"; readonly reason: string };

type LocalSpeechEvent =
  | { readonly type: "partial"; readonly text: string }
  | { readonly type: "final"; readonly text: string }
  | { readonly type: "error"; readonly message: string };

type SpokenTaskPatch = {
  readonly title?: string;
  readonly notes?: string;
  readonly estimateMinutes?: number | null;
  readonly priority?: "high" | "medium" | "low" | null;
  readonly scheduledDate?: "today" | "this_week" | "next_week" | "later" | string | null;
  readonly dueDate?: string | null;
  readonly status?: "todo" | "in_progress" | "done" | "cancelled";
  readonly unmatched: readonly string[];
};
```

| Operation | Input | Output | Failure |
| --- | --- | --- | --- |
| `probeLocalModels` | none | One status per catalog row | An unexpected native exception rejects. Unavailable is a status, so typing still works |
| `listenLocalSpeech` | a handler for each speech event | stop and cancel functions | `stop` emits `final`. `cancel` emits no `final` |
| `parseSpokenTaskUpdate` | transcript and today’s date | `SpokenTaskPatch` | Never throws for ordinary speech. Unknown labels and bad values go to `unmatched` |
| `interpretSpokenTaskUpdate` | transcript, today’s date, the allowed labels, and the current field values | the same patch | Runs only when a local language model is selected, or when connected field help is on. Extra keys are dropped by the schema |

Invariants: a listen is refused when speech is not ready. A second listen cancels the first. The speech adapter never calls `transcribe`. The interpreter never calls `chat.send` or the Grok webhook. `unmatched` must be empty before the sheet writes. The parser does not invent a field the person did not name.

`DictationResult` gains `source: "on_device" | "whisper_rpc"`. Callers that only read `text` keep working.

Connected field help, when built, is a proposed read-only Worker call. It takes the transcript and the allowed labels and returns `SpokenTaskPatch`. It does not write events. The contracts owner coordinates that addition. Until it exists, the settings row stays disabled.

## Risks

| Risk | Likelihood | Impact | Mitigation and task | Remaining concern |
| --- | --- | --- | --- | --- |
| The phone has speech and no language model, so loose sentences never become fields | Medium | Medium | T8’s parser accepts the labelled pattern without a model. T5 offers the model download and leaves Not applied visible | “Friday” and unmarked prose need the language model or a clearer phrase |
| The model writes a field the person did not mean | Medium | High | T9 validates the patch, blocks the save while anything is unmatched, and uses one undoable update | A plausible wrong value that still type-checks can save. The preview has to be readable before Update |
| Android speech or Gemini Nano uploads despite the on-device API | Medium | High | T1 watches the network during speech and during a field interpretation. T2 and T9 fail closed | One passing phone does not prove the fleet |
| A task narration is sent to Grok or into the conversation | Low | High | T9’s tests assert no `chat.send` and no webhook. The Discuss button stays a separate control | A later enrich feature could blur the two if it posts into the thread |
| Connected field help is turned on and a private task transcript leaves the device | Low | High | The row defaults off and says the transcript will be sent. T9 checks the flag | The copy has to sit on the control itself |
| iOS simulators keep failing speech, and a green simulator run is treated as acceptance | High | Medium | T7 and T10 require hardware. [expo-speech-recognition#145](https://github.com/jamsch/expo-speech-recognition/issues/145) shows this class of failure through iOS 27 | Hardware time stays on the critical path |
| Focus ambience takes the audio session and the listen ends | Medium | Medium | T3 holds `acquireRecording` for the listen. T7 speaks during focus | Android’s installed Expo Audio behaviour still needs the device run |

## Tasks

- [ ] **T1 · Prove the on-device models.** No prerequisites. On a physical iPhone, iPad, and Android phone, log speech availability and language-model availability for the rows in [Approach](#approach). Speak one short task sentence and record the text. Ask the language model, where it is ready, to return a patch for “Estimate, 15 minutes. Priority, high.” Repeat both calls in airplane mode with a network log open. Read the generated iOS deployment target and confirm the availability checks match it. Record the results in a ledger on this plan. Done when each device has a pass or a named blocker, and the log shows no upload from the local calls.

- [ ] **T2 · Add the local speech module.** After T1. Build the Expo module and `localSpeech.ts` to the speech half of the [interface](#interfaces), using the engine T1 found. Include the Apple asset download and the Android on-device recognizer. Add `NSSpeechRecognitionUsageDescription`. Done when the wrapper returns ready, needs-download, and unavailable without a React screen, and a focused test doubles the native module for those three statuses.

- [ ] **T3 · Prefer the selected speech model inside dictation.** After T2. Change [useDictation](../../apps/mobile/src/features/dictation/index.ts) so a listen uses the selected local speech row when it is ready, acquires `audioSession` for the listen, and emits partial text. Call `transcribeWithWhisperRpc` only when connected transcription is on and local speech is not ready. Interrupted audio and a backgrounded app cancel the listen and keep the previous draft. Done when tests show a ready local row issues no RPC, a disabled connected row issues no RPC when local speech is unavailable, and an enabled connected row still returns `{ text, source: "whisper_rpc" }`.

- [ ] **T4 · Make the microphone the primary composer control.** After T3. Update [Composer](../../apps/mobile/src/ui/Composer.tsx), [ThreadComposer](../../apps/mobile/src/features/chat/ThreadComposer.tsx), [ChatDetailScreen](../../apps/mobile/src/features/chat/ChatDetailScreen.tsx), [CaptureSheet](../../apps/mobile/src/features/capture/CaptureSheet.tsx), and the title fields on Tasks, Today, and a project. Show the microphone when local speech is ready or a listen is in progress, including signed out. Use the round-button rule in [Approach](#approach). Sending the resulting chat line still uses the existing conversation path. Point morning review at the same hook and remove the sentence that says recording uses connected transcription. Done when a scripted listen fills Conversation, capture, and one title field, the title field waits for Save, and a sent chat line still starts a conversation turn.

- [ ] **T5 · Present the model catalog.** After T1, and wired for speech in T4. Add a Local models setting that lists the free rows the probe can see, with ready, download, and unavailable. Put connected transcription and connected field help on their own rows, default off, each with a sentence that says what leaves the device. Connected field help stays disabled until its read-only call exists. Update the permission strings. A denial leaves typing usable. Done when a fresh settings read shows both connected rows off, and each local status has a visible sentence.

- [ ] **T6 · Cover dictation failures.** After T3 and T4. Test permission denial, empty final text, cancel during partial text, a second tap, backgrounding, a workspace switch mid-listen, and a late final event after unmount. Assert the draft is unchanged on cancel and that no task or chat command is written before Send or Save. Done when those cases pass under `pnpm --filter @yatma/mobile test` and `pnpm --filter @yatma/mobile typecheck`.

- [ ] **T7 · Accept transcription on hardware.** After T4, T5, and T6. On each physical device from T1, in airplane mode, dictate a chat line, edit one word, send, reload, and see the edited line. Dictate a task title, save, and find the task after relaunch. Deny the microphone and type the same title. Speak during focus. With connected transcription off, confirm the Worker receives no `transcribe` call. Write the ledger. A simulator transcript does not close this task.

- [ ] **T8 · Parse a labelled task update.** After T1. Add `parseSpokenTaskUpdate` in `@yatma/core` for the labels and phrases in [Approach](#approach). Given today’s date, “Task name, Call the printer. Estimate, an hour. Priority, high. Scheduled date, today. Status, in progress. Cover, the workshop photo.” returns the four mapped fields, leaves due date and description absent, and puts the cover phrase in `unmatched`. A weekday without a language model stays unmatched. Done when the core tests cover that utterance, a blank estimate, an estimate of 0, and a second answer for the same label. Run `pnpm --filter @yatma/core typecheck`.

- [ ] **T9 · Narrate the open task.** After T2, T5, and T8. Add the trailing microphone on [TaskSheet](../../apps/mobile/src/features/task/TaskSheet.tsx), to the right of Delete and before the sheet close control. Show the one-line pattern. On stop, run the parser, then the selected local language model only for phrases the parser left unmatched. Show the preview on the fields and list Not applied. Save on a spoken or tapped Update only when `unmatched` is empty, through one existing undoable task update. Cancel writes nothing. The control is hidden while local speech is unavailable and both interpreters are off. Done when the printer example saves five fields and no others, an unknown label blocks the save, and the test observes no `chat.send` and no Grok webhook.

- [ ] **T10 · Accept task narration on hardware.** After T7 and T9. On each device, airplane mode on, open a task and speak the printer example, then undo it. Speak an unknown label and confirm the task file is unchanged. Where T1 found a language model, speak “make the estimate fifteen minutes and the priority high” and confirm the preview before Update. Write the ledger row next to T1.

- [ ] **T11 · Enrich and review locally.** After T10. On the task sheet, offer one local suggestion from the installed language model: a tighter task name, a description drawn from the fields already shown, or a note when the estimate and the description disagree. Accept writes one undoable update. Discard writes nothing. The action is absent when no local language model is selected. It does not call Grok or `chat.send`. Done when one accepted suggestion survives reload and one discarded suggestion leaves the task byte-for-byte unchanged.

## Device ledger

Recorded 2026-12-19. This is compile and host evidence. It is not the airplane-mode script.

| Target | What ran | Result |
| --- | --- | --- |
| iOS deployment target | Expo prebuild | 17.0. SpeechAnalyzer and the Foundation Model are behind iOS 26 availability checks. |
| LocalSpeech iOS module | `xcodebuild` for the simulator SDK | Compiled. |
| LocalSpeech Android module | `:local-speech:compileDebugKotlin` | Compiled, including ML Kit `genai-prompt` 1.0.0. |
| Android app manifest | `:app:processDebugMainManifest` | Merged. The app minSdk stays 24. The module overrides the ML Kit minSdk of 26, and the language-model probe reports unavailable if that library cannot run. |
| Dans iPhone, iOS 27.2.1 | Device list | Offline. The airplane-mode script did not run. |
| iPad | Device list | No physical iPad attached. Simulators were not used as acceptance. |
| Android phone | `adb devices` | No device attached. The airplane-mode script did not run. |

Unit checks that did run: core parser tests, mobile tests (426), mobile typecheck, and package boundaries.

## Sources

Accessed 2026-12-19 unless noted.

- [SpeechAnalyzer](https://developer.apple.com/documentation/speech/speechanalyzer) and [SpeechTranscriber](https://developer.apple.com/documentation/speech/speechtranscriber). The iOS and iPadOS speech row.
- [WWDC25 session 277](https://developer.apple.com/videos/play/wwdc2025/277/). The speech model stays out of the app binary, and DictationTranscriber is the on-device speech fallback.
- [Foundation Models](https://developer.apple.com/documentation/foundationmodels). The free on-device language model used for the field patch and, later, enrich and review. Guided generation is what makes the patch a typed value.
- [SpeechRecognizer](https://developer.android.com/reference/android/speech/SpeechRecognizer) and [RecognizerIntent](https://developer.android.com/reference/android/speech/RecognizerIntent), updated 2026-12-17. The fail-closed Android speech check.
- [Gemini Nano](https://developer.android.com/ai/gemini-nano) and [ML Kit GenAI](https://developers.google.com/ml-kit/genai), updated 2026-12-14. The free Android language model, including on-device speech and structured prompting.
- [Expo SDK 58](https://expo.dev/changelog/sdk-58), 2026-10-15. The app’s iOS 27 SDK is new enough for SpeechAnalyzer and Foundation Models.
- [jamsch/expo-speech-recognition#169](https://github.com/jamsch/expo-speech-recognition/issues/169). The reason that package is not the speech engine while a required on-device listen can be satisfied by a network recognizer.
