package com.seapeak.docviewer.config

import android.content.Context
import android.net.Uri
import androidx.core.net.toUri
import java.io.File
import java.io.InputStream
import java.io.Serializable

data class DocConfig @JvmOverloads constructor(
    val url: String,
    val type: DocType,
    val fileName: String = url.substringAfterLast('/')
) : Serializable {
    internal val engine: String
        get() = when (type) {
            DocType.WORD -> if (fileName.endsWith(".doc", ignoreCase = true)) "doc" else "docx"
            DocType.PPT -> if (fileName.endsWith(".ppt", ignoreCase = true)) "ppt" else "pptx"
            DocType.TXT -> "text"
            else -> type.name.lowercase()
        }

    internal fun open(context: Context): InputStream = when {
        url.startsWith(ASSETS) -> context.assets.open(url.removePrefix(ASSETS))
        url.startsWith("content://") -> requireNotNull(context.contentResolver.openInputStream(url.toUri()))
        else -> {
            val file = File(url.removePrefix("file://"))
            require(file.isAbsolute && file.isFile)
            file.inputStream()
        }
    }

    companion object {
        private const val ASSETS = "file:///android_asset/"

        fun fromFile(filePath: String): DocConfig? {
            val file = File(filePath.removePrefix("file://"))
            if (!file.isAbsolute) return null
            val type = DocType.fromExtension(file.extension) ?: return null
            return DocConfig("file://${file.path}", type)
        }

        fun fromAssets(assetPath: String, docType: DocType) = DocConfig(ASSETS + assetPath, docType)

        /** 文件选择器的 URI 可能只有数字 ID，用显示名判断格式。 */
        fun fromUri(uri: Uri, displayName: String): DocConfig? {
            if (uri.scheme != "content") return null
            val type = DocType.fromExtension(File(displayName).extension) ?: return null
            return DocConfig(uri.toString(), type, File(displayName).name)
        }
    }
}

enum class DocType {
    TXT, WORD, EXCEL, PPT, PDF, MARKDOWN, RTF;

    companion object {
        val textExtensions = setOf(
            "txt", "text", "log", "csv", "tsv", "json", "jsonc", "json5", "xml", "yaml", "yml",
            "toml", "properties", "ini", "conf", "config", "cfg", "env", "sql", "sh", "bash", "zsh",
            "fish", "bat", "cmd", "ps1", "js", "mjs", "cjs", "jsx", "ts", "tsx", "css", "scss",
            "sass", "less", "html", "htm", "vue", "svelte", "dart", "java", "kt", "kts", "gradle",
            "groovy", "py", "rb", "php", "go", "rs", "c", "h", "cc", "cpp", "cxx", "hpp", "cs",
            "swift", "m", "mm", "scala", "lua", "pl", "r", "srt", "vtt", "ass", "diff", "patch",
            "proto", "graphql", "gql", "tex", "rst", "adoc", "org"
        )
        private val types = mapOf(
            "pdf" to PDF, "doc" to WORD, "docx" to WORD, "xls" to EXCEL, "xlsx" to EXCEL,
            "ppt" to PPT, "pptx" to PPT, "rtf" to RTF, "md" to MARKDOWN, "markdown" to MARKDOWN,
            "mdown" to MARKDOWN, "mkd" to MARKDOWN, "mkdn" to MARKDOWN, "mdx" to MARKDOWN
        ) + textExtensions.associateWith { TXT }

        internal val extensions get() = types.keys.toList()

        fun fromExtension(extension: String): DocType? = types[extension.removePrefix(".").lowercase()]
    }
}
