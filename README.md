# AndroidDocViewer

简体中文 · [English](README_EN.md) · [JitPack](https://jitpack.io/#seapeak233/AndroidDocViewer)

Android 8.0+ 的离线文档预览库。可以直接启动带工具栏的 Activity，也可以把阅读器嵌入 Fragment、普通 View 或 Jetpack Compose。**1.0.0 提供两个依赖，选一个即可。**

| PDF | Word | PowerPoint · Compose | Excel · Compose | Markdown |
| --- | --- | --- | --- | --- |
| ![PDF](static/pdf_shot.png) | ![Word](static/word_shot.png) | ![PPTX](static/ppt_shot.png) | ![XLS](static/excel_shot.png) | ![Markdown](static/markdown_shot.png) |

## 安装

在项目的 `settings.gradle.kts` 中配置仓库。以下坐标对应 JitPack 上的 `1.0.0` 标签，标签发布前可使用[本地构建](#本地构建)。

```kotlin
dependencyResolutionManagement {
    repositories {
        google()
        mavenCentral()
        maven { url = uri("https://jitpack.io") }
    }
}
```

在应用的 `build.gradle.kts` 中选择一种方式。

**Activity、Fragment 或 View** 只需要核心库，不会引入 Compose。

```kotlin
implementation("com.github.seapeak233.AndroidDocViewer:docviewer:1.0.0")
```

**Jetpack Compose** 项目引入下面这一项。它会传递引入核心库，也能使用 Activity、Fragment 和 View。

```kotlin
implementation("com.github.seapeak233.AndroidDocViewer:docviewer-compose:1.0.0")
```

最低 Android API 26。建议更新 Android System WebView。示例使用 compileSdk 36、Java 17 和 Kotlin 2.2.10。Compose 示例还启用了 Compose 编译插件与 `buildFeatures.compose`。

## 快速开始

把示例 [sample.pdf](app/src/main/assets/sample.pdf) 放到应用的 `src/main/assets/`，或换成自己的文件。

```kotlin
import com.seapeak.docviewer.DocViewerActivity
import com.seapeak.docviewer.config.DocConfig
import com.seapeak.docviewer.config.DocType

val config = DocConfig.fromAssets("sample.pdf", DocType.PDF)
DocViewerActivity.start(context, config, "阅读报告")
```

已有应用可读的本地文件时，可以直接传绝对路径。

```kotlin
DocViewerActivity.startWithFile(context, file.absolutePath, "月度报表")
```

### Jetpack Compose

```kotlin
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import com.seapeak.docviewer.compose.DocViewer
import com.seapeak.docviewer.config.DocConfig

@Composable
fun Preview(config: DocConfig) {
    DocViewer(config = config, modifier = Modifier.fillMaxSize())
}
```

请给阅读器分配有限的宽高。相同配置重组会保留阅读位置，配置变化时切换文档，离开组合时自动释放 WebView。组件只显示阅读器，页面标题和返回操作可由宿主提供。参见 [ComposePreviewActivity](app/src/main/java/com/seapeak/example/ComposePreviewActivity.kt)。

### Fragment 和普通 View

```kotlin
import com.seapeak.docviewer.DocViewerFragment

supportFragmentManager.beginTransaction()
    .replace(R.id.container, DocViewerFragment.newInstance(config))
    .commit()
```

也可以在 XML 中添加 `com.seapeak.docviewer.DocViewerView`，或直接创建实例。

```kotlin
import com.seapeak.docviewer.DocViewerView

val viewer = DocViewerView(context)
container.addView(viewer)
viewer.load(config)
```

直接使用 View 时，在永久移除它时调用 `viewer.release()`。Fragment 与 Compose 会自行释放。

### 系统文件选择器

`content://` 地址可能只有数字 ID。使用系统返回的显示名判断格式，避免把整个文件复制到缓存。以下代码放在 Activity 中。

```kotlin
private val picker = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
    if (uri == null) return@registerForActivityResult
    lifecycleScope.launch {
        val config = withContext(Dispatchers.IO) {
            contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
                ?.use { if (it.moveToFirst()) DocConfig.fromUri(uri, it.getString(0)) else null }
        } ?: return@launch
        DocViewerActivity.start(this@MainActivity, config, config.fileName)
    }
}

// 在按钮点击事件中调用
// picker.launch(arrayOf("*/*"))
```

完整的选择、错误处理和两种入口切换见 [MainActivity](app/src/main/java/com/seapeak/example/MainActivity.kt)。跨重启再次读取时，宿主需保留系统授予的 URI 访问权限。扩展名无法识别时，工厂方法返回 `null`。已知真实格式时可以传 `DocConfig(uri.toString(), DocType.WORD, "report.doc")`。

### Activity 工具栏

```kotlin
import com.seapeak.docviewer.config.DocPageConfig

val page = DocPageConfig.createLightTheme(config, "内部资料").copy(
    showMoreMenu = false,
    enableThirdPartyOpen = false,
    enableDownload = false
)
DocViewerActivity.start(context, page)
```

[DocPageConfig](docviewer/src/main/java/com/seapeak/docviewer/config/DocPageConfig.kt) 提供 `createDefault`、`createSimple`、`createLightTheme` 和 `createDarkTheme`。可以设置状态栏与工具栏颜色、文字和图标颜色、返回按钮以及更多菜单。主题只影响原生页面。隐藏菜单不会禁止正文选字复制。

默认允许用其他应用打开和保存副本。分享文件或 assets 时会在应用缓存中生成只读分享副本。默认保存到公共下载目录，Android 8–9 由系统弹窗选择位置。设置 `downloadToPublicDir = false` 可保存到应用专属下载目录。

## 格式与限制

| 格式 | 扩展名 | 阅读功能 |
| --- | --- | --- |
| PDF | pdf | 连续滚动、跳页、缩放、可选文字层 |
| Word | doc、docx | 按宽度排版、表格、图片、长文档分段显示 |
| PowerPoint | ppt、pptx | 按页浏览、缩放和跳转 |
| Excel | xls、xlsx | 工作表切换、固定表头、合并单元格、双指调整字号 |
| 富文本 | rtf | 字体样式、图片、字号调整 |
| Markdown | md、markdown、mdown、mkd、mkdn、mdx | 表格、代码块、引用、字号调整 |
| 文本与代码 | txt、log、csv、json、xml、html、kt、py 等 | 自动识别 UTF-8、带 BOM 的 UTF-16 和 GBK 回退。代码按纯文本显示 |

- PDF、DOCX、XLSX、PPTX 支持在本地输入打开密码。四份 [protected 样例](app/src/main/assets) 的密码均为 `demo123`。实际支持范围取决于文件的加密方式。
- 阅读器按需绘制邻近页面、行或文本块。二进制文档仍需载入完整数据，超大文件、复杂表格和密集图片可能消耗较多内存。Word 的页码可能代表分段，超长 Markdown 结构可能跨块断开。
- 只读预览不提供 OCR、编辑、公式重算或幻灯片动画。排版和字体可能与桌面软件不同。完整扩展名见 [DocType](docviewer/src/main/java/com/seapeak/docviewer/config/DocConfig.kt)。

## 从 0.3.x 升级

1. 将旧的单一 JitPack 坐标替换为上述模块之一。原有 `DocViewerActivity.startWithFile`、`start` 和 `DocViewerFragment.newInstance` 仍可用。
2. `DocType` 新增 `RTF`，使用穷举 `when` 的调用方需要补充分支。旧版 DOC、PPT 和新版 DOCX、PPTX 用文件名区分，缓存文件没有扩展名时请传原始文件名。
3. 移除旧的 `PermissionHelper` 和全盘、媒体、网络权限声明。应用需提供可读文件或已授权 URI。原来依赖库清单合并权限的其他业务需自行声明所需权限。

## 本地构建

仓库使用 Gradle 9.3.1、AGP 9.1.0 和内置 Kotlin。安装 JDK 17 及以上版本和 Android SDK 36 后，从项目根目录执行。

```sh
./gradlew :app:assembleDebug testDebugUnitTest lintDebug
./gradlew :docviewer:publishToMavenLocal :docviewer-compose:publishToMavenLocal
```

本地验证时，在使用方的仓库列表中添加 `mavenLocal()`，使用上面的 1.0.0 坐标。同一工程内可直接选择 `implementation(project(":docviewer"))` 或 `implementation(project(":docviewer-compose"))`。运行示例应用即可切换两种入口。连接测试设备后可执行 `./gradlew :app:connectedDebugAndroidTest`。

[前端源码](frontend) 改编自 [fl_doc_viewer](https://github.com/seapeak233/fl_doc_viewer/tree/a431aa3/frontend)。随库提供的 [预构建资源](docviewer/src/main/assets/docviewer) 由 Android WebView 直接加载。仅允许访问指定资源和当前文档，禁用外部导航、网络加载及 WebView 的文件和内容 URI 访问。无需本地 HTTP 服务、Flutter 适配器、JavaScript 接口或运行时脚本注入。

普通 Android 构建无需 Node.js。修改前端后用 Node.js 24 重新打包并提交产物。首次安装依赖需访问 npm 和 SheetJS 分发站。

```sh
cd frontend
npm ci
npm run build
CHROME_EXECUTABLE="/path/to/chrome-or-edge" npm test
```

## 许可

项目代码采用 [Apache-2.0](LICENSE)。PDF.js、SheetJS、docx-preview、rtf.js、markdown-it 等组件的[第三方声明](docviewer/src/main/assets/docviewer/THIRD_PARTY_NOTICES.txt) 随库分发。项目使用 [pptx-preview 的 npm 包](https://www.npmjs.com/package/pptx-preview/v/1.0.7)，再分发时请保留声明并查看[上游授权说明](https://github.com/501351981/pptx-preview/blob/main/LICENSE)。
