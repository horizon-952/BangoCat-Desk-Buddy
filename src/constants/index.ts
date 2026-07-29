export const GITHUB_LINK = 'https://github.com/ayangweb/BongoCat'

export const UPGRADE_LINK_ACCESS_KEY = 'xDbrq2rOoRThDqKOHL2ZRA'

export const LISTEN_KEY = {
  SHOW_WINDOW: 'show-window',
  HIDE_WINDOW: 'hide-window',
  DEVICE_CHANGED: 'device-changed',
  UPDATE_APP: 'update-app',
  GAMEPAD_CHANGED: 'gamepad-changed',
  START_MOTION: 'start-motion',
  SET_EXPRESSION: 'set-expression',
  OPEN_REMINDERS: 'open-reminders',
  OPEN_CAT_SETTINGS: 'open-cat-settings',
  OPEN_FOCUS: 'open-focus',
  OPEN_MAINTENANCE: 'open-maintenance',
  REMINDERS_CHANGED: 'reminders-changed',
  REMINDER_DUE: 'reminder-due',
  REMINDER_ACTION: 'reminder-action',
  CREATE_REMINDER: 'create-reminder',
  FOCUS_COMMAND: 'focus-command',
  FOCUS_CHANGED: 'focus-changed',
  FOCUS_REQUEST_STATE: 'focus-request-state',
  DOCK_MAIN_WINDOW: 'dock-main-window',
  MAINTENANCE_ACTIVE: 'maintenance-active',
  SCREENSHOT_CAPTURE_LOAD: 'screenshot-capture-load',
  SCREENSHOT_CAPTURE_RESET: 'screenshot-capture-reset',
}

export const INVOKE_KEY = {
  COPY_DIR: 'copy_dir',
  START_DEVICE_LISTENING: 'start_device_listening',
  START_GAMEPAD_LISTING: 'start_gamepad_listing',
  STOP_GAMEPAD_LISTING: 'stop_gamepad_listing',
  SCAN_CACHE_CATEGORIES: 'scan_cache_categories',
  CLEAN_CACHE_CATEGORIES: 'clean_cache_categories',
  LIST_USER_PROCESSES: 'list_user_processes',
  CLOSE_USER_PROCESSES: 'close_user_processes',
  ACCELERATE_USER_PROCESSES: 'accelerate_user_processes',
  CAPTURE_SCREENS: 'capture_screens',
  GET_SCREEN_CAPTURE: 'get_screen_capture',
  RELEASE_SCREEN_CAPTURES: 'release_screen_captures',
}

export const LANGUAGE = {
  ZH_CN: 'zh-CN',
  ZH_TW: 'zh-TW',
  EN_US: 'en-US',
  VI_VN: 'vi-VN',
  PT_BR: 'pt-BR',
} as const

export const WINDOW_LABEL = {
  MAIN: 'main',
  PREFERENCE: 'preference',
  REMINDER: 'reminder',
  QUICK_NOTE: 'quick-note',
} as const

export const DYNAMIC_WINDOW_PREFIX = {
  SCREENSHOT_CAPTURE: 'screenshot-capture-',
  IMAGE_PIN: 'image-pin-',
} as const
