package cn.caigua.radio;

import android.animation.ValueAnimator;
import android.content.ClipData;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.provider.Settings;
import android.view.WindowManager;
import android.view.animation.DecelerateInterpolator;
import androidx.core.content.FileProvider;
import androidx.core.content.ContextCompat;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.session.MediaController;
import androidx.media3.session.SessionToken;
import com.getcapacitor.JSObject;
import com.getcapacitor.JSArray;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.common.util.concurrent.ListenableFuture;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(name = "CaiguaPlayer")
public class CaiguaPlayerPlugin extends Plugin {
    private static final String UPDATE_APK_NAME = "caigua-listening-update.apk";
    private static final String UPDATE_PREFERENCES = "caigua_app_update";
    private static final String DOWNLOADED_VERSION_KEY = "downloaded_version";
    private static final Pattern GITHUB_RELEASE_AUDIO_URL = Pattern.compile(
        "^https://github\\.com/([^/]+/[^/]+)/releases/download/([^/]+)/([^?#]+)"
    );
    private MediaController controller;
    private ListenableFuture<MediaController> controllerFuture;
    private boolean playerListenerAttached;
    private long loadGeneration;
    private String originalAudioUrl = "";
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private ValueAnimator volumeAnimator;
    private Runnable volumeCancelAction;
    private final ExecutorService updateDownloadExecutor = Executors.newSingleThreadExecutor();
    private final ExecutorService audioResolveExecutor = Executors.newSingleThreadExecutor();
    private volatile boolean updateDownloading;
    private final Player.Listener playerListener = new Player.Listener() {
        @Override
        public void onIsPlayingChanged(boolean isPlaying) {
            publishState();
        }

        @Override
        public void onPlaybackStateChanged(int playbackState) {
            publishState();
        }

        @Override
        public void onMediaMetadataChanged(MediaMetadata mediaMetadata) {
            publishState();
        }

        @Override
        public void onPlayerError(PlaybackException error) {
            publishState();
        }
    };

    @Override
    public void load() {
        ListenableFuture<MediaController> initialFuture = buildControllerFuture();
        controllerFuture = initialFuture;
        initialFuture.addListener(
            () -> {
                try {
                    controller = initialFuture.get();
                    attachPlayerListener();
                    publishState();
                } catch (ExecutionException | InterruptedException ignored) {
                    controller = null;
                }
            },
            ContextCompat.getMainExecutor(getContext())
        );
    }

    private ListenableFuture<MediaController> buildControllerFuture() {
        SessionToken token = new SessionToken(
            getContext(),
            new ComponentName(getContext(), PlaybackService.class)
        );
        return new MediaController.Builder(getContext(), token).buildAsync();
    }

    @PluginMethod
    public void loadItem(PluginCall call) {
        long generation = ++loadGeneration;
        String id = call.getString("id", "");
        String title = call.getString("title", "");
        String artist = call.getString("artist", "");
        String audioUrl = call.getString("audioUrl", "");
        String artworkUrl = call.getString("artworkUrl", "");
        double duration = call.getDouble("duration", 0.0);
        double position = call.getDouble("position", 0.0);

        withController(call, () -> {
            if (generation != loadGeneration) {
                call.resolve();
                return;
            }
            audioResolveExecutor.execute(() -> {
                String resolvedAudioUrl = resolveGitHubReleaseAudioUrl(audioUrl);
                mainHandler.post(() -> {
                    if (generation != loadGeneration) {
                        call.resolve();
                        return;
                    }
                    if (controller == null || !controller.isConnected()) {
                        call.reject("Audio service disconnected");
                        return;
                    }

                    MediaMetadata.Builder metadata = new MediaMetadata.Builder()
                        .setTitle(title)
                        .setArtist(artist)
                        .setDurationMs(Math.round(duration * 1000));
                    byte[] notificationArtwork = loadNotificationArtwork();
                    if (notificationArtwork != null) {
                        metadata.setArtworkData(
                            notificationArtwork,
                            MediaMetadata.PICTURE_TYPE_FRONT_COVER
                        );
                    } else if (!artworkUrl.isEmpty()) {
                        metadata.setArtworkUri(Uri.parse(artworkUrl));
                    }

                    MediaItem item = buildAudioItem(
                        id,
                        resolvedAudioUrl,
                        metadata.build(),
                        audioUrl
                    );

                    originalAudioUrl = audioUrl;
                    controller.setPlayWhenReady(false);
                    controller.pause();
                    cancelVolumeAnimation();
                    controller.setVolume(1f);
                    controller.setMediaItem(
                        item,
                        Math.max(0, Math.round(position * 1000))
                    );
                    controller.setPlayWhenReady(false);
                    controller.prepare();
                    call.resolve();
                });
            });
        });
    }

    @PluginMethod
    public void play(PluginCall call) {
        withController(call, () -> {
            if (controller == null || !controller.isConnected()) {
                call.reject("Audio service disconnected");
                return;
            }
            if (controller.getPlayerError() != null) {
                reloadCurrentSourceAndPlay(call);
                return;
            }
            if (controller.getPlaybackState() == Player.STATE_ENDED) {
                controller.seekTo(0);
            } else if (controller.getPlaybackState() == Player.STATE_IDLE) {
                controller.prepare();
            }
            cancelVolumeAnimation();
            controller.setVolume(0f);
            controller.play();
            animateVolumeTo(1f, null, null);
            call.resolve();
        });
    }

    private void reloadCurrentSourceAndPlay(PluginCall call) {
        if (controller == null || originalAudioUrl.isEmpty()) {
            call.reject("No audio source to retry");
            return;
        }
        MediaItem currentItem = controller.getCurrentMediaItem();
        long position = Math.max(0, controller.getCurrentPosition());
        audioResolveExecutor.execute(() -> {
            String resolvedAudioUrl = resolveGitHubReleaseAudioUrl(originalAudioUrl);
            mainHandler.post(() -> {
                if (controller == null || !controller.isConnected()) {
                    call.reject("Audio service disconnected");
                    return;
                }
                MediaItem item = buildAudioItem(
                    currentItem != null ? currentItem.mediaId : "",
                    resolvedAudioUrl,
                    currentItem != null ? currentItem.mediaMetadata : null,
                    originalAudioUrl
                );

                controller.setPlayWhenReady(false);
                controller.setMediaItem(item, position);
                controller.setVolume(0f);
                controller.prepare();
                controller.play();
                animateVolumeTo(1f, null, null);
                call.resolve();
            });
        });
    }

    @PluginMethod
    public void pause(PluginCall call) {
        withController(call, () -> {
            if (!controller.isPlaying()) {
                cancelVolumeAnimation();
                controller.setVolume(1f);
                call.resolve();
                return;
            }
            animateVolumeTo(
                0f,
                () -> {
                    controller.pause();
                    controller.setVolume(1f);
                    call.resolve();
                },
                call::resolve
            );
        });
    }

    @PluginMethod
    public void seek(PluginCall call) {
        double position = call.getDouble("position", 0.0);
        withController(call, () -> {
            controller.seekTo(Math.max(0, Math.round(position * 1000)));
            call.resolve();
        });
    }

    @PluginMethod
    public void setSpeed(PluginCall call) {
        double requestedSpeed = call.getDouble("speed", 1.0);
        float speed = (float) Math.max(0.5, Math.min(3.0, requestedSpeed));
        withController(call, () -> {
            controller.setPlaybackSpeed(speed);
            call.resolve();
        });
    }

    @PluginMethod
    public void setSleepTimer(PluginCall call) {
        double minutes = call.getDouble("minutes", 0.0);
        long durationMs = Math.max(0, Math.round(minutes * 60_000));
        withController(call, () -> {
            PlaybackService.scheduleSleepTimer(durationMs);
            call.resolve(sleepTimerObject());
        });
    }

    @PluginMethod
    public void cancelSleepTimer(PluginCall call) {
        PlaybackService.cancelSleepTimer();
        call.resolve();
    }

    @PluginMethod
    public void getSleepTimer(PluginCall call) {
        call.resolve(sleepTimerObject());
    }

    @PluginMethod
    public void hapticTick(PluginCall call) {
        Vibrator vibrator;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            VibratorManager manager = getContext().getSystemService(VibratorManager.class);
            vibrator = manager == null ? null : manager.getDefaultVibrator();
        } else {
            vibrator = getContext().getSystemService(Vibrator.class);
        }
        if (vibrator != null && vibrator.hasVibrator()) {
            vibrator.vibrate(VibrationEffect.createOneShot(7, 70));
        }
        call.resolve();
    }

    @PluginMethod
    public void setKeepScreenOn(PluginCall call) {
        boolean enabled = call.getBoolean("enabled", false);
        getActivity().runOnUiThread(() -> {
            if (enabled) {
                getActivity().getWindow().addFlags(
                    WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                );
            } else {
                getActivity().getWindow().clearFlags(
                    WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                );
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void getAppInfo(PluginCall call) {
        try {
            PackageInfo info = getContext()
                .getPackageManager()
                .getPackageInfo(getContext().getPackageName(), 0);
            JSObject result = new JSObject();
            result.put("versionName", info.versionName);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                result.put("versionCode", info.getLongVersionCode());
            } else {
                result.put("versionCode", info.versionCode);
            }
            call.resolve(result);
        } catch (PackageManager.NameNotFoundException error) {
            call.reject("Unable to read app version");
        }
    }

    @PluginMethod
    public void downloadUpdate(PluginCall call) {
        String url = call.getString("url", "");
        String version = call.getString("version", "");
        if (url.isEmpty()) {
            call.reject("Missing update URL");
            return;
        }
        if (updateDownloading) {
            call.reject("Update download already in progress");
            return;
        }

        updateDownloading = true;
        updateDownloadExecutor.execute(() -> {
            File temporary = new File(getContext().getCacheDir(), UPDATE_APK_NAME + ".part");
            File destination = updateApkFile();
            HttpURLConnection connection = null;

            try {
                temporary.delete();
                destination.delete();
                publishUpdateStatus("downloading", 0, 0, -1, null);

                String resolvedUrl = resolveGitHubReleaseAudioUrl(url);
                connection = (HttpURLConnection) new URL(resolvedUrl).openConnection();
                connection.setInstanceFollowRedirects(true);
                connection.setConnectTimeout(30_000);
                connection.setReadTimeout(60_000);
                connection.setRequestProperty("Accept", "application/octet-stream");
                connection.setRequestProperty("Range", "bytes=0-");
                connection.setRequestProperty("User-Agent", "CaiguaAudio-Android");

                int responseCode = connection.getResponseCode();
                if (responseCode < 200 || responseCode >= 300) {
                    throw new IllegalStateException("Download failed: " + responseCode);
                }

                long totalBytes = connection.getContentLengthLong();
                long downloadedBytes = 0;
                long lastPublishedAt = 0;
                publishUpdateStatus(
                    "downloading",
                    0,
                    0,
                    totalBytes,
                    null
                );

                try (
                    InputStream input = connection.getInputStream();
                    FileOutputStream output = new FileOutputStream(temporary)
                ) {
                    byte[] buffer = new byte[32 * 1024];
                    int read;
                    while ((read = input.read(buffer)) != -1) {
                        output.write(buffer, 0, read);
                        downloadedBytes += read;
                        long now = System.currentTimeMillis();
                        if (now - lastPublishedAt >= 180) {
                            int progress = totalBytes > 0
                                ? (int) Math.min(100, downloadedBytes * 100 / totalBytes)
                                : 0;
                            publishUpdateStatus(
                                "downloading",
                                progress,
                                downloadedBytes,
                                totalBytes,
                                null
                            );
                            lastPublishedAt = now;
                        }
                    }
                }

                if (!temporary.renameTo(destination)) {
                    throw new IllegalStateException("Unable to save downloaded update");
                }
                updatePreferences()
                    .edit()
                    .putString(DOWNLOADED_VERSION_KEY, version)
                    .apply();
                publishUpdateStatus(
                    "downloaded",
                    100,
                    downloadedBytes,
                    totalBytes,
                    null
                );
            } catch (Exception error) {
                temporary.delete();
                publishUpdateStatus(
                    "error",
                    0,
                    0,
                    -1,
                    error.getMessage() == null ? "更新下载失败" : error.getMessage()
                );
            } finally {
                updateDownloading = false;
                if (connection != null) connection.disconnect();
            }
        });
        call.resolve();
    }

    @PluginMethod
    public void installDownloadedUpdate(PluginCall call) {
        if (!updateApkFile().isFile()) {
            call.reject("Downloaded update is missing");
            return;
        }
        installDownloadedUpdateInternal();
        call.resolve();
    }

    @PluginMethod
    public void getDownloadedUpdate(PluginCall call) {
        File apk = updateApkFile();
        String version = updatePreferences().getString(DOWNLOADED_VERSION_KEY, "");
        JSObject result = new JSObject();
        result.put("available", apk.isFile() && apk.length() > 0 && !version.isEmpty());
        result.put("version", version);
        result.put("size", apk.isFile() ? apk.length() : 0);
        call.resolve(result);
    }

    @PluginMethod
    public void getState(PluginCall call) {
        mainHandler.post(() -> call.resolve(stateObject()));
    }

    @PluginMethod
    public void getLevels(PluginCall call) {
        JSObject result = new JSObject();
        JSArray levels = new JSArray();
        try {
            for (float level : PlaybackLevels.get()) {
                levels.put(level);
            }
        } catch (org.json.JSONException error) {
            call.reject("Unable to read playback levels");
            return;
        }
        result.put("levels", levels);
        call.resolve(result);
    }

    private void withController(PluginCall call, Runnable action) {
        if (controller != null && controller.isConnected()) {
            mainHandler.post(() -> {
                attachPlayerListener();
                action.run();
            });
            return;
        }

        if (controller != null) {
            try {
                controller.release();
            } catch (RuntimeException ignored) {
                // The old controller is already unusable.
            }
            controller = null;
            playerListenerAttached = false;
        }
        if (controllerFuture == null || controllerFuture.isDone()) {
            controllerFuture = buildControllerFuture();
        }

        ListenableFuture<MediaController> future = controllerFuture;
        future.addListener(
            () -> {
                try {
                    MediaController connectedController = future.get();
                    if (controller != connectedController) {
                        controller = connectedController;
                        playerListenerAttached = false;
                    }
                    attachPlayerListener();
                    action.run();
                } catch (ExecutionException | InterruptedException ignored) {
                    controller = null;
                    playerListenerAttached = false;
                    controllerFuture = null;
                    call.reject("Unable to connect to audio service");
                }
            },
            ContextCompat.getMainExecutor(getContext())
        );
    }

    private void attachPlayerListener() {
        if (controller == null || playerListenerAttached) return;
        controller.addListener(playerListener);
        playerListenerAttached = true;
    }

    private void animateVolumeTo(float target, Runnable onEnd, Runnable onCancel) {
        if (controller == null) return;
        cancelVolumeAnimation();
        volumeCancelAction = onCancel;
        float start = controller.getVolume();
        volumeAnimator = ValueAnimator.ofFloat(start, target);
        volumeAnimator.setDuration(350);
        volumeAnimator.setInterpolator(new DecelerateInterpolator());
        volumeAnimator.addUpdateListener(animation -> {
            if (controller != null) {
                controller.setVolume((float) animation.getAnimatedValue());
            }
        });
        volumeAnimator.addListener(new android.animation.AnimatorListenerAdapter() {
            private boolean cancelled;

            @Override
            public void onAnimationCancel(android.animation.Animator animation) {
                cancelled = true;
            }

            @Override
            public void onAnimationEnd(android.animation.Animator animation) {
                if (cancelled) return;
                if (controller != null) controller.setVolume(target);
                volumeAnimator = null;
                volumeCancelAction = null;
                if (onEnd != null) onEnd.run();
            }
        });
        volumeAnimator.start();
    }

    private void cancelVolumeAnimation() {
        if (volumeAnimator == null) return;
        ValueAnimator animator = volumeAnimator;
        Runnable cancelAction = volumeCancelAction;
        volumeAnimator = null;
        volumeCancelAction = null;
        animator.cancel();
        if (cancelAction != null) cancelAction.run();
    }

    private void publishState() {
        notifyListeners("stateChange", stateObject());
    }

    private byte[] loadNotificationArtwork() {
        Bitmap bitmap = BitmapFactory.decodeResource(
            getContext().getResources(),
            R.drawable.app_logo_notification
        );
        if (bitmap == null) return null;

        ByteArrayOutputStream output = new ByteArrayOutputStream();
        bitmap.compress(Bitmap.CompressFormat.PNG, 100, output);
        bitmap.recycle();
        return output.toByteArray();
    }

    private String resolveGitHubReleaseAudioUrl(String sourceUrl) {
        Matcher matcher = GITHUB_RELEASE_AUDIO_URL.matcher(sourceUrl);
        if (!matcher.find()) return sourceUrl;

        HttpURLConnection metadataConnection = null;
        HttpURLConnection assetConnection = null;
        try {
            String repository = matcher.group(1);
            String tag = matcher.group(2);
            String assetName = Uri.decode(matcher.group(3));
            String metadataUrl =
                "https://api.github.com/repos/" +
                repository +
                "/releases/tags/" +
                Uri.encode(tag);

            metadataConnection = (HttpURLConnection) new URL(metadataUrl).openConnection();
            metadataConnection.setConnectTimeout(30_000);
            metadataConnection.setReadTimeout(30_000);
            metadataConnection.setRequestProperty("Accept", "application/vnd.github+json");
            metadataConnection.setRequestProperty("User-Agent", "CaiguaListen-Android");
            int metadataResponseCode = metadataConnection.getResponseCode();
            if (metadataResponseCode < 200 || metadataResponseCode >= 300) {
                return sourceUrl;
            }

            byte[] bodyBytes;
            try (
                InputStream input = metadataConnection.getInputStream();
                ByteArrayOutputStream output = new ByteArrayOutputStream()
            ) {
                byte[] buffer = new byte[4 * 1024];
                int read;
                while ((read = input.read(buffer)) != -1) {
                    output.write(buffer, 0, read);
                }
                bodyBytes = output.toByteArray();
            }

            JSONObject release = new JSONObject(new String(bodyBytes, "UTF-8"));
            JSONArray assets = release.optJSONArray("assets");
            if (assets == null) return sourceUrl;

            String assetApiUrl = "";
            for (int index = 0; index < assets.length(); index += 1) {
                JSONObject asset = assets.optJSONObject(index);
                if (asset != null && assetName.equals(asset.optString("name"))) {
                    assetApiUrl = asset.optString("url");
                    break;
                }
            }
            if (assetApiUrl.isEmpty()) return sourceUrl;

            assetConnection = (HttpURLConnection) new URL(assetApiUrl).openConnection();
            assetConnection.setInstanceFollowRedirects(false);
            assetConnection.setRequestMethod("HEAD");
            assetConnection.setConnectTimeout(30_000);
            assetConnection.setReadTimeout(30_000);
            assetConnection.setRequestProperty("Accept", "application/octet-stream");
            assetConnection.setRequestProperty("User-Agent", "CaiguaListen-Android");
            int responseCode = assetConnection.getResponseCode();
            if (responseCode >= 300 && responseCode < 400) {
                String location = assetConnection.getHeaderField("Location");
                if (location != null && !location.isEmpty()) return location;
            }
            return responseCode == 200 ? assetApiUrl : sourceUrl;
        } catch (Exception ignored) {
            return sourceUrl;
        } finally {
            if (metadataConnection != null) metadataConnection.disconnect();
            if (assetConnection != null) assetConnection.disconnect();
        }
    }

    private String playbackErrorMessage(PlaybackException error) {
        String code = error.getErrorCodeName();
        if (
            code.contains("NETWORK") ||
            code.contains("TIMEOUT") ||
            code.contains("HTTP") ||
            code.contains("IO")
        ) {
            return "音频连接失败，请检查网络后点击播放重试";
        }
        if (code.contains("PARSING") || code.contains("DECODING")) {
            return "音频格式解析失败，请重新选择本集";
        }
        return "播放暂时失败，请点击播放重试";
    }

    private MediaItem buildAudioItem(
        String mediaId,
        String resolvedUri,
        MediaMetadata metadata,
        String sourceUrl
    ) {
        MediaItem.Builder builder = new MediaItem.Builder()
            .setMediaId(mediaId)
            .setUri(resolvedUri);
        if (metadata != null) builder.setMediaMetadata(metadata);
        String lowerSourceUrl = sourceUrl.toLowerCase();
        if (lowerSourceUrl.endsWith(".m4a") || lowerSourceUrl.contains(".m4a?")) {
            builder.setMimeType(MimeTypes.AUDIO_MP4);
        }
        return builder.build();
    }

    private File updateApkFile() {
        return new File(getContext().getCacheDir(), UPDATE_APK_NAME);
    }

    private SharedPreferences updatePreferences() {
        return getContext().getSharedPreferences(UPDATE_PREFERENCES, Context.MODE_PRIVATE);
    }

    private void installDownloadedUpdateInternal() {
        if (
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            !getContext().getPackageManager().canRequestPackageInstalls()
        ) {
            publishUpdateStatus(
                "permission_required",
                100,
                updateApkFile().length(),
                updateApkFile().length(),
                "请允许菜瓜听书安装应用"
            );
            Intent settingsIntent = new Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + getContext().getPackageName())
            );
            settingsIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(settingsIntent);
            return;
        }

        File apk = updateApkFile();
        Uri apkUri = FileProvider.getUriForFile(
            getContext(),
            getContext().getPackageName() + ".fileprovider",
            apk
        );
        Intent installIntent = new Intent(Intent.ACTION_VIEW);
        installIntent.setDataAndType(
            apkUri,
            "application/vnd.android.package-archive"
        );
        installIntent.setClipData(ClipData.newRawUri("", apkUri));
        installIntent.addFlags(
            Intent.FLAG_GRANT_READ_URI_PERMISSION |
            Intent.FLAG_ACTIVITY_NEW_TASK
        );
        getContext().startActivity(installIntent);
        publishUpdateStatus(
            "installer_opened",
            100,
            apk.length(),
            apk.length(),
            null
        );
    }

    private void publishUpdateStatus(
        String status,
        int progress,
        long downloadedBytes,
        long totalBytes,
        String message
    ) {
        mainHandler.post(() -> {
            JSObject event = new JSObject();
            event.put("status", status);
            event.put("progress", progress);
            event.put("downloadedBytes", downloadedBytes);
            event.put("totalBytes", totalBytes);
            if (message != null) event.put("message", message);
            notifyListeners("updateDownloadProgress", event);
        });
    }

    private JSObject sleepTimerObject() {
        JSObject result = new JSObject();
        result.put(
            "remainingMs",
            PlaybackService.getSleepTimerRemainingMs()
        );
        result.put(
            "durationMs",
            PlaybackService.getSleepTimerDurationMs()
        );
        return result;
    }

    private JSObject stateObject() {
        JSObject state = new JSObject();
        if (controller == null) {
            state.put("episodeId", null);
            state.put("isPlaying", false);
            state.put("position", 0);
            state.put("duration", 0);
            state.put("ended", false);
            state.put("error", JSONObject.NULL);
            return state;
        }

        MediaItem current = controller.getCurrentMediaItem();
        long duration = controller.getDuration();
        if (duration == androidx.media3.common.C.TIME_UNSET && current != null
            && current.mediaMetadata.durationMs != null) {
            duration = current.mediaMetadata.durationMs;
        }
        if (duration == androidx.media3.common.C.TIME_UNSET) duration = 0;

        state.put("episodeId", current == null ? null : current.mediaId);
        state.put("isPlaying", controller.isPlaying());
        state.put("position", Math.max(0, controller.getCurrentPosition()) / 1000.0);
        state.put("duration", Math.max(0, duration) / 1000.0);
        state.put(
            "ended",
            controller.getPlaybackState() == Player.STATE_ENDED
        );
        PlaybackException playbackError = controller.getPlayerError();
        state.put(
            "error",
            playbackError == null
                ? JSONObject.NULL
                : playbackErrorMessage(playbackError)
        );
        return state;
    }
}
