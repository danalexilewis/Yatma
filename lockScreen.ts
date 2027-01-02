import { requireOptionalNativeModule } from 'expo'
import { watchRunning } from './client.ts'

// Keeps the item under way on the Lock Screen and in the Dynamic Island. This needs Yatma's own
// iPhone build: Expo Go and a browser don't hold the part that draws it, and there it does nothing.
if (requireOptionalNativeModule('ExpoWidgets')) {
  // Loaded only now, because loading it without the native part fails.
  const { showActivity }: typeof import('./liveActivityView.tsx') = require('./liveActivityView.tsx')
  watchRunning(showActivity)
}
