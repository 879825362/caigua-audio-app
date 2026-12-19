import { Capacitor } from '@capacitor/core'
import type { PluginListenerHandle } from '@capacitor/core'
import {
  NativePlayer,
  type UpdateDownloadEvent,
} from './nativePlayer'

const APP_REPOSITORY = '879825362/caigua-audio-app'
const LATEST_RELEASE_ENDPOINT = `https://api.github.com/repos/${APP_REPOSITORY}/releases/latest`

interface GitHubReleaseAsset {
  name: string
  browser_download_url: string
}

interface GitHubRelease {
  tag_name: string
  name: string | null
  body: string | null
  html_url: string
  draft: boolean
  prerelease: boolean
  assets: GitHubReleaseAsset[]
}

export interface AppUpdateInfo {
  currentVersion: string
  latestVersion: string
  notes: string
  releaseUrl: string
  downloadUrl: string
}

function versionParts(value: string) {
  const match = value.trim().match(/^v?(\d+)\.(\d+)(?:\.(\d+))?/i)
  if (!match) return null
  return {
    normalized: `${match[1]}.${match[2]}.${match[3] ?? '0'}`,
    parts: [Number(match[1]), Number(match[2]), Number(match[3] ?? 0)],
  }
}

function compareVersions(left: string, right: string) {
  const leftVersion = versionParts(left)
  const rightVersion = versionParts(right)
  if (!leftVersion || !rightVersion) return 0

  for (let index = 0; index < 3; index += 1) {
    const difference = leftVersion.parts[index] - rightVersion.parts[index]
    if (difference !== 0) return difference
  }
  return 0
}

function releaseVersion(release: GitHubRelease) {
  const tag = release.tag_name.replace(/^app-/i, '').replace(/^v/i, '')
  return versionParts(tag) ?? versionParts(release.name ?? '')
}

export async function checkForAppUpdate(): Promise<AppUpdateInfo | null> {
  if (!Capacitor.isNativePlatform()) return null

  const appInfo = await NativePlayer.getAppInfo()
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 25_000)

  try {
    const response = await fetch(LATEST_RELEASE_ENDPOINT, {
      cache: 'no-store',
      signal: controller.signal,
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
    })
    if (!response.ok) return null

    const release = (await response.json()) as GitHubRelease
    if (release.draft || release.prerelease) return null
    const latest = releaseVersion(release)
    if (!latest || compareVersions(latest.normalized, appInfo.versionName) <= 0) {
      return null
    }

    const apkAsset = release.assets.find((asset) =>
      asset.name.toLowerCase().endsWith('.apk'),
    )
    return {
      currentVersion: appInfo.versionName,
      latestVersion: latest.normalized.replace(/\.0$/, ''),
      notes: release.body?.trim() || '包含稳定性与体验优化。',
      releaseUrl: release.html_url,
      downloadUrl: apkAsset?.browser_download_url ?? release.html_url,
    }
  } catch {
    return null
  } finally {
    window.clearTimeout(timeout)
  }
}

export function addUpdateDownloadListener(
  listener: (event: UpdateDownloadEvent) => void,
): Promise<PluginListenerHandle> | null {
  if (!Capacitor.isNativePlatform()) return null
  return NativePlayer.addListener('updateDownloadProgress', listener)
}

export async function downloadAppUpdate(info: AppUpdateInfo) {
  if (Capacitor.isNativePlatform()) {
    await NativePlayer.downloadUpdate({
      url: info.downloadUrl,
      version: info.latestVersion,
    })
  }
}

export async function installDownloadedAppUpdate() {
  if (!Capacitor.isNativePlatform()) return
  await NativePlayer.installDownloadedUpdate()
}

export async function hasDownloadedAppUpdate(version: string) {
  if (!Capacitor.isNativePlatform()) return false
  const downloaded = await NativePlayer.getDownloadedUpdate()
  return downloaded.available && downloaded.version === version
}
