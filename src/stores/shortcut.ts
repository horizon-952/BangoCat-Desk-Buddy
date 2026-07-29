import { defineStore } from 'pinia'
import { ref } from 'vue'

export type HotKey = 'visibleCat' | 'visiblePreference' | 'quickReminder' | 'screenshot' | 'pasteImage' | 'mirrorMode' | 'penetrable' | 'alwaysOnTop'

export const useShortcutStore = defineStore('shortcut', () => {
  const screenshotShortcutMigrated = ref(false)
  const visibleCat = ref('')
  const visiblePreference = ref('')
  const quickReminder = ref('Control+Alt+R')
  const screenshot = ref('')
  const pasteImage = ref('')
  const mirrorMode = ref('')
  const penetrable = ref('')
  const alwaysOnTop = ref('')

  const init = () => {
    if (screenshotShortcutMigrated.value) return

    if (screenshot.value === 'Control+Alt+S') screenshot.value = ''
    if (pasteImage.value === 'Control+Alt+V') pasteImage.value = ''
    screenshotShortcutMigrated.value = true
  }

  return {
    screenshotShortcutMigrated,
    visibleCat,
    visiblePreference,
    quickReminder,
    screenshot,
    pasteImage,
    mirrorMode,
    penetrable,
    alwaysOnTop,
    init,
  }
})
