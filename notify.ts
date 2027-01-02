import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'
import type { Notice } from './notices.ts'

// Schedules Yatma's reminders on the phone. A browser can't hold one for later, so there it does
// nothing, and Settings says so.

export const canNotify = Platform.OS !== 'web'
const CHANNEL = 'reminders'

// Show them while Yatma is open, too.
if (canNotify) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  })
}

// Asks the phone, if it hasn't been asked. Returns whether Yatma may notify.
export async function askToNotify() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Reminders', importance: Notifications.AndroidImportance.DEFAULT })
  }
  const known = await Notifications.getPermissionsAsync()
  if (known.granted) return true
  const asked = await Notifications.requestPermissionsAsync()
  return asked.granted
}

// Replaces whatever is waiting with these.
export async function scheduleNotices(notices: Notice[]) {
  if (!canNotify) return
  await Notifications.cancelAllScheduledNotificationsAsync()
  if (notices.length === 0 || !(await Notifications.getPermissionsAsync()).granted) return
  for (const notice of notices) {
    const content = { title: notice.title, body: notice.body, sound: true }
    if ('daily' in notice) {
      const time = { hour: Math.floor(notice.daily / 60), minute: notice.daily % 60 }
      const trigger = { type: Notifications.SchedulableTriggerInputTypes.DAILY, channelId: CHANNEL, ...time }
      await Notifications.scheduleNotificationAsync({ identifier: notice.id, content, trigger })
    } else if (notice.at > Date.now() + 1000) {
      const trigger = { type: Notifications.SchedulableTriggerInputTypes.DATE, channelId: CHANNEL, date: new Date(notice.at) }
      await Notifications.scheduleNotificationAsync({ identifier: notice.id, content, trigger })
    }
  }
}
