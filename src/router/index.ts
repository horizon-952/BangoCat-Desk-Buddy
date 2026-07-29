import type { RouteRecordRaw } from 'vue-router'

import { createRouter, createWebHashHistory } from 'vue-router'

import ImagePin from '../pages/image-pin/index.vue'
import Main from '../pages/main/index.vue'
import Preference from '../pages/preference/index.vue'
import QuickNote from '../pages/quick-note/index.vue'
import ReminderPopup from '../pages/reminder-popup/index.vue'
import ScreenshotCapture from '../pages/screenshot-capture/index.vue'

const routes: Readonly<RouteRecordRaw[]> = [
  {
    path: '/',
    component: Main,
  },
  {
    path: '/preference',
    component: Preference,
  },
  {
    path: '/reminder-popup',
    component: ReminderPopup,
  },
  {
    path: '/quick-note',
    component: QuickNote,
  },
  {
    path: '/screenshot-capture',
    component: ScreenshotCapture,
  },
  {
    path: '/image-pin',
    component: ImagePin,
  },
]

const router = createRouter({
  history: createWebHashHistory(),
  routes,
})

export default router
