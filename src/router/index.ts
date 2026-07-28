import type { RouteRecordRaw } from 'vue-router'

import { createRouter, createWebHashHistory } from 'vue-router'

import Main from '../pages/main/index.vue'
import Preference from '../pages/preference/index.vue'
import QuickNote from '../pages/quick-note/index.vue'
import ReminderPopup from '../pages/reminder-popup/index.vue'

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
]

const router = createRouter({
  history: createWebHashHistory(),
  routes,
})

export default router
