package com.seapeak.docviewer.config

import android.graphics.Color
import androidx.core.graphics.toColorInt
import androidx.annotation.ColorInt
import java.io.Serializable

/**
 * 文档页面配置类
 * 用于配置 DocViewerActivity 的标题栏样式和功能
 */
data class DocPageConfig(
    val docConfig: DocConfig,
    val title: String? = null,
    @param:ColorInt val statusBarColor: Int = "#FF6200EE".toColorInt(),
    @param:ColorInt val toolbarColor: Int = "#FF6200EE".toColorInt(),
    @param:ColorInt val titleTextColor: Int = Color.WHITE,
    @param:ColorInt val iconTintColor: Int = Color.WHITE,
    val showBackButton: Boolean = true,
    val showMoreMenu: Boolean = true,
    val enableThirdPartyOpen: Boolean = true,
    val enableDownload: Boolean = true,
    val downloadToPublicDir: Boolean = true // true: Download文件夹, false: 应用私有目录
) : Serializable {

    companion object {
        /**
         * 创建默认配置
         */
        fun createDefault(docConfig: DocConfig, title: String? = null): DocPageConfig {
            return DocPageConfig(
                docConfig = docConfig,
                title = title
            )
        }

        /**
         * 创建深色主题配置
         */
        fun createDarkTheme(docConfig: DocConfig, title: String? = null): DocPageConfig {
            return DocPageConfig(
                docConfig = docConfig,
                title = title,
                statusBarColor = "#FF121212".toColorInt(),
                toolbarColor = "#FF1F1F1F".toColorInt(),
                titleTextColor = Color.WHITE,
                iconTintColor = Color.WHITE
            )
        }

        /**
         * 创建浅色主题配置
         */
        fun createLightTheme(docConfig: DocConfig, title: String? = null): DocPageConfig {
            return DocPageConfig(
                docConfig = docConfig,
                title = title,
                statusBarColor = "#FFFFFFFF".toColorInt(),
                toolbarColor = "#FFFFFFFF".toColorInt(),
                titleTextColor = "#FF212121".toColorInt(),
                iconTintColor = "#FF757575".toColorInt()
            )
        }

        /**
         * 创建简洁配置（无更多菜单）
         */
        fun createSimple(docConfig: DocConfig, title: String? = null): DocPageConfig {
            return DocPageConfig(
                docConfig = docConfig,
                title = title,
                showMoreMenu = false,
                enableThirdPartyOpen = false,
                enableDownload = false
            )
        }
    }
}
