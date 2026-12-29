package com.seapeak.docviewer

import android.annotation.SuppressLint
import android.content.Context
import android.os.Build
import android.util.AttributeSet
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.findViewTreeLifecycleOwner
import com.seapeak.docviewer.config.DocConfig
import java.io.InputStream

/** 普通 View 和 Compose 共用。相同配置不会重置阅读位置。 */
class DocViewerView @JvmOverloads constructor(
    context: Context, attrs: AttributeSet? = null
) : FrameLayout(context, attrs), DefaultLifecycleObserver {
    private var current: DocConfig? = null
    private var browser: WebView? = null
    private var owner: LifecycleOwner? = null

    @SuppressLint("SetJavaScriptEnabled")
    fun load(config: DocConfig) {
        if (config == current) return
        release()
        val web = WebView(context)
        browser = web
        current = config
        web.settings.apply {
            javaScriptEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            blockNetworkLoads = true
            cacheMode = WebSettings.LOAD_NO_CACHE
            builtInZoomControls = true
            displayZoomControls = false
            if (Build.VERSION.SDK_INT >= 33) isAlgorithmicDarkeningAllowed = false
            else if (Build.VERSION.SDK_INT >= 29) {
                @Suppress("DEPRECATION")
                forceDark = WebSettings.FORCE_DARK_OFF
            }
        }
        web.webViewClient = DocumentClient(context.applicationContext, config)
        addView(web, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
        web.loadUrl(ORIGIN + "shell.html")
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        owner = findViewTreeLifecycleOwner()
        owner?.lifecycle?.addObserver(this)
    }

    override fun onDetachedFromWindow() {
        owner?.lifecycle?.removeObserver(this)
        owner = null
        browser?.onPause()
        super.onDetachedFromWindow()
    }

    override fun onPause(owner: LifecycleOwner) { browser?.onPause() }
    override fun onResume(owner: LifecycleOwner) { browser?.onResume() }
    override fun onDestroy(owner: LifecycleOwner) = release()

    fun release() {
        val web = browser ?: return
        browser = null
        current = null
        removeView(web)
        web.stopLoading()
        web.destroy()
    }
}

private const val ORIGIN = "https://docviewer.invalid/"
private val pdfResource = Regex("""pdf/[A-Za-z0-9_-]+\.(bcmap|pfb|wasm)""")

// 每个 WebView 只暴露当前文档与固定的渲染资源，不接受页面指定的本地路径。
private class DocumentClient(
    private val context: Context, private val config: DocConfig
) : WebViewClient() {
    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true

    override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse {
        val url = request.url.toString()
        if (request.method != "GET" || !url.startsWith(ORIGIN)) return missing()
        val path = url.removePrefix(ORIGIN)
        return try {
            when (path) {
                "shell.html" -> response("text/html", asset(path))
                "viewer.js" -> response("text/javascript", asset("${config.engine}.js"))
                "office.js" -> response("text/javascript", asset("office.js"))
                "document" -> response("application/octet-stream", config.open(context))
                else -> when {
                    !pdfResource.matches(path) -> missing()
                    path.endsWith(".wasm") -> response("application/wasm", asset(path))
                    else -> response("application/octet-stream", asset(path))
                }
            }
        } catch (_: Exception) {
            missing()
        }
    }

    // Android 的 mergeAssets 会解压 .gz 并移除后缀，APK 中的路径为 .js 和 .wasm。
    private fun asset(name: String) = context.assets.open("docviewer/$name")

    private fun response(mime: String, stream: InputStream) = WebResourceResponse(
        mime, if (mime.startsWith("text/")) "UTF-8" else null, 200, "OK",
        mapOf("Cache-Control" to "no-store", "X-Content-Type-Options" to "nosniff"), stream
    )

    private fun missing() = WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", emptyMap(), null)
}
