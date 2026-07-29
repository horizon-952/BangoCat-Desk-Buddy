export interface CacheCategory {
  id: string
  paths: string[]
  bytes: number
  files: number
  failedItems: number
  selectedByDefault: boolean
}

export interface CacheScanResult {
  categories: CacheCategory[]
  totalBytes: number
}

export interface CacheCleanResult {
  removedBytes: number
  removedFiles: number
  failedItems: number
}

export interface RunningSoftware {
  id: string
  name: string
  executablePath: string
  processCount: number
  memoryBytes: number
  hasVisibleWindow: boolean
  recommended: boolean
}

export interface ProcessCloseResult {
  closedSoftware: number
  closedProcesses: number
  releasedMemoryBytes: number
  failedProcesses: number
}

export type MaintenanceOperation = 'cache' | 'accelerate' | 'close'

export interface MaintenanceActivePayload {
  active: boolean
  operation: MaintenanceOperation
}

export function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'

  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const value = bytes / 1024 ** index

  return `${value.toFixed(index === 0 || value >= 100 ? 0 : 1)} ${units[index]}`
}
