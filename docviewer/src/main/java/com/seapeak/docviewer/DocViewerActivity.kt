package com.seapeak.docviewer

import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.view.Menu
import android.view.MenuItem
import android.webkit.MimeTypeMap
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.FileProvider
import androidx.core.content.IntentCompat
import androidx.core.graphics.ColorUtils
import androidx.core.net.toUri
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.forEach
import androidx.lifecycle.lifecycleScope
import com.google.android.material.appbar.AppBarLayout
import com.seapeak.docviewer.config.DocConfig
import com.seapeak.docviewer.config.DocPageConfig
import com.seapeak.docviewer.config.DocType
import java.io.File
import java.util.UUID
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class DocViewerFileProvider : FileProvider()

class DocViewerActivity : AppCompatActivity() {

    private val saveAs = registerForActivityResult(ActivityResultContracts.CreateDocument("*/*")) { uri ->
        if (uri != null) performAction {
            withContext(Dispatchers.IO) { copyTo(uri) }
            getString(R.string.docviewer_saved)
        }
    }

    private lateinit var pageConfig: DocPageConfig
    private lateinit var toolbar: androidx.appcompat.widget.Toolbar
    private lateinit var appBarLayout: AppBarLayout

    companion object {
        private const val EXTRA_PAGE_CONFIG = "extra_page_config"

        fun start(context: Context, pageConfig: DocPageConfig) {
            val intent = Intent(context, DocViewerActivity::class.java).apply {
                putExtra(EXTRA_PAGE_CONFIG, pageConfig)
                if (context !is android.app.Activity) addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        }

        fun start(context: Context, docConfig: DocConfig, title: String? = null) {
            start(context, DocPageConfig.createDefault(docConfig, title))
        }

        fun startWithFile(context: Context, filePath: String, title: String? = null) {
            val docConfig = DocConfig.fromFile(filePath)
            if (docConfig == null) {
                Toast.makeText(context, R.string.docviewer_unsupported, Toast.LENGTH_SHORT).show()
                return
            }

            start(context, docConfig, title ?: File(filePath).nameWithoutExtension)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_doc_viewer)

        pageConfig = IntentCompat.getSerializableExtra(intent, EXTRA_PAGE_CONFIG, DocPageConfig::class.java)
            ?: return finish()

        initViews()
        setupToolbar()
        if (savedInstanceState == null) loadFragment()
    }

    private fun initViews() {
        toolbar = findViewById(R.id.toolbar)
        appBarLayout = findViewById(R.id.appBarLayout)
        setSupportActionBar(toolbar)
    }

    private fun setupToolbar() {
        supportActionBar?.apply {
            title = pageConfig.title ?: getDefaultTitle()
            setDisplayHomeAsUpEnabled(pageConfig.showBackButton)
        }

        // 状态栏与 Toolbar 颜色适配
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowCompat.getInsetsController(window, window.decorView).isAppearanceLightStatusBars =
            ColorUtils.calculateLuminance(pageConfig.statusBarColor) > 0.5
        val root = findViewById<android.view.View>(R.id.docviewer_root)
        root.setBackgroundColor(pageConfig.statusBarColor)
        ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
            val edges = insets.getInsets(WindowInsetsCompat.Type.systemBars() or
                WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime())
            view.setPadding(edges.left, edges.top, edges.right, edges.bottom)
            insets
        }
        @Suppress("DEPRECATION")
        if (Build.VERSION.SDK_INT < 35) window.statusBarColor = android.graphics.Color.TRANSPARENT
        appBarLayout.setBackgroundColor(pageConfig.toolbarColor)
        toolbar.setTitleTextColor(pageConfig.titleTextColor)

        if (pageConfig.showBackButton) {
            toolbar.navigationIcon?.setTint(pageConfig.iconTintColor)
        }
    }

    private fun getDefaultTitle(): String {
        val type = when (pageConfig.docConfig.type) {
            DocType.RTF -> "RTF"
            DocType.PDF -> "PDF"
            DocType.WORD -> "Word"
            DocType.EXCEL -> "Excel"
            DocType.PPT -> "PPT"
            DocType.TXT -> getString(R.string.docviewer_text)
            DocType.MARKDOWN -> "Markdown"
        }
        return getString(R.string.docviewer_preview, type)
    }

    private fun loadFragment() {
        val fragment = DocViewerFragment.newInstance(pageConfig.docConfig)
        supportFragmentManager.beginTransaction()
            .replace(R.id.fragmentContainer, fragment)
            .commit()
    }

    override fun onCreateOptionsMenu(menu: Menu?): Boolean {
        if (pageConfig.showMoreMenu) {
            menuInflater.inflate(R.menu.doc_viewer_menu, menu)
            menu?.forEach { it.icon?.setTint(pageConfig.iconTintColor) }
            menu?.findItem(R.id.action_open_with)?.isVisible = pageConfig.enableThirdPartyOpen
            menu?.findItem(R.id.action_download)?.isVisible = pageConfig.enableDownload
        }
        return true
    }

    override fun onOptionsItemSelected(item: MenuItem): Boolean {
        return when (item.itemId) {
            android.R.id.home -> {
                onBackPressedDispatcher.onBackPressed()
                true
            }
            R.id.action_open_with -> {
                openWithThirdParty()
                true
            }
            R.id.action_download -> {
                downloadFile()
                true
            }
            else -> super.onOptionsItemSelected(item)
        }
    }

    private val document get() = pageConfig.docConfig
    private val name get() = File(document.fileName).name.takeUnless {
        it.isBlank() || it == "." || it == ".."
    } ?: "document"
    private val mime get() = MimeTypeMap.getSingleton()
        .getMimeTypeFromExtension(File(name).extension.lowercase()) ?: "application/octet-stream"

    private fun openWithThirdParty() = performAction {
        val uri = withContext(Dispatchers.IO) {
            if (document.url.startsWith("content://")) {
                document.url.toUri()
            } else {
                val dir = File(cacheDir, "docviewer-shared/${UUID.randomUUID()}")
                val file = copyInto(dir)
                FileProvider.getUriForFile(this@DocViewerActivity, "$packageName.docviewer.files", file)
            }
        }
        val intent = Intent(Intent.ACTION_VIEW).setDataAndType(uri, mime)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        startActivity(Intent.createChooser(intent, getString(R.string.docviewer_open)))
        null
    }

    private fun downloadFile() {
        if (pageConfig.downloadToPublicDir && Build.VERSION.SDK_INT < 29) {
            saveAs.launch(name)
            return
        }
        performAction {
            withContext(Dispatchers.IO) {
                if (pageConfig.downloadToPublicDir && Build.VERSION.SDK_INT >= 29) {
                    val values = ContentValues().apply {
                        put(MediaStore.Downloads.DISPLAY_NAME, name)
                        put(MediaStore.Downloads.MIME_TYPE, mime)
                        put(MediaStore.Downloads.IS_PENDING, 1)
                    }
                    val uri = requireNotNull(contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values))
                    try {
                        copyTo(uri)
                        values.clear()
                        values.put(MediaStore.Downloads.IS_PENDING, 0)
                        check(contentResolver.update(uri, values, null, null) == 1)
                    } catch (e: Exception) {
                        contentResolver.delete(uri, null, null)
                        throw e
                    }
                    getString(R.string.docviewer_downloaded)
                } else {
                    val dir = requireNotNull(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS))
                    getString(R.string.docviewer_saved_path, copyInto(dir).absolutePath)
                }
            }
        }
    }

    private fun copyInto(dir: File): File {
        dir.mkdirs()
        val source = File(name)
        var target = File(dir, name)
        var index = 1
        while (!target.createNewFile()) {
            target = File(dir, "${source.nameWithoutExtension}_${index++}.${source.extension}")
        }
        try {
            document.open(this).use { input -> target.outputStream().use { input.copyTo(it) } }
        } catch (e: Exception) {
            target.delete()
            throw e
        }
        return target
    }

    private fun copyTo(uri: Uri) {
        document.open(this).use { input ->
            requireNotNull(contentResolver.openOutputStream(uri)).use { input.copyTo(it) }
        }
    }

    private fun performAction(action: suspend () -> String?) {
        lifecycleScope.launch {
            val message = try {
                action()
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                getString(R.string.docviewer_failed)
            }
            if (message != null) Toast.makeText(this@DocViewerActivity, message, Toast.LENGTH_SHORT).show()
        }
    }
}
