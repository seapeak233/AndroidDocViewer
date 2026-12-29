package com.seapeak.docviewer

import android.content.Intent
import android.net.Uri
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.seapeak.docviewer.config.DocConfig
import com.seapeak.docviewer.config.DocType
import com.seapeak.example.ComposePreviewActivity
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class DocViewerTest {
    private val context = InstrumentationRegistry.getInstrumentation().targetContext

    @Test fun packagedViewerHasAllEnginesAndDecoders() {
        val engines = listOf("text", "markdown", "rtf", "doc", "docx", "excel", "pdf", "ppt", "pptx", "office")
        for (path in engines.map { "$it.js" } + listOf("shell.html", "pdf/openjpeg.wasm", "pdf/jbig2.wasm")) {
            context.assets.open("docviewer/$path").use { assertTrue(it.read() >= 0) }
        }
    }

    @Test fun composeHostsOneIsolatedViewerAndReleasesIt() {
        val config = DocConfig.fromAssets("sample.pdf", DocType.PDF)
        val intent = Intent(context, ComposePreviewActivity::class.java).putExtra("document", config)
        lateinit var viewer: DocViewerView
        ActivityScenario.launch<ComposePreviewActivity>(intent).use { scenario ->
            InstrumentationRegistry.getInstrumentation().waitForIdleSync()
            scenario.onActivity { activity ->
                viewer = requireNotNull(findViewer(activity.window.decorView))
                val first = viewer.getChildAt(0) as WebView
                assertFalse(first.settings.allowFileAccess)
                assertFalse(first.settings.allowContentAccess)
                assertTrue(first.settings.blockNetworkLoads)
                viewer.load(config.copy())
                assertSame(first, viewer.getChildAt(0))
                viewer.load(DocConfig.fromAssets("sample.rtf", DocType.RTF))
                assertNotSame(first, viewer.getChildAt(0))
                assertEquals(1, viewer.childCount)
            }
        }
        assertEquals(0, viewer.childCount)
    }

    @Test fun uriWithoutExtensionUsesDisplayName() {
        val uri = Uri.parse("content://example/12")
        val config = requireNotNull(DocConfig.fromUri(uri, "中文 & #1.DOC"))
        assertEquals(DocType.WORD, config.type)
        assertEquals(uri.toString(), config.url)
        assertEquals("中文 & #1.DOC", config.fileName)
        assertNull(DocConfig.fromUri(uri, "unknown.exe"))
    }

    private fun findViewer(view: View): DocViewerView? {
        if (view is DocViewerView) return view
        if (view is ViewGroup) {
            for (i in 0 until view.childCount) findViewer(view.getChildAt(i))?.let { return it }
        }
        return null
    }
}
