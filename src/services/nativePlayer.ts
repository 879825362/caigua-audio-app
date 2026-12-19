import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import type { NativePlaybackEvent } from '../types'

export interface NativeLoadOptions {
  id: string
  title: string
  artist: string
  audioUrl: string
  artworkUrl?: string
  duration: number
  position: number
}

export interface NativeSleepTimerState {
  remainingMs: number
  durationMs: number
}

export interface NativeAppInfo {
  versionName: string
  versionCode: number
}

export interface NativeDownloadedUpdate {
  available: boolean
  version: string
  size: number
}

export type UpdateDownloadStatus =
  | 'downloading'
  | 'downloaded'
  | 'permission_required'
  | 'installer_opened'
  | 'error'

export interface UpdateDownloadEvent {
  status: UpdateDownloadStatus
  progress: number
  downloadedBytes: number
  totalBytes: number
  message?: string
}

interface CaiguaPlayerPlugin {
  loadItem(options: NativeLoadOptions): Promise<void>
  play(): Promise<void>
  pause(): Promise<void>
  seek(options: { position: number }): Promise<void>
  setSpeed(options: { speed: number }): Promise<void>
  setSleepTimer(options: { minutes: number }): Promise<NativeSleepTimerState>
  cancelSleepTimer(): Promise<void>
  getSleepTimer(): Promise<NativeSleepTimerState>
  hapticTick(): Promise<void>
  setKeepScreenOn(options: { enabled: boolean }): Promise<void>
  getAppInfo(): Promise<NativeAppInfo>
  downloadUpdate(options: { url: string; version: string }): Promise<void>
  installDownloadedUpdate(): Promise<void>
  getDownloadedUpdate(): Promise<NativeDownloadedUpdate>
  getState(): Promise<NativePlaybackEvent>
  getLevels(): Promise<{ levels: number[] }>
  addListener(
    eventName: 'stateChange',
    listener: (event: NativePlaybackEvent) => void,
  ): Promise<PluginListenerHandle>
  addListener(
    eventName: 'updateDownloadProgress',
    listener: (event: UpdateDownloadEvent) => void,
  ): Promise<PluginListenerHandle>
}

export const NativePlayer = registerPlugin<CaiguaPlayerPlugin>('CaiguaPlayer')
