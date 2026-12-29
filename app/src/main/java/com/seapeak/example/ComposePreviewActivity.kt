package com.seapeak.example

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.ui.Modifier
import androidx.core.content.IntentCompat
import com.seapeak.docviewer.compose.DocViewer
import com.seapeak.docviewer.config.DocConfig

class ComposePreviewActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val config = IntentCompat.getSerializableExtra(intent, "document", DocConfig::class.java)
            ?: return finish()
        setContent {
            DocViewer(config, Modifier.fillMaxSize().safeDrawingPadding())
        }
    }
}
