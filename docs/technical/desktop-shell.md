# Choice of the desktop application technology

Topics 1 and 2 of the [technical plan](README.md).

**Decision (T3, T4): web technology, in Electron, with TypeScript.** Retained priority: reaching quickly a high-quality rich editor, thanks to the mature components of the web ecosystem. Native Rust was compared and discarded, mainly because of the rich editor effort. The comparison prototype proposed below is therefore no longer needed.

A first version of this document assumed that a web interface was a given, without comparing with a native application: the author's objection was justified, and the comparison below was added before deciding.

## Framework

- Platforms targeted from the start: **Linux, Windows, macOS** (T1).
- No imposed technology preference (T2).

## Functional needs that weigh on this choice

| Need | Why it is decisive |
|---|---|
| Keyboard-driven rich text editor: mixed styles, footnotes, markers and margin notes, justified text, hyphenation, typography per language (D69 to D77, D82) | This is the hardest part of the software |
| **Identical** text rendering on the three systems | Fine typography, faithful export |
| Playback of embedded images, sounds and videos (D41, D48) | Reliable playback on the three systems |
| Link map with hundreds of sheets (D60) | Interactive, fluid drawing |
| Local files, .docx import and export, text comparison (D14, D93, D94) | Libraries available in the chosen language |
| Long writing sessions | Stability, lightness, updates |

## Three families of options

### A. Web interface in Electron

Embeds Chromium and Node.js: identical rendering everywhere, a single language (TypeScript). Heavier application. Many ready-made components for rich editing (for example ProseMirror: document schema, custom node views, decorations, keyboard shortcuts, JSON serialisation, according to its documentation).

### B. Web interface in Tauri

Uses the system webview (WebView2 on Windows, WKWebView on macOS, webkitgtk on Linux) and a Rust core. Light application, but two different rendering engines, hence platform differences to handle, and two languages.

### C. Native Rust application

A native UI library (Slint, iced, egui, etc.), without a browser. According to the documentation consulted:
- **iced**: the provided multi-line editing widget is plain text; rich text (coloured spans, bold) exists for display only, not for editing.
- **Slint**: the text editing area applies a single style to the whole text (size, family, italic), with line wrapping and alignment; no mixed styles in editing.
- Consequence: WYON's rich editor (mixed styles, margin notes, justification, hyphenation, cursors and selections, input methods, undo, accessibility) would have to be **built almost entirely from scratch**. It is not impossible, but it is a major effort.
- Real advantages: light and fast application, a single binary, a single language (Rust) for everything, **controlled rendering identical on the three systems** (the library draws it itself), no dependency on a browser.
- Limits to examine: video and sound playback, link map (to be drawn by hand), internationalisation, fewer ecosystem components.

(The .docx reading and writing libraries were not compared: to be checked for each option.)

## Comparison

| Criterion | A. Electron | B. Tauri | C. Native Rust |
|---|---|---|---|
| Rich editor | Mature components | Mature components | To be built |
| Identical rendering on 3 systems | Yes | Not guaranteed | Yes |
| Size and memory | High | Low | Low |
| Languages | 1 | 2 | 1 |
| Media | Handled by the browser | Depends on the webview | To be assembled |
| Link map | Web libraries | Web libraries | To be built |
| Time to a first usable product | Short | Short | Long |
| Control and long-term durability | Depends on a shifting web ecosystem | Same | Strong |

## What separates them, on the author's side

The choice depends on a priority that only the author can set:
- **Reaching quickly a high-quality rich editor**: option A (or B).
- **Control, lightness, durability, pleasure of coding in Rust**, at the price of a rich editor effort: option C.

## Method proposed to decide (not retained)

A **time-limited prototype of the hardest part**: the editor (justified text with hyphenation, footnotes, margin markers, keyboard shortcuts), built with the two most plausible approaches. Judge on evidence before committing. Nothing to develop as long as the author has not validated this approach.

## Common safeguard

Whatever the option, the **business logic** (file reading, comparison, Word import and export, consistency check) is separated from the interface, so that the interface can be changed later without rewriting everything.
