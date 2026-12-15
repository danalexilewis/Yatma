# Native acceptance checks

These Maestro journeys require a disposable development build of Yatma. The
app IDs are `com.yatma.app` on both platforms. They create a uniquely named
task in the signed-in account; use a test account and remove the task afterward.

## Run

Install Maestro using its official installer, start an iOS simulator or Android
emulator, install the development build, and launch the app once. From the repo
root run:

```sh
maestro test e2e/native/task-journey.yaml
```

Run once on iOS and once on Android. Record revision, OS, simulator/device,
build identifier, each step result, and any manual OS steps in the release
evidence. The flow checks a task write across app process restart and dismissal
of the task sheet. Maestro cannot establish physical hardware behavior; check
audio interruption, notification permission, sharing destinations, and reduced
motion on physical devices when those features are in the candidate build.


The [build profiles](../../apps/mobile/eas.json) specify internal development and preview
distribution. Neither explicitly selects an iOS simulator. Use a compatible
installed candidate, with the development client already connected to its
bundle if applicable. Start in the narrow tab layout, outside any dialog.
A physical device build cannot be assumed to install on a simulator. The flow
does not clear existing state. Record selector or build failures separately
and follow the [physical checks](../../docs/development/feature-verification.md#device-checks).
