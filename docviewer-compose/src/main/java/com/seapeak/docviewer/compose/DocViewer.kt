package com.seapeak.docviewer.compose

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView
import com.seapeak.docviewer.DocViewerView
import com.seapeak.docviewer.config.DocConfig

/** 配置变化时切换文档，普通重组保留阅读位置。 */
@Composable
fun DocViewer(config: DocConfig, modifier: Modifier = Modifier) {
    AndroidView(
        factory = { DocViewerView(it) },
        modifier = modifier,
        onRelease = DocViewerView::release,
        update = { it.load(config) }
    )
}
