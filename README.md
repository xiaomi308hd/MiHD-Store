# MiHD Store

Android TV app store built for package `com.mhd.store`.

## Features
- Android TV / remote-first interface (D-pad, OK, Back).
- Dark glass UI inspired by the supplied reference.
- Animated ambient gradient changes when a different app card receives focus.
- Categories and app download URLs sourced from `catalog/apps.json` in the supplied `store-main.zip`.
- APK downloads use Android DownloadManager; installation is handed to the Android package installer.
- GitHub Actions workflow builds a debug APK.

## Build
Open this project in Android Studio (JDK 17, Android SDK 35) or run:

```bash
gradle assembleDebug
```

APK output: `app/build/outputs/apk/debug/app-debug.apk`

## Cập nhật danh sách ứng dụng
Sửa `catalog/apps.json` trên nhánh `main` rồi commit. Không cần build lại APK; app tải danh sách mới khi mở lại (GitHub có thể trễ vài phút).
Yêu cầu: repo công khai. Không có mạng thì app dùng bản đã lưu gần nhất hoặc bản kèm trong APK.

## Install permission
The first APK install may require enabling “Install unknown apps” for MiHD Store in Android settings.

## GitHub Actions
Create a repository, upload the project contents, then open Actions → Build MiHD Store APK → Run workflow. The APK is available in the workflow Artifacts.

## Khuyên Dùng

Danh mục **⭐ Khuyên Dùng** được tạo tự động từ `catalog/apps.json`. Để đưa một ứng dụng vào danh mục này, thêm một trong hai thuộc tính vào object ứng dụng:

```json
{
  "name": "Tên ứng dụng",
  "thumbnail": "https://example.com/app.png",
  "file": "https://example.com/app.apk",
  "favorite": true
}
```

Hoặc dùng `"recommend": true`. Chỉ cần một trong hai thuộc tính là `true`. Thứ tự hiển thị trong **Khuyên Dùng** theo thứ tự ứng dụng trong `apps.json` (thứ tự danh mục, rồi thứ tự ứng dụng). Xóa thuộc tính hoặc đặt thành `false` để bỏ ứng dụng khỏi danh mục.
