package cn.caigua.radio;

import android.Manifest;
import android.animation.ValueAnimator;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.audiofx.Visualizer;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.animation.DecelerateInterpolator;
import androidx.annotation.Nullable;
import androidx.core.content.ContextCompat;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.exoplayer.upstream.DefaultLoadErrorHandlingPolicy;
import androidx.media3.session.MediaSession;
import androidx.media3.session.MediaSessionService;
import java.util.Collections;

public class PlaybackService extends MediaSessionService {
    private static volatile PlaybackService instance;
    private ExoPlayer player;
    private MediaSession mediaSession;
    private Visualizer visualizer;
    private final Handler sleepTimerHandler = new Handler(Looper.getMainLooper());
    private Runnable sleepTimerRunnable;
    private ValueAnimator sleepVolumeAnimator;
    private long sleepTimerEndsAt;
    private long sleepTimerDurationMs;

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;

        AudioAttributes audioAttributes = new AudioAttributes.Builder()
            .setContentType(C.AUDIO_CONTENT_TYPE_SPEECH)
            .setUsage(C.USAGE_MEDIA)
            .build();

        DefaultHttpDataSource.Factory httpDataSourceFactory =
            new DefaultHttpDataSource.Factory()
                .setUserAgent("CaiguaListen-Android")
                .setConnectTimeoutMs(30_000)
                .setReadTimeoutMs(45_000)
                .setAllowCrossProtocolRedirects(true)
                .setDefaultRequestProperties(
                    Collections.singletonMap("Accept", "application/octet-stream")
                );
        DefaultMediaSourceFactory mediaSourceFactory =
            new DefaultMediaSourceFactory(httpDataSourceFactory)
                .setLoadErrorHandlingPolicy(new DefaultLoadErrorHandlingPolicy(5));

        player = new ExoPlayer.Builder(this)
            .setMediaSourceFactory(mediaSourceFactory)
            .setAudioAttributes(audioAttributes, true)
            .setHandleAudioBecomingNoisy(true)
            .setWakeMode(C.WAKE_MODE_NETWORK)
            .build();

        Intent sessionIntent = new Intent(this, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent sessionPendingIntent = PendingIntent.getActivity(
            this,
            0,
            sessionIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        mediaSession = new MediaSession.Builder(this, player)
            .setSessionActivity(sessionPendingIntent)
            .build();
        setupVisualizer();
    }

    public static void scheduleSleepTimer(long durationMs) {
        PlaybackService service = instance;
        if (service == null) return;
        if (Looper.myLooper() == Looper.getMainLooper()) {
            service.scheduleSleepTimerOnMain(durationMs);
        } else {
            service.sleepTimerHandler.post(
                () -> service.scheduleSleepTimerOnMain(durationMs)
            );
        }
    }

    public static void cancelSleepTimer() {
        PlaybackService service = instance;
        if (service == null) return;
        if (Looper.myLooper() == Looper.getMainLooper()) {
            service.cancelSleepTimerOnMain();
        } else {
            service.sleepTimerHandler.post(service::cancelSleepTimerOnMain);
        }
    }

    public static long getSleepTimerRemainingMs() {
        PlaybackService service = instance;
        if (service == null || service.sleepTimerEndsAt == 0) return 0;
        return Math.max(0, service.sleepTimerEndsAt - SystemClock.elapsedRealtime());
    }

    public static long getSleepTimerDurationMs() {
        PlaybackService service = instance;
        return service == null ? 0 : service.sleepTimerDurationMs;
    }

    private void scheduleSleepTimerOnMain(long durationMs) {
        cancelSleepTimerOnMain();
        if (durationMs <= 0) return;

        sleepTimerDurationMs = durationMs;
        sleepTimerEndsAt = SystemClock.elapsedRealtime() + durationMs;
        sleepTimerRunnable = () -> {
            sleepTimerRunnable = null;
            sleepTimerEndsAt = 0;
            fadeOutAndPause();
        };
        sleepTimerHandler.postDelayed(sleepTimerRunnable, durationMs);
    }

    private void cancelSleepTimerOnMain() {
        if (sleepTimerRunnable != null) {
            sleepTimerHandler.removeCallbacks(sleepTimerRunnable);
            sleepTimerRunnable = null;
        }
        sleepTimerEndsAt = 0;
        sleepTimerDurationMs = 0;
    }

    private void fadeOutAndPause() {
        if (player == null) return;
        if (sleepVolumeAnimator != null) {
            sleepVolumeAnimator.cancel();
            sleepVolumeAnimator = null;
        }

        float startVolume = player.getVolume();
        sleepVolumeAnimator = ValueAnimator.ofFloat(startVolume, 0f);
        sleepVolumeAnimator.setDuration(350);
        sleepVolumeAnimator.setInterpolator(new DecelerateInterpolator());
        sleepVolumeAnimator.addUpdateListener(animation -> {
            if (player != null) {
                player.setVolume((float) animation.getAnimatedValue());
            }
        });
        sleepVolumeAnimator.addListener(new android.animation.AnimatorListenerAdapter() {
            @Override
            public void onAnimationEnd(android.animation.Animator animation) {
                sleepVolumeAnimator = null;
                if (player != null) {
                    player.pause();
                    player.setVolume(1f);
                }
            }
        });
        sleepVolumeAnimator.start();
    }

    private void setupVisualizer() {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
            != PackageManager.PERMISSION_GRANTED) {
            return;
        }

        try {
            int audioSessionId = player.getAudioSessionId();
            visualizer = new Visualizer(audioSessionId);
            visualizer.setCaptureSize(Visualizer.getCaptureSizeRange()[1]);
            visualizer.setDataCaptureListener(
                new Visualizer.OnDataCaptureListener() {
                    @Override
                    public void onWaveFormDataCapture(
                        Visualizer visualizer,
                        byte[] waveform,
                        int samplingRate
                    ) {
                        PlaybackLevels.update(calculateLevels(waveform));
                    }

                    @Override
                    public void onFftDataCapture(
                        Visualizer visualizer,
                        byte[] fft,
                        int samplingRate
                    ) {}
                },
                Visualizer.getMaxCaptureRate() / 2,
                true,
                false
            );
            visualizer.setEnabled(true);
        } catch (RuntimeException ignored) {
            visualizer = null;
        }
    }

    private float[] calculateLevels(byte[] waveform) {
        float[] levels = new float[3];
        int bandSize = Math.max(1, waveform.length / levels.length);
        for (int band = 0; band < levels.length; band++) {
            int start = band * bandSize;
            int end = band == levels.length - 1
                ? waveform.length
                : Math.min(waveform.length, start + bandSize);
            double sum = 0;
            for (int index = start; index < end; index++) {
                int sample = waveform[index];
                if (sample < 0) sample += 128;
                sum += Math.abs(sample - 64);
            }
            double average = end > start ? sum / (end - start) : 0;
            levels[band] = (float) Math.max(
                0.08,
                Math.min(1.0, Math.pow(average / 34.0, 0.42))
            );
        }
        return levels;
    }

    @Nullable
    @Override
    public MediaSession onGetSession(MediaSession.ControllerInfo controllerInfo) {
        return mediaSession;
    }

    @Override
    public void onUpdateNotification(
        MediaSession session,
        boolean startInForegroundRequired
    ) {
        // Playback stays a bound background service without any media notification.
    }

    @Override
    public void onDestroy() {
        cancelSleepTimerOnMain();
        if (sleepVolumeAnimator != null) {
            sleepVolumeAnimator.cancel();
            sleepVolumeAnimator = null;
        }
        if (instance == this) instance = null;
        if (visualizer != null) {
            visualizer.setEnabled(false);
            visualizer.release();
            visualizer = null;
        }
        if (mediaSession != null) {
            mediaSession.release();
            mediaSession = null;
        }
        if (player != null) {
            player.release();
            player = null;
        }
        super.onDestroy();
    }
}
