package com.monkeyacademy.tv

import android.annotation.SuppressLint
import android.app.Activity
import android.os.Bundle
import android.util.Log
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader

/**
 * 极简 Android TV 壳：一个 WebView + 全屏 + 返回键接管。
 *
 * 为什么不用 Capacitor/Cordova：电视端必须原生处理的三件事
 * （D-pad 键值、返回键语义、沉浸式全屏）一个都省不掉，多一层抽象只多一堆版本负担。
 */
class MainActivity : Activity() {

    private lateinit var webView: WebView

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // 家庭场景长时间挂着玩，别让电视自动休眠
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        enterImmersive()

        webView = WebView(this).apply {
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                // 音效是 Web Audio，电视上没有「用户手势」概念，放开自动播放限制
                mediaPlaybackRequiresUserGesture = false
                useWideViewPort = true
                loadWithOverviewMode = true
                setSupportZoom(false)
                builtInZoomControls = false
                displayZoomControls = false
                allowFileAccess = false
                allowContentAccess = false
                // 本地 assets 不缓存，避免升级后仍加载旧版 index.html 引用的旧哈希脚本
                cacheMode = WebSettings.LOAD_NO_CACHE
            }
            isFocusable = true
            isFocusableInTouchMode = true
            setBackgroundColor(0xFF0D3A5C.toInt())
            isLongClickable = false
            // 避免遥控器长按 OK 触发 WebView 的文本选择菜单
            setOnLongClickListener { true }
        }

        // 关键：assets 走 https://appassets.androidplatform.net 虚拟域名。
        // file:// 下 <script type="module"> 会被 CORS 拦掉，页面直接白屏。
        val loader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest,
            ): WebResourceResponse? {
                val response = loader.shouldInterceptRequest(request.url) ?: return null
                // 旧版 WebView（Chromium 66）对 ES module 的 MIME 校验更严格，
                // 资源加载器猜错时按扩展名兜底，否则脚本被拒绝执行只剩蓝屏。
                val mime = mimeTypeFor(request.url.path.orEmpty())
                if (mime != null) response.mimeType = mime
                return response
            }
        }
        // 电视上没法直接看控制台，JS 报错统一打到 logcat（adb logcat -s MonkeyAcademy）
        webView.webChromeClient = object : WebChromeClient() {
            override fun onConsoleMessage(message: ConsoleMessage): Boolean {
                Log.d("MonkeyAcademy", "[JS] ${message.message()} @ ${message.sourceId()}:${message.lineNumber()}")
                return true
            }
        }

        // 前端 window.AndroidShell.exit() → 关闭 App（见 src/shared/platform/shell.ts）
        webView.addJavascriptInterface(ShellBridge(), "AndroidShell")

        setContentView(webView)
        // ?profile=tv 强制电视按键映射，不依赖 UA 里是否写了 Android TV
        webView.loadUrl("https://appassets.androidplatform.net/assets/www/index.html?profile=tv")
    }

    private fun mimeTypeFor(path: String): String? {
        val ext = path.substringAfterLast('.', "").lowercase()
        return when (ext) {
            "html", "htm" -> "text/html"
            "js", "mjs" -> "text/javascript"
            "css" -> "text/css"
            "json", "webmanifest" -> "application/json"
            "webp" -> "image/webp"
            "png" -> "image/png"
            "jpg", "jpeg" -> "image/jpeg"
            "svg" -> "image/svg+xml"
            "ico" -> "image/x-icon"
            "woff2" -> "font/woff2"
            "mp3" -> "audio/mpeg"
            "ogg" -> "audio/ogg"
            "wav" -> "audio/wav"
            else -> null
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) enterImmersive()
    }

    /**
     * 遥控器返回键先问页面：能退一步（关弹层 / 退格 / 跳过奖励）就退一步，
     * 页面返回 false 才真正关闭 App。
     */
    @Suppress("DEPRECATION", "OVERRIDE_DEPRECATION")
    override fun onBackPressed() {
        webView.evaluateJavascript("(window.__tvBack ? window.__tvBack() : false)") { result ->
            if (result != "true") finish()
        }
    }

    override fun onDestroy() {
        (webView.parent as? ViewGroup)?.removeView(webView)
        webView.destroy()
        super.onDestroy()
    }

    private fun enterImmersive() {
        window.decorView.systemUiVisibility = (
            View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_FULLSCREEN
                or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            )
    }

    inner class ShellBridge {
        @JavascriptInterface
        fun exit() {
            runOnUiThread { finish() }
        }
    }
}
