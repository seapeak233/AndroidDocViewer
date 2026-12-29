# AndroidDocViewer

[简体中文](README.md) · English · [JitPack](https://jitpack.io/#seapeak233/AndroidDocViewer)

Offline document previews for Android 8.0 and later. Launch an Activity with a toolbar or embed the reader in a Fragment, Android View, or Jetpack Compose screen. **Choose one of the two 1.0.0 artifacts.**

| PDF | Word | PowerPoint · Compose | Excel · Compose | Markdown |
| --- | --- | --- | --- | --- |
| ![PDF](static/pdf_shot.png) | ![Word](static/word_shot.png) | ![PPTX](static/ppt_shot.png) | ![XLS](static/excel_shot.png) | ![Markdown](static/markdown_shot.png) |

## Installation

Add JitPack to your project's `settings.gradle.kts`. The coordinates below correspond to the `1.0.0` tag. Before the tag is published, use a [local build](#local-build).

```kotlin
dependencyResolutionManagement {
    repositories {
        google()
        mavenCentral()
        maven { url = uri("https://jitpack.io") }
    }
}
```

Choose one dependency in the app's `build.gradle.kts`.

**Activity, Fragment, or View** projects can use the core artifact without adding Compose dependencies.

```kotlin
implementation("com.github.seapeak233.AndroidDocViewer:docviewer:1.0.0")
```

**Jetpack Compose** projects can use this artifact alone. It includes the core library transitively and exposes all three Android entry points.

```kotlin
implementation("com.github.seapeak233.AndroidDocViewer:docviewer-compose:1.0.0")
```

The minimum SDK is 26. Keep Android System WebView up to date. The sample uses compileSdk 36, Java 17, and Kotlin 2.2.10. For Compose, enable the Compose compiler plugin and `buildFeatures.compose` in your app.

## Quick start

Copy [sample.pdf](app/src/main/assets/sample.pdf) into your app's `src/main/assets/` or use your own document.

```kotlin
import com.seapeak.docviewer.DocViewerActivity
import com.seapeak.docviewer.config.DocConfig
import com.seapeak.docviewer.config.DocType

val config = DocConfig.fromAssets("sample.pdf", DocType.PDF)
DocViewerActivity.start(context, config, "Report")
```

For a file your app can read, pass its absolute path.

```kotlin
DocViewerActivity.startWithFile(context, file.absolutePath, "Monthly report")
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

Give the reader bounded width and height. Recomposition with an equal configuration preserves the reading position. Changing the configuration loads the new document. Leaving composition releases the WebView. The host supplies the screen title and navigation. See [ComposePreviewActivity](app/src/main/java/com/seapeak/example/ComposePreviewActivity.kt).

### Fragment and View

```kotlin
import com.seapeak.docviewer.DocViewerFragment

supportFragmentManager.beginTransaction()
    .replace(R.id.container, DocViewerFragment.newInstance(config))
    .commit()
```

You can also declare `com.seapeak.docviewer.DocViewerView` in XML or create an instance directly.

```kotlin
import com.seapeak.docviewer.DocViewerView

val viewer = DocViewerView(context)
container.addView(viewer)
viewer.load(config)
```

Call `viewer.release()` when permanently removing a standalone View. The Fragment and Compose wrappers handle this automatically.

### System document picker

Some `content://` URIs end in a numeric ID. Use the display name to select the renderer and read the URI directly. The following example belongs in an Activity.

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

// Inside the button click listener
// picker.launch(arrayOf("*/*"))
```

See [MainActivity](app/src/main/java/com/seapeak/example/MainActivity.kt) for error handling and switching between the two entry points. Persist the URI grant in your app if you need access after a restart. If the extension is unknown, the detection helpers return `null`. To specify the format explicitly, use `DocConfig(uri.toString(), DocType.WORD, "report.doc")`.

### Activity toolbar

```kotlin
import com.seapeak.docviewer.config.DocPageConfig

val page = DocPageConfig.createLightTheme(config, "Internal documents").copy(
    showMoreMenu = false,
    enableThirdPartyOpen = false,
    enableDownload = false
)
DocViewerActivity.start(context, page)
```

[DocPageConfig](docviewer/src/main/java/com/seapeak/docviewer/config/DocPageConfig.kt) provides `createDefault`, `createSimple`, `createLightTheme`, and `createDarkTheme`. Configure status bar, toolbar, text and icon colors, the back button, and menu actions. Themes apply to the native screen. Hiding menu actions leaves text selection and copying available.

By default users can open the document in another app or save a copy. Sharing a file or asset creates a read-only share in the app cache. Public downloads use the Downloads collection on Android 10+ and a system save dialog on Android 8–9. Set `downloadToPublicDir = false` to save to the app-specific downloads directory.

## Formats and limitations

| Format | Extensions | Reader features |
| --- | --- | --- |
| PDF | pdf | Continuous scrolling, page navigation, zoom, selectable text layer |
| Word | doc, docx | Fit to width, tables, pictures, segmented rendering for long documents |
| PowerPoint | ppt, pptx | Slide navigation and zoom |
| Excel | xls, xlsx | Sheet switching, sticky headers, merged cells, pinch to resize text |
| Rich text | rtf | Text styling, images, adjustable font size |
| Markdown | md, markdown, mdown, mkd, mkdn, mdx | Tables, code blocks, quotes, adjustable font size |
| Text and code | txt, log, csv, json, xml, html, kt, py and more | UTF-8, BOM-marked UTF-16, GBK fallback. Code displays as plain text |

- PDF, DOCX, XLSX, and PPTX can prompt for an opening password locally. The four [protected samples](app/src/main/assets) use `demo123`. Support depends on the encryption format.
- The reader renders nearby pages, rows, or text blocks on demand. Binary documents still load in full. Very large files, complex tables, and image-heavy documents may use substantial memory. Word page numbers may identify sections. Long Markdown structures may split across blocks.
- Previews are read-only. OCR, editing, formula recalculation, and slide animations are unavailable. Layout and fonts can differ from desktop applications. See [DocType](docviewer/src/main/java/com/seapeak/docviewer/config/DocConfig.kt) for the full list of extensions.

## Migrating from 0.3.x

1. Replace the old single JitPack coordinate with one of the modules above. Existing calls to `DocViewerActivity.startWithFile`, `start`, and `DocViewerFragment.newInstance` still work.
2. Add `RTF` to exhaustive `when` expressions over `DocType`. Supply the original file name for extensionless cache entries so the viewer can distinguish DOC and PPT from DOCX and PPTX.
3. The library no longer includes `PermissionHelper` or declares broad storage, media, or network permissions. Provide an accessible file or a granted URI. Declare permissions needed by unrelated app features in your own manifest.

## Local build

The project uses Gradle 9.3.1, AGP 9.1.0, and built-in Kotlin. Install JDK 17 or later and Android SDK 36, then run these commands from the repository root.

```sh
./gradlew :app:assembleDebug testDebugUnitTest lintDebug
./gradlew :docviewer:publishToMavenLocal :docviewer-compose:publishToMavenLocal
```

For local testing, add `mavenLocal()` to the consuming project's repositories and use the 1.0.0 coordinates above. Within this repository choose `implementation(project(":docviewer"))` or `implementation(project(":docviewer-compose"))`. Run the sample app to switch between both entry points. With a test device connected, run `./gradlew :app:connectedDebugAndroidTest`.

The [frontend](frontend) adapts the renderers from [fl_doc_viewer](https://github.com/seapeak233/fl_doc_viewer/tree/a431aa3/frontend). Android WebView loads the [bundled assets](docviewer/src/main/assets/docviewer) and the current document through a restricted local origin. External navigation, network loads, and direct WebView access to file and content URIs are disabled. No HTTP server, Flutter adapter, JavaScript interface, or runtime script injection is required.

Android builds use the checked-in bundles. To change the frontend, use Node.js 24, rebuild, and commit the output. The first install requires access to npm and the SheetJS distribution site.

```sh
cd frontend
npm ci
npm run build
CHROME_EXECUTABLE="/path/to/chrome-or-edge" npm test
```

## License

Project code is licensed under [Apache-2.0](LICENSE). The library includes [third-party notices](docviewer/src/main/assets/docviewer/THIRD_PARTY_NOTICES.txt) for PDF.js, SheetJS, docx-preview, rtf.js, markdown-it, and other components. The project uses the [pptx-preview npm package](https://www.npmjs.com/package/pptx-preview/v/1.0.7). Preserve the notices and check the [upstream licensing terms](https://github.com/501351981/pptx-preview/blob/main/LICENSE) when redistributing.
