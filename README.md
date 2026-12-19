# 菜瓜听书

**每天听一点，和世界同步。**

菜瓜听书是一款免费、公开使用的 Android 音频软件。它每天整理国内外热点新闻，每周带来两本国内外最新书籍供你随时学习、听书和跟读，每月获取科学界最新研究报告并用大白话的方式做科普，让你在通勤、休息或睡前用耳朵时刻了解世界正在发生什么。

## 你可以用它做什么

- **每天听热点新闻**：汇总国内外重要时事、社会变化和重点访谈
- **每周两本最新书籍**：每周更新两本国内外最新书籍，随时学习、听书与跟读
- **每月科学报告科普**：每月获取科学界最新研究报告，用大白话的方式科普，让你真正听懂
- **快速了解一本书**：查看真实书本封面、作者译者、出版社、出版日期、ISBN、页数和内容简介
- **不占眼睛**：支持后台播放，锁屏、通勤、做家务时都能继续听
- **按自己的节奏听**：支持倍速、前后 15 秒跳转、定时停止、播完本集后暂停
- **连续收听**：播放列表支持顺序播放、随机播放和自动衔接下一集
- **字幕跟读**：支持滚动字幕显示，听不清时直接看当前内容
- **始终使用最新版**：App 内检查 GitHub 新版本、显示下载进度并由用户自行安装

## 免费公开使用

菜瓜听书完全免费公开使用，不需要购买会员，也没有付费解锁内容。安装包统一从 GitHub Releases 发布：

https://github.com/879825362/caigua-audio-app/releases/latest

APK 包名为 `cn.caigua.radio`，覆盖安装会保留本地播放记录。

## 界面特点

- 极简黑白视觉，白色背景与卡片圆角
- 首页、播放列表、播放中心完整动效
- 真实书本封面做成实体书样式
- 热点新闻与科学月刊保持独立视觉
- 毛玻璃迷你播放器、真实音频动态音符
- 封面 3D 倾斜、阻尼回弹和共享元素放大转场

## 从源码构建

项目使用 React、Vite、TypeScript、Capacitor 和 Android Media3，需要 Node.js、pnpm、JDK 21 与 Android SDK。

```bash
pnpm install
pnpm build
pnpm exec cap sync android
cd android
./gradlew :app:assembleDebug
```

生成的调试版 APK 位于：

```text
android/app/build/outputs/apk/debug/app-debug.apk
```

## 内容来源

- 有声读书：https://879825362.github.io/caigua-book-podcast/
- 热点新闻：https://879825362.github.io/caigua-podcast/
- 版本发布：https://github.com/879825362/caigua-audio-app/releases

## 联系与反馈

- 微信：`L13425612958`
- 添加时请备注“菜瓜听书”

这是一个个人持续维护的免费音频项目，节目、字幕和书籍资料由所有者维护的 GitHub 仓库提供。
