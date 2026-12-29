package com.seapeak.example

import android.content.Intent
import android.os.Bundle
import android.provider.OpenableColumns
import android.view.View
import android.widget.ArrayAdapter
import android.widget.CompoundButton
import android.widget.ListView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.lifecycle.lifecycleScope
import com.seapeak.docviewer.DocViewerActivity
import com.seapeak.docviewer.config.DocConfig
import com.seapeak.docviewer.config.DocType
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class MainActivity : AppCompatActivity() {
    private val samples = listOf(
        "sample.pdf", "sample2.docx", "sample.xlsx", "sample4.pptx", "sample.md",
        "sample.rtf", "sample.txt", "sample.doc", "sample3.xls", "sample.ppt", "symbols.pdf",
        "protected.pdf", "protected.docx", "protected.xlsx", "protected.pptx"
    )

    private val picker = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri == null) return@registerForActivityResult
        lifecycleScope.launch {
            val config = withContext(Dispatchers.IO) {
                runCatching {
                    contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
                        ?.use { if (it.moveToFirst()) DocConfig.fromUri(uri, it.getString(0)) else null }
                }.getOrNull()
            }
            if (config == null) Toast.makeText(this@MainActivity, R.string.unsupported, Toast.LENGTH_SHORT).show()
            else preview(config)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        ViewCompat.setOnApplyWindowInsetsListener(findViewById(R.id.root)) { view, insets ->
            val edges = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            view.setPadding(edges.left, edges.top, edges.right, edges.bottom)
            insets
        }
        findViewById<View>(R.id.btn_select_file).setOnClickListener { picker.launch(arrayOf("*/*")) }
        findViewById<ListView>(R.id.samples).apply {
            adapter = ArrayAdapter(this@MainActivity, android.R.layout.simple_list_item_1, samples)
            setOnItemClickListener { _, _, index, _ ->
                val file = samples[index]
                val type = requireNotNull(DocType.fromExtension(file.substringAfterLast('.')))
                preview(DocConfig.fromAssets(file, type))
            }
        }
    }

    private fun preview(config: DocConfig) {
        if (findViewById<CompoundButton>(R.id.use_compose).isChecked) {
            startActivity(Intent(this, ComposePreviewActivity::class.java).putExtra("document", config))
        } else {
            DocViewerActivity.start(this, config, config.fileName)
        }
    }
}
