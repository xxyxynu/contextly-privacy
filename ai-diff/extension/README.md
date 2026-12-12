# AI Diff 1.1.0

Catch the changes you never asked for.

AI Diff is a local Chrome Manifest V3 extension. It compares plain text, stores document snapshots in IndexedDB and supports optional capture from three AI sites. The interface is in English. No build, sign-in, remote code, API key or server is required.

## Install / 安装

1. Extract the ZIP to a permanent folder. 解压 ZIP，保留解压后的文件夹。
2. Open `chrome://extensions/` in desktop Chrome 120 or later. 打开扩展程序管理页，启用右上角「开发者模式」。
3. Click **Load unpacked** and select the folder directly containing **manifest.json**. 点击「加载已解压的扩展程序」，选择直接包含 manifest.json 的目录。
4. Pin AI Diff and refresh any open ChatGPT, Claude or Gemini tabs. 固定扩展图标，刷新已经打开的 AI 网站。
5. Click **Quick Compare → Try example → Compare**. The example allows editing only the introduction. It also changes a deposit, extends the delivery period and removes an insurance clause. Nothing enters your library until you save it.

Keep the folder in place. For updates, export a JSON backup, replace the contents of the same folder, then reload the extension. Removing an unpacked extension or loading it from a different path may lose access to the previous profile's data.

## Upgrade from 1.0.0 / 从旧版升级

Export JSON first. Keep the same Chrome profile and extension directory. Replace the files in that directory, click Reload in Chrome’s extensions manager, then refresh the AI tabs. Keep the extension installed. The database schema and backup format are unchanged. If you need to recover data from another profile, use Import JSON once. Import creates copies.

请先备份 JSON，保留原扩展安装路径，覆盖原目录中的文件，在扩展管理页点击重新加载，再刷新 AI 网页。不要卸载旧版。仅在需要恢复时导入 JSON，重复导入会产生副本。

## Review checks in 1.1

- **Compare previous** compares a completed answer with the previous rendered assistant reply in the same page. The first rendered answer has no previous button. Check the pair yourself if the chat mixes tasks or the site unloads earlier messages. No document is selected or saved automatically.
- **Inline review** shows a word diff beneath the answer. Click a change or step through it. Accept keeps the new wording. Reject keeps the old wording. Preview and Copy merge use the current choices. Save merge opens a destination confirmation. Full comparison opens both untouched answers. A combined length above 16,000 UTF-16 code units goes directly to the full workspace. The inline view does not alter the website’s messages.
- **Key details** flags patterns for amounts, percentages, dates, durations, other numbers, email addresses and HTTP(S) or www links. Click a count to inspect changes. The Smart protection switch in Settings is on by default. This is a pattern check. It can miss unfamiliar formats or flag harmless differences. The original Protect text tool still works for exact phrases.
- **Set edit scope** selects one continuous part of the original in Quick Compare or the results. The selection is temporary and resets when the original is replaced or the document changes. Insertions exactly at either end are allowed. A replacement crossing a boundary is outside scope. The check includes whitespace even when the viewer hides it. Disable ignore options to inspect hidden edits.
- **Deleted text** identifies word-level removals with letters or digits and no direct replacement. Moved text may also appear here. The tool does not assess meaning or identify every omitted fact.
- **Review flags** groups overlapping warnings. Locate jumps to a visible edit. Reject flagged starts a merge preview with the selected category’s visible edits rejected. Each decision affects a whole visible edit, which can include nearby changes, especially in Line mode. Review the complete preview before saving or copying. Hidden formatting is not automatically reverted. The HTML report includes review items.
- **History** shows a timeline with latest and final labels, change in character count, and shortcuts to compare adjacent retained versions.

## Workflows

- **Quick Compare** accepts an empty side. Paste the original and revision, then click Compare or press Ctrl/Command + Enter. The example and Clear both replace both input panes. Use Edit texts to return. Temporary input is page state and can be lost on navigation or reload.
- **Save Version** opens a confirmation step. Start a document or explicitly select an existing one. A pair can be saved as two separate snapshots, or save either side alone. Versions are numbered from 1 and deleted numbers are never reused.
- **On an AI site**, wait for a complete answer. Use Save Version to review the captured text and select a destination. Compare saved asks for a saved document, starts from its latest version, and keeps the answer unsaved until confirmed. A page's URL does not decide where the answer belongs. With an empty library, paste an original to compare.
- **Library** searches document titles, shows the most recent platform and update time, and sorts by update, name or count. Select any two versions via the two dropdowns. History lets you edit names and notes, view, copy, delete or mark one final version. **View → Restore as new version** appends a copy. The final marker is independent of the latest version. Copy final in Library copies that snapshot. Deleting the last version leaves an empty document with the next number preserved.
- **Navigation** uses Alt + ↑ / ↓ or the arrow buttons. Changes only retains rows that contain edits. The split panes share a scroll area. Red strikethrough and a minus indicate deletions. Green underline and a plus indicate insertions.
- **Protect text** opens the original. Select text, click Protect selection, then Apply. Protection belongs to that snapshot. It is persisted for saved originals and stays in memory for unsaved originals until saved. Replacing or editing the original input resets its ranges. Exact alignment and order relative to unique words and lines can flag possible moves. Repetition or large rewrites may make moves ambiguous. No semantic conclusions are made.
- **Review & merge** starts with edits accepted. Reject a change to keep the corresponding old text, or accept it again. The preview covers the full result. Copy it or save it as another snapshot. Ignored formatting follows the modified side. For exact control, turn both ignore options off.
- **Selections** on ordinary webpages can be sent through the AI Diff context menu using Set as Original Text or Set as Modified Text. The first selection is held for this browser session. The popup can open or clear it. The second selection opens Quick Compare automatically. Chrome may normalize selection formatting. Paste code directly when indentation matters.
- **Export** in the viewer downloads one side as TXT or Markdown, or a static HTML report for both sides. Markdown preserves literal text, without reconstructing rich formatting. **Settings → Export JSON** saves the entire document library, including notes and source metadata. Import JSON validates the format and restores independent copies with fresh IDs, leaving existing documents intact. Preferences are separate.
- **Settings** changes apply to subsequent workspaces. Each platform can be disabled. Clear all local data has a confirmation step and removes snapshots, metadata, preferences, and pending selections. Previously exported files and the OS clipboard are outside its scope.

## Comparison rules

The locally bundled jsdiff 8.0.4 library compares arrays with a Myers-style algorithm inside a Web Worker. Its BSD license is in `vendor/jsdiff-LICENSE`. Word and character tokenization use Intl.Segmenter with an English locale and Unicode segmentation. Results can vary between browser versions.

- Added and removed words count word-like segments in a separate word diff. Punctuation, whitespace and most emoji do not count as words. A replacement can add one word and remove one.
- Added and removed lines use an independent line diff with terminators attached to the preceding line. Replacing one line counts once on each side. Empty text has zero lines. A final newline can matter.
- Changed sections are contiguous runs of non-equal operations at the selected granularity. They can vary with granularity. Adjacent deletion and insertion operations form one review decision.
- Ignore whitespace skips horizontal space tokens or strips them from line keys. Completely equivalent text after stripping is unchanged. Word boundaries can still affect alignment in mixed edits. Ignore line endings treats CRLF, CR and LF as equivalent and preserves paragraph boundaries. Browser input controls may normalize pasted or edited line endings. The extension preserves raw full-pane clipboard input when available.
- Each diff limits the search to 1,500 token edits to bound the cost of large rewrites. Beyond this limit, it keeps the common prefix and suffix and treats the middle as a replacement. The interface flags grouped counts or edits. Copies and saved snapshots still contain the full text. For detailed review, compare smaller passages.

## Scope and data

Site access is limited to https://chatgpt.com/, https://claude.ai/ and https://gemini.google.com/. The manifest requests storage and selection context menus. Answer capture requires a click. Compare previous reads two replies. No browser history permission, analytics or outbound data service is used. The integrations use visible DOM structure and generation indicators, which can change. Check pasted text and totals before relying on a comparison. Browser session quotas can prevent exceptionally large captures. Content is plain text, so rendered Markdown, code headers, mathematical notation and tables may differ from the site’s source. Use Quick Compare if a site changes.

Read **Privacy-Policy.html** for data handling, and **AI-Diff-v1.1.0-Test-Report.md** for test coverage, environment limits and manual checks.

## Source and developer checks

- `manifest.json`, `background.js`, `integration.js`, `adapters/` handle MV3 routing, session hand-off and site-specific discovery.
- `popup.html`, `popup.js`, `app.html`, `app.js`, `ui.js`, `style.css` implement navigation, review, library and settings.
- `store.js` handles atomic metadata and snapshot updates in two stores. `engine.js` and `worker.js` compute edits and warnings.
- Node 22+ can run `node --test tests/core.cjs tests/audit.cjs` without additional dependencies.
- For browser checks, install Playwright outside the extension folder, expose it on the Node resolution path and install its Chromium browser. Run `node tests/browser.cjs`, `node tests/extra.cjs` and `node tests/review.cjs`. These run real DOM, Web Worker and IndexedDB code on intercepted local fixtures, with test doubles for Chrome APIs and clipboard. CHROME can point to a Chromium executable. SHELL_FLAGS accepts a JSON array of launch flags.
- With full Playwright Chromium available, `node tests/extension.cjs` is a separate native MV3 smoke check using a temporary profile and an intercepted ChatGPT fixture. It requires a build that supports unpacked extensions. It is separate from the simulated browser suites.

- `audit.js` handles pattern checks and scope alignment. `inline.js` implements in-page review. Run `node tests/upgrade.cjs /path/to/unpacked-v1.0.0` to check the previous source in a temporary profile and import its backup.
