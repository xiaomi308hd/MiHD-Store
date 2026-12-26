
plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Link apps.json bên ngoài. Build bằng GitHub Actions sẽ tự lấy đúng repo.
val catalogUrl = System.getenv("GITHUB_REPOSITORY")
    ?.let { "https://raw.githubusercontent.com/$it/main/catalog/apps.json" } ?: ""

android {
    namespace = "com.mhd.store"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.mhd.store"
        minSdk = 21
        targetSdk = 25
        versionCode = 4
        versionName = "1.3.0"
        buildConfigField("String", "CATALOG_URL", "\"$catalogUrl\"")
    }

    buildFeatures {
        buildConfig = true
    }

    // Bản dự phòng trong APK lấy từ catalog/apps.json
    sourceSets["main"].assets.srcDir("../catalog")

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}
