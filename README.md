# 菜瓜听书

一个面向 Android 的个人音频应用，把「有声读书」和「热点新闻」放进同一套极简黑白界面里。项目使用 React + Vite 构建 Web UI，通过 Capacitor 打包为 Android App，底层由 Media3 / ExoPlayer 负责音频播放。

## 下载

直接前往 GitHub Releases 下载最新版 APK：

https://github.com/879825362/caigua-audio-app/releases/latest

APK 包名为 `cn.caigua.radio`，覆盖安装不会清除本地播放记录。

## 功能

### 内容与封面

- 从 GitHub Pages 读取有声读书和热点新闻节目源
- 自动合并两路内容并按发布时间倒序展示
- App 从后台回到前台、页面重新可见或网络恢复时自动刷新
- 每次请求带防缓存时间戳，读书和新闻两路独立更新
- 从 GitHub 书目索引读取真实书本封面、书名、作者、译者、出版社、出版日期、ISBN、页数和语言
- 新闻与自动生成封面保持黑白视觉系统

### 播放

- 基于 Android Media3 / ExoPlayer 的原生播放服务
- 支持后台音频播放、暂停、恢复和断点续播
- GitHub Releases 音频通过 API 解析到资源域，降低主站跳转不稳定的影响
- 高延迟网络适配与有限自动重试
- 播放服务断线后自动重连
- 播放/暂停声音渐入渐出
- 支持前后 15 秒跳转与 0.8×、1×、1.25×、1.5×、2× 倍速
- 支持睡眠定时停止，以及“播完本集后暂停”
- 播放队列支持顺序播放、随机播放、添加、移除和播完自动衔接

### 字幕与节目资料

- 读取 GitHub 仓库中的 VTT / SRT 字幕
- 当前字幕滚动居中，上下句渐隐显示
- 可关闭字幕
- 播放中心直接显示书籍资料、原书名、出版信息与完整中文简介

### 界面与交互

- 极简黑白视觉，移动端优先布局
- 首页、播放列表、播放中心三段式界面
- 首页左滑进入播放列表，播放列表右滑返回首页
- 播放列表支持“有声读书 / 热点新闻”整行二选一筛选
- 卡片、列表、按钮和资料区使用苹果卡片风格的缩放、阴影与入场动效
- 首页主封面和播放中心封面支持锁定触摸区的 3D 倾斜
- 拖动或长按照片不会误触跳页
- 封面共享元素放大转场
- 页面与列表在边缘滚动时提供阻尼和弹簧回弹
- 首页与播放列表保留毛玻璃迷你播放器
- 顶部动态声波由 Android Visualizer 读取真实播放电平

### 应用更新

- App 启动、回到前台及长时间运行时会检查 GitHub Latest Release
- 发现新版本后显示更新说明
- 在 App 内下载 APK 并显示进度
- 下载完成后由用户自行选择“立即安装”或“稍后再装”
- 已下载的更新保存在 App 私有缓存内，下次启动可继续安装
- 安装完成后保留播放记录和设置

## 技术栈

- React 19
- Vite 6
- TypeScript
- Capacitor 9
- Android Media3 1.5.1
- ExoPlayer
- Java / Android Gradle Plugin

Android 配置：

- `applicationId`: `cn.caigua.radio`
- `minSdkVersion`: 26
- `targetSdkVersion`: 37

## 项目结构

```text
.
├── src/                  # React 界面、播放器状态、订阅源与更新服务
├── public/               # 图标与公共资源
├── android/              # Capacitor Android 工程
│   └── app/src/main/
│       ├── java/cn/caigua/radio/
│       │   ├── MainActivity.java
│       │   ├── CaiguaPlayerPlugin.java
│       │   ├── PlaybackService.java
│       │   └── PlaybackLevels.java
│       └── res/          # 图标、启动页与 Android 资源
├── capacitor.config.ts
├── vite.config.ts
└── package.json
```

## 本地开发

需要 Node.js、pnpm、JDK 21 和 Android SDK。

```bash
pnpm install
pnpm dev
```

生产构建：

```bash
pnpm build
pnpm exec cap sync android
```

Android Debug APK：

```bash
cd android
./gradlew :app:assembleDebug
```

生成结果位于：

```text
android/app/build/outputs/apk/debug/app-debug.apk
```

## 数据来源

读书节目源：

https://879825362.github.io/caigua-book-podcast/episodes.json

新闻节目源：

https://879825362.github.io/caigua-podcast/episodes.json

书籍索引：

https://879825362.github.io/caigua-book-podcast/books/index.json

App 更新仓库：

https://github.com/879825362/caigua-audio-app

## Android 权限说明

- `INTERNET` / `ACCESS_NETWORK_STATE`：读取节目列表、字幕和音频
- `FOREGROUND_SERVICE` / `FOREGROUND_SERVICE_MEDIA_PLAYBACK`：原生后台播放服务
- `RECORD_AUDIO`：仅用于 Android Visualizer 读取播放电平来驱动动态音符
- `WAKE_LOCK`：保证后台播放期间设备正常持有音频唤醒锁
- `VIBRATE`：定时滚轮等交互反馈
- `REQUEST_INSTALL_PACKAGES`：由用户主动点击后打开系统 APK 安装器

当前版本不发布播放器媒体通知，也不请求通知权限。

## 说明

这是一个个人自用项目，节目内容、音频、字幕和书籍资料由所有者维护的 GitHub 仓库提供。界面与交互会持续迭代。
