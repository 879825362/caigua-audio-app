import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import {
  addUpdateDownloadListener,
  downloadAppUpdate,
  hasDownloadedAppUpdate,
  installDownloadedAppUpdate,
  type AppUpdateInfo,
} from '../services/appUpdate'
import type { UpdateDownloadEvent } from '../services/nativePlayer'

interface UpdatePromptProps {
  update: AppUpdateInfo
  onDismiss: () => void
  onDownloadedLater: () => void
}

export function UpdatePrompt({
  update,
  onDismiss,
  onDownloadedLater,
}: UpdatePromptProps) {
  const [phase, setPhase] = useState<
    'idle' | 'downloading' | 'downloaded' | 'permission' | 'installing' | 'error'
  >('idle')
  const [progress, setProgress] = useState(0)
  const [downloadedBytes, setDownloadedBytes] = useState(0)
  const [totalBytes, setTotalBytes] = useState(0)
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    let handle: Awaited<ReturnType<typeof addUpdateDownloadListener>> = null
    let removed = false
    const subscription = addUpdateDownloadListener((event: UpdateDownloadEvent) => {
      setProgress(event.progress)
      setDownloadedBytes(event.downloadedBytes)
      setTotalBytes(event.totalBytes)
      if (event.status === 'downloading') setPhase('downloading')
      if (event.status === 'downloaded') setPhase('downloaded')
      if (event.status === 'permission_required') setPhase('permission')
      if (event.status === 'installer_opened') setPhase('installing')
      if (event.status === 'error') {
        setPhase('error')
        setErrorMessage(event.message ?? '更新下载失败，请稍后重试。')
      }
    })
    if (subscription) {
      void subscription.then((listener) => {
        if (removed) void listener.remove()
        else handle = listener
      })
    }
    return () => {
      removed = true
      void handle?.remove()
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    void hasDownloadedAppUpdate(update.latestVersion)
      .then((available) => {
        if (!cancelled && available) {
          setProgress(100)
          setPhase('downloaded')
        }
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [update.latestVersion])

  const startDownload = async () => {
    setPhase('downloading')
    setProgress(0)
    setDownloadedBytes(0)
    setTotalBytes(0)

    if (!Capacitor.isNativePlatform()) {
      const simulatedTotal = 8.2 * 1024 * 1024
      for (let step = 1; step <= 20; step += 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 75))
        setProgress(step * 5)
        setTotalBytes(simulatedTotal)
        setDownloadedBytes(simulatedTotal * (step / 20))
      }
      setPhase('downloaded')
      return
    }

    try {
      await downloadAppUpdate(update)
    } catch (error) {
      setPhase('error')
      setErrorMessage(
        error instanceof Error ? error.message : '更新下载失败，请稍后重试。',
      )
    }
  }

  const byteLabel = (bytes: number) => {
    if (bytes <= 0) return '0 MB'
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  }

  return (
    <div className="update-backdrop" role="presentation">
      <section
        className="update-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="发现新版本"
      >
        <header>
          <span>APP UPDATE</span>
          <strong>发现新版本</strong>
        </header>

        {phase === 'idle' && (
          <>
            <p className="update-dialog__notes">{update.notes}</p>
            <small>下载完成后可在 App 内选择立即安装，本地播放记录不会丢失。</small>
            <div className="update-dialog__actions">
              <button onClick={onDismiss}>稍后再说</button>
              <button className="is-primary" onClick={() => void startDownload()}>
                立即更新
              </button>
            </div>
          </>
        )}

        {phase === 'downloading' && (
          <div className="update-download">
            <div className="update-download__head">
              <span>正在下载更新</span>
              <strong>{totalBytes > 0 ? `${progress}%` : byteLabel(downloadedBytes)}</strong>
            </div>
            <i className={totalBytes > 0 ? '' : 'is-indeterminate'}>
              <span style={{ width: totalBytes > 0 ? `${progress}%` : '38%' }} />
            </i>
            <small>
              {totalBytes > 0
                ? `${byteLabel(downloadedBytes)} / ${byteLabel(totalBytes)}`
                : '正在连接 GitHub Releases'}
            </small>
          </div>
        )}

        {phase === 'permission' && (
          <div className="update-download">
            <div className="update-download__head">
              <span>等待安装授权</span>
              <strong>100%</strong>
            </div>
            <p>
              请在系统设置中允许“菜瓜听书”安装应用，返回后点击继续安装。
            </p>
            <div className="update-dialog__actions">
              <button onClick={onDismiss}>稍后再装</button>
              <button
                className="is-primary"
                onClick={() => {
                  if (!Capacitor.isNativePlatform()) {
                    setPhase('installing')
                    return
                  }
                  void installDownloadedAppUpdate()
                }}
              >
                继续安装
              </button>
            </div>
          </div>
        )}

        {phase === 'downloaded' && (
          <div className="update-download update-download--complete">
            <strong>下载完成</strong>
            <p>安装包已保存在 App 内，可以选择现在安装或稍后处理。</p>
            <small>稍后再装也可以在下次打开 App 时继续安装，不需要重新下载。</small>
            <div className="update-dialog__actions">
              <button onClick={onDownloadedLater}>稍后再装</button>
              <button
                className="is-primary"
                onClick={() => void installDownloadedAppUpdate()}
              >
                立即安装
              </button>
            </div>
          </div>
        )}

        {phase === 'installing' && (
          <div className="update-download update-download--complete">
            <strong>下载完成</strong>
            <p>系统安装器已经打开，请按提示完成覆盖安装。</p>
            <button onClick={onDismiss}>完成</button>
          </div>
        )}

        {phase === 'error' && (
          <div className="update-download update-download--error">
            <strong>更新下载失败</strong>
            <p>{errorMessage}</p>
            <div className="update-dialog__actions">
              <button onClick={onDismiss}>关闭</button>
              <button className="is-primary" onClick={() => void startDownload()}>
                重试
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
