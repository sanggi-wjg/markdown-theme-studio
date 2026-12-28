import org.jetbrains.intellij.platform.gradle.IntelliJPlatformType
import org.jetbrains.intellij.platform.gradle.TestFrameworkType
import org.jetbrains.intellij.platform.gradle.models.ProductRelease

plugins {
    id("org.jetbrains.kotlin.jvm") version "2.2.21"
    id("org.jetbrains.intellij.platform") version "2.20.1"
}

group = "io.github.sanggiwjg"
version = "1.3.1"

repositories {
    mavenCentral()
    intellijPlatform {
        defaultRepositories()
    }
}

dependencies {
    intellijPlatform {
        // 최소 지원 버전(2025.1) 기준으로 컴파일해 상위 버전 호환성을 보장한다
        intellijIdeaCommunity("2025.1")
        bundledPlugin("org.intellij.plugins.markdown")
        // 설정 서비스 방송 테스트(ThemeStudioSettingsTest)가 실제 애플리케이션 메시지 버스를 쓴다 — @TestApplication
        testFramework(TestFrameworkType.Platform)
        testFramework(TestFrameworkType.JUnit5)
    }
    testImplementation(kotlin("test"))
    // IPGP가 주입하는 플랫폼 테스트 실행기가 JUnit4 클래스를 요구한다
    testRuntimeOnly("junit:junit:4.13.2")
}

kotlin {
    jvmToolchain(21)
    compilerOptions {
        // 251 번들 stdlib(2.1)과 언어 수준을 맞춘다
        apiVersion = org.jetbrains.kotlin.gradle.dsl.KotlinVersion.KOTLIN_2_1
        languageVersion = org.jetbrains.kotlin.gradle.dsl.KotlinVersion.KOTLIN_2_1
    }
}

tasks.test {
    useJUnitPlatform()
}

// JCEF 원격 디버깅 포트. 샌드박스 디렉터리는 worktree마다 따로라(.intellijPlatform/) 포트만 다르게 주면
// 여러 worktree의 샌드박스를 동시에 띄울 수 있다 — -PcdpPort=9224 + 하네스는 MTS_CDP_PORT=9224
val cdpPort = providers.gradleProperty("cdpPort").getOrElse("9223")

// CI 정적 렌더 하네스(tools/static-harness)용 — IDE가 서빙하는 것과 같은 바이트(importantify된 CSS,
// LaF 프리루드 붙은 JS)를 서빙 코드 그대로 내보낸다
val exportServedResources by tasks.registering(JavaExec::class) {
    group = "verification"
    description = "Exports served mts.css/mts.js bytes for the static render harness"
    classpath = sourceSets.test.get().runtimeClasspath
    mainClass = "io.github.sanggiwjg.markdownthemestudio.ExportServedResourcesKt"
    val out = layout.buildDirectory.dir("served")
    args(out.get().asFile.path)
    outputs.dir(out)
}

// runIde·runIdeLatest 공용 — 두 샌드박스가 같은 조건으로 뜨게 한다
val sandboxJvmArgs = listOf(
    // 샌드박스 첫 실행 시 EUA/데이터 공유 다이얼로그가 크래시를 유발하므로 건너뛴다
    "-Djb.consents.confirmation.enabled=false",
    "-Djb.privacy.policy.text=<!--999.999-->",
    "-Deap.require.definitive.answers=false",
    // 클린 샌드박스에서 --args로 프로젝트를 열 때 신뢰 다이얼로그가 모달로 막는 것을 스킵
    "-Didea.trust.all.projects=true",
    // preview 렌더링을 CDP로 직접 검증하기 위한 JCEF 원격 디버깅
    "-Dide.browser.jcef.debug.port=$cdpPort",
)

tasks.runIde {
    jvmArgs(sandboxJvmArgs)
}

intellijPlatformTesting {
    runIde {
        // 실사용 최신 IDE 실렌더 검증용 — 2025.1 샌드박스에선 안 보이는 번들 Markdown 변화
        // (GitHub Alert·Compose 렌더러 선택 등)를 확인한다. 같은 디버깅 포트라 runIde와 동시에 띄우려면 -PcdpPort로 바꾼다.
        // -PlatestIdePath=<IDE 설치 경로>를 주면 다운로드 대신 로컬 설치본을 쓴다
        register("runIdeLatest") {
            val latestIdePath = providers.gradleProperty("latestIdePath")
            if (latestIdePath.isPresent) {
                localPath = file(latestIdePath.get())
            } else {
                type = IntelliJPlatformType.IntellijIdea
                version = "2026.2"
            }
            // 기본값이면 runIde(IC-2025.1) 샌드박스 디렉터리를 접미어만 바꿔 공유한다 — 분리
            sandboxDirectory = layout.projectDirectory.dir(".intellijPlatform/sandbox-latest")
            plugins {
                // 통합 IntelliJ IDEA를 라이선스 없이 무료 모드로 고정 — 체험판/로그인 창 방지
                disablePlugin("com.intellij.modules.ultimate")
            }
            task {
                jvmArgs(sandboxJvmArgs)
            }
        }
    }
}

intellijPlatform {
    buildSearchableOptions = false

    pluginConfiguration {
        id = "io.github.sanggiwjg.markdownthemestudio"
        name = "Markdown Theme Studio"
        version = project.version.toString()
        description = """
            <p>Readable themes for the bundled Markdown preview in JetBrains IDEs.
            Markdown Theme Studio restyles the preview with four carefully tuned themes —
            <b>GitHub</b>, <b>Soft</b>, <b>Docs</b> and <b>Reader</b> — and leaves parsing,
            scroll sync and syntax highlighting to the bundled Markdown plugin.</p>
            <ul>
                <li><b>Four themes plus Default</b> — switch from the <b>Aa</b> button at the top-right
                of the preview; Default restores the stock preview styling.</li>
                <li><b>Text size and content width</b> — adjust step by step with the current value shown;
                Reset all brings everything back to the defaults.</li>
                <li><b>Light and dark</b> — follows the IDE theme automatically, or pin Light or Dark.
                Code blocks keep the IDE color scheme, so syntax colors stay readable either way.</li>
                <li><b>Settings follow you</b> — your choices are stored in the IDE, shared by every preview
                and project window, and synced to your other installations by Backup and Sync (UI settings).
                Switch themes from anywhere with Find Action → <b>Switch Markdown Theme</b>.</li>
                <li><b>Works alongside your custom CSS</b> — themes stay consistent even when a project
                already has its own Markdown stylesheet (for example snippets ported from Typora).</li>
                <li><b>Respects inline HTML styles</b> — alignment, borders, spacing, fonts and sizes set inline
                in the document's raw HTML are kept. Text and background colors are kept when both are set
                together; on elements the theme styles, a color or background set alone falls back to the
                theme so text stays readable in dark mode.</li>
                <li><b>Styled end to end</b> — tables (including column alignment), code blocks, task lists and
                math, plus GitHub alerts, front matter and Mermaid diagrams in IDE versions that render them.</li>
                <li><b>Keyboard and screen-reader friendly</b> — open with Enter, move with the arrow keys,
                close with Esc.</li>
                <li><b>Korean line breaking</b> — Korean documents wrap at word boundaries, as do Korean tables
                in mostly English documents; text in other languages keeps the default wrapping.</li>
            </ul>
            <p>Works with the Chromium (JCEF) Markdown preview in IntelliJ-based IDEs 2025.1 and newer.
            The experimental Compose preview renderer is not supported.</p>
        """.trimIndent()

        changeNotes = """
            <h3>1.3.1</h3>
            <ul>
                <li>Clicking a link inside strikethrough text no longer brings up an extra confirmation dialog in recent 2026.2 updates and 2026.3. The IDE treated the theme's dimming as a sign of a hidden link, so strikethrough text that contains a link is now dimmed less</li>
                <li>Inline code follows the text around it in every supported IDE version — bold in headings, bold text and table headers, italic in emphasized text — matching the stock preview in 2026.3.1 and newer. Previously it stayed regular in versions before 2026.3.1. Weight or slant that a project's custom CSS sets directly on inline code or code blocks no longer applies</li>
                <li>The <b>Aa</b> button's accessible name now starts with its visible label, so voice control can find it by what's on screen</li>
            </ul>
            <h3>1.3.0</h3>
            <ul>
                <li>Raw HTML in Markdown keeps the author's layout: alignment (<code>align</code>, <code>text-align</code>), borders (including <code>&lt;table border&gt;</code>), spacing, fonts, font size, line height and similar inline styles and attributes are no longer overridden by the theme. A project's custom CSS that sets the same property with <code>!important</code> still takes precedence, as it does with Default. Documents that use only Markdown syntax are styled as before</li>
                <li>Inline text and background colors are kept when an element sets both and the background is a solid, opaque color. On elements the theme styles (paragraphs, headings, lists, links, tables, quotes, code and so on), a color or background set on its own follows the theme so text stays readable in dark mode — previously a background set alone on paragraphs, headings or list items was kept and could hide the text in dark mode; it is now replaced in both light and dark</li>
                <li>Inside an element whose colors are kept this way, headings, links, quotes, table headers and GitHub alert text (2026.2 and newer) take on its text color (links are underlined), inline code and keyboard keys get a matching tint, and table header fills and zebra stripes are removed, so they no longer turn hard to read on the author's background. Code blocks and highlighted text keep the theme colors</li>
                <li>Korean tables in mostly English documents wrap at word boundaries again instead of collapsing into narrow vertical strips (regression in 1.2.0)</li>
            </ul>
            <h3>1.2.0</h3>
            <ul>
                <li>Settings now live in the IDE: theme, appearance, text size and width are shared by every preview and project window, survive restarts, and sync with Backup and Sync. Choices saved by earlier versions are imported the first time you open a preview after updating; if one doesn't come across, set it once more</li>
                <li>New Find Action command: <b>Switch Markdown Theme</b></li>
                <li>Redesigned switcher: the <b>Aa</b> button opens a settings panel with theme swatches, text size and width controls showing the current value, Appearance, and Reset all — works with the keyboard and is labeled for screen readers</li>
                <li>The content column now matches each theme's intended width (GitHub 860, Soft 760, Docs 820, Reader 640px) in every project — previously it was 64px wider unless the project's custom CSS happened to change it</li>
                <li>A project's custom Markdown CSS (for example Typora snippets) no longer overrides theme line height, list spacing, bold weight, inline code borders and similar details</li>
                <li>Tables: header cells now follow column alignment (<code>:---:</code>, <code>---:</code>)</li>
                <li>Strikethrough text is now slightly dimmed as designed (previously only raw HTML &lt;del&gt; was)</li>
                <li>Mermaid diagrams: labels no longer get extra paragraph spacing that made nodes taller and shifted their text, and wrapped Korean labels no longer leave a blank line</li>
                <li>Korean documents are detected automatically: body text now wraps at word boundaries as table cells already did, and the page is marked as Korean for screen readers</li>
                <li>Long block math formulas scroll on their own instead of widening the whole page</li>
                <li>Front matter stays readable when Light is forced in a dark IDE</li>
                <li>2026.1 and newer: run icons inside inline code are hidden</li>
                <li>2026.2 and newer: GitHub alerts get per-type colors and task-list checkboxes use the theme color again; 2026.3: front matter tables are styled as a quiet metadata block</li>
                <li>No upper IDE version limit — new IDE releases can install the plugin without waiting for an update</li>
            </ul>
            <h3>1.1.2</h3>
            <ul>
                <li>Emoji with a text fallback (⚠️ and similar) now render in color instead of monochrome on macOS</li>
                <li>Docs theme: table borders fit the table instead of stretching across the page</li>
                <li>Dark appearance: unchecked task-list boxes render dark instead of a light filled square</li>
                <li>Reader theme: Korean headings use a Gothic fallback instead of Apple Myungjo, quotes use the body font, and justified text is gone</li>
                <li>Tables: short code tokens (String, Boolean, …) no longer break mid-word in wide tables</li>
                <li>Theme switcher stays readable at rest; code block scrollbars are thinner</li>
            </ul>
            <h3>1.1.1</h3>
            <ul>
                <li>Highlighted text and keyboard keys (mark/kbd) now get themed styling — readable in dark mode and resistant to custom CSS overrides</li>
                <li>Task list checkboxes follow the theme accent color for better dark-mode visibility</li>
            </ul>
            <h3>1.1.0</h3>
            <ul>
                <li>Code blocks now follow the IDE color scheme even when the appearance is manually overridden — syntax tokens stay readable in every combination</li>
                <li>Brighter light-mode code backgrounds tuned for syntax token contrast (Soft, Docs, Reader)</li>
                <li>Stable table column widths for Korean text — columns no longer collapse into vertical strips; long identifiers and URLs wrap instead of hogging width</li>
                <li>Content width adjustment (W- / W+) in the switcher, remembered like font size</li>
            </ul>
            <h3>1.0.0</h3>
            <ul>
                <li>Initial release</li>
                <li>Four preview themes: GitHub, Soft, Docs, Reader — plus Default to keep the stock preview styling</li>
                <li>Floating theme switcher in the preview panel (collapses to a dot while scrolling)</li>
                <li>Font size adjustment (A- / A+)</li>
                <li>Light/dark follows the IDE theme, with a manual override (auto/light/dark)</li>
                <li>Theme, appearance and font size choices are remembered</li>
            </ul>
        """.trimIndent()

        vendor {
            name = "sanggi-wjg"
            url = "https://github.com/sanggi-wjg/markdown-theme-studio"
        }

        ideaVersion {
            sinceBuild = "251"
            // untilBuild는 두지 않는다(오픈엔드) — IDE는 until-build를 지켜서 상한이 있으면 새
            // 메이저 출시일에 설치·업데이트가 막힌다. JetBrains 공식 권장이기도 하다.
            // 플랫폼 API 표면이 확장점 1개라 깨질 위험이 작고, 깨지면 주간 compat 워크플로
            // (최신 릴리즈·EAP Verifier + 번들 Markdown 계약 감시)가 사용자보다 먼저 알린다
        }
    }

    pluginVerification {
        ides {
            if (providers.gradleProperty("verifyIdes").orNull == "latest") {
                // 주간 조기경보: 사용자가 실제로 쓰는 IDE 종류별 최신 릴리즈 1개 + 최신 EAP 1개.
                // latest{}는 타입별 최신만 남긴다 — select{sinceBuild}는 메이저마다 누적돼 계속 늘어난다
                listOf(ProductRelease.Channel.RELEASE, ProductRelease.Channel.EAP).forEach { channel ->
                    latest {
                        types = listOf(
                            IntelliJPlatformType.IntellijIdea,
                            IntelliJPlatformType.WebStorm,
                            IntelliJPlatformType.PyCharm,
                        )
                        channels = listOf(channel)
                    }
                }
            } else {
                // 릴리즈 게이트: 지원 범위 전체(2025.1~최신) 메이저별 최신 빌드
                recommended()
            }
        }
    }
}
