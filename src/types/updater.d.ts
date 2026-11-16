interface UpdaterStatus {
  state: 'idle' | 'checking' | 'none' | 'available' | 'downloading' | 'downloaded' | 'error'
  version?: string
  percent?: number
  message?: string
  current?: string
}

interface Window {
  updater?: {
    get(): Promise<UpdaterStatus | null>
    check(): Promise<void>
    download(): Promise<void>
    install(): Promise<void>
    onStatus(cb: (s: UpdaterStatus) => void): () => void
  }
}