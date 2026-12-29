package com.seapeak.docviewer

import android.os.Bundle
import android.view.LayoutInflater
import android.view.ViewGroup
import androidx.core.os.BundleCompat
import androidx.core.os.bundleOf
import androidx.fragment.app.Fragment
import com.seapeak.docviewer.config.DocConfig
import com.seapeak.docviewer.config.DocType
import java.io.File

class DocViewerFragment() : Fragment() {
    constructor(docConfig: DocConfig) : this() {
        arguments = bundleOf(CONFIG to docConfig)
    }

    companion object {
        private const val CONFIG = "docviewer.config"

        fun newInstance(docConfig: DocConfig) = DocViewerFragment(docConfig)

        fun validateFileAccess(filePath: String): Boolean {
            val file = File(filePath.removePrefix("file://"))
            return file.isFile && file.canRead() && file.length() > 0
        }

        fun getSupportedExtensions(): List<String> = DocType.extensions

        fun getDocTypeFromExtension(filePath: String) = DocType.fromExtension(File(filePath).extension)
    }

    override fun onCreateView(inflater: LayoutInflater, container: ViewGroup?, savedInstanceState: Bundle?) =
        DocViewerView(requireContext()).apply {
            load(requireNotNull(BundleCompat.getSerializable(requireArguments(), CONFIG, DocConfig::class.java)))
        }

    override fun onDestroyView() {
        (view as? DocViewerView)?.release()
        super.onDestroyView()
    }
}
