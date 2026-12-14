plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.monkeyacademy.tv"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.monkeyacademy.tv"
        // Android TV 盒子/电视最低 5.0；WebView 版本由系统决定（红米 X60 约 Chromium 66+）
        minSdk = 21
        targetSdk = 34
        versionCode = 1
        versionName = "1.0.0"
        // 只有一份 armv7/arm64 通用的 dex + assets，不含 native so，无需 ABI 过滤
    }

    buildTypes {
        release {
            // 默认用 debug 签名，保证「下载即可安装」；配了 keystore 环境变量才走正式签名
            signingConfig = signingConfigs.getByName("debug")
            isMinifyEnabled = false
            isShrinkResources = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    packaging {
        resources {
            excludes += setOf("META-INF/*.kotlin_module", "DebugProbesKt.bin")
        }
    }
}

/**
 * 正式签名：CI/本地提供以下环境变量即自动启用，keystore 绝不进仓库
 *   ANDROID_KEYSTORE_PATH / ANDROID_KEYSTORE_PASSWORD / ANDROID_KEY_ALIAS / ANDROID_KEY_PASSWORD
 */
val ksPath = System.getenv("ANDROID_KEYSTORE_PATH")
if (!ksPath.isNullOrBlank() && file(ksPath).exists()) {
    android.signingConfigs.create("releaseSign") {
        storeFile = file(ksPath)
        storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
        keyAlias = System.getenv("ANDROID_KEY_ALIAS")
        keyPassword = System.getenv("ANDROID_KEY_PASSWORD")
    }
    android.buildTypes.getByName("release").signingConfig = android.signingConfigs.getByName("releaseSign")
}

dependencies {
    // WebViewAssetLoader：把 assets 映射到 https://appassets.androidplatform.net，
    // 避免 file:// 下 ES module 被 CORS 拦掉
    implementation("androidx.webkit:webkit:1.8.0")
}
