package com.seapeak.docviewer

import com.seapeak.docviewer.config.DocConfig
import com.seapeak.docviewer.config.DocType
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class DocConfigTest {
    @Test fun routesEachFormatToItsPackagedEngine() {
        val engines = mapOf(
            "DOC" to "doc", "docx" to "docx", "Ppt" to "ppt", "PPTX" to "pptx",
            "XLS" to "excel", "xlsx" to "excel", "pdf" to "pdf", "rtf" to "rtf",
            "mdx" to "markdown", "markdown" to "markdown", "html" to "text", "jsonc" to "text"
        )
        for ((ext, expected) in engines) {
            val path = "/tmp/中文 #1 & ?.v2.$ext"
            val config = requireNotNull(DocConfig.fromFile(path))
            assertEquals(expected, config.engine)
            assertEquals("file://$path", config.url)
            assertEquals(config, DocConfig.fromFile(config.url))
        }
        assertEquals("doc", DocConfig("content://example/1", DocType.WORD, "old.DOC").engine)
        assertEquals("ppt", DocConfig.fromAssets("nested/show.ppt", DocType.PPT).engine)
    }

    @Test fun onlyAcceptsLocalDocumentPaths() {
        for (path in listOf("relative.pdf", "https://example.org/a.pdf", "content://example/a.txt", "/a.exe")) {
            assertNull(DocConfig.fromFile(path))
        }
    }

    @Test fun supportedExtensionsAreConsistent() {
        val extensions = DocViewerFragment.getSupportedExtensions()
        assertEquals(extensions.size, extensions.distinct().size)
        assertEquals(DocType.entries.toSet(), extensions.map { DocType.fromExtension(it) }.toSet())
        for (ext in extensions) {
            assertEquals(DocType.fromExtension(ext), DocViewerFragment.getDocTypeFromExtension("/file.$ext"))
        }
    }
}
