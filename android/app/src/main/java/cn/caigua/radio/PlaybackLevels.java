package cn.caigua.radio;

public final class PlaybackLevels {
    private static volatile float[] levels = new float[] { 0.2f, 0.42f, 0.26f };

    private PlaybackLevels() {}

    public static void update(float[] nextLevels) {
        if (nextLevels == null || nextLevels.length == 0) return;
        levels = nextLevels.clone();
    }

    public static float[] get() {
        return levels.clone();
    }
}
