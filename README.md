# MiHD Store

Android TV app store built for package `com.mhd.store`.

## Features
- Android TV / remote-first interface (D-pad, OK, Back).
- Dark glass UI inspired by the supplied reference.
- Animated ambient gradient changes when a different app card receives focus.
- Categories and app download URLs sourced from `app/src/main/assets/apps.json` in the supplied `store-main.zip`.
- APK downloads use Android DownloadManager; installation is handed to the Android package installer.
- GitHub Actions workflow builds a debug APK.

## Build
Open this project in Android Studio (JDK 17, Android SDK 35) or run:

```bash
gradle assembleDebug
```

APK output: `app/build/outputs/apk/debug/app-debug.apk`

## Update app catalog
Replace `app/src/main/assets/apps.json` with the latest `apps.json` from Store Main. Each item uses the existing schema:
`category` -> `apps[]` -> `name`, `thumbnail`, `file`.

## Install permission
The first APK install may require enabling “Install unknown apps” for MiHD Store in Android settings.

## GitHub Actions
Create a repository, upload the project contents, then open Actions → Build MiHD Store APK → Run workflow. The APK is available in the workflow Artifacts.
