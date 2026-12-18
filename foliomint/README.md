# FolioMint · Privacy Policy

Chrome extension · Effective December 18, 2026

FolioMint helps you review OCI practice questions. Local matching does not upload your pages. If you pair the optional OpenAI helper and send a screenshot, the entire visible tab image goes to OpenAI.

## Page access and clicks

Opening the extension grants temporary access to the active tab. It reads the URL and visible text, including question and choice text, to find local reference answers and detect changes. Enabling click mode lets packaged scripts inspect clicked elements and surrounding text on that tab, including after same-origin navigation. It displays hints without selecting or submitting answers. Turn the mode off in the popup or close the tab. FolioMint does not read your browser history database, record keystrokes or keep a click log.

## Optional screenshot processing

Only pressing the screenshot button after a missed match captures the visible area of the active tab. This may include names, grades, IDs or unrelated private content. Use only with permission. With no helper paired, supported Chrome devices can process the image on device using Gemini Nano. Chrome may download a model. FolioMint sends no image to a server in local mode.

When paired, a local Python helper at 127.0.0.1:47821 receives the screenshot and forwards it with analysis instructions to the OpenAI Responses API over HTTPS. A preview and confirmation are required by default. A separate opt-in allows matching quiz layouts to skip that preview for this session after you press the screenshot button. This checks layout, not site identity. Turn it off in settings. Do not send sensitive pages. The helper requests store=false. OpenAI may retain data for security and abuse monitoring under its [API data policies](https://platform.openai.com/docs/guides/your-data).

## Storage and controls

Tab IDs and origins for click mode, a temporary pairing token and the send preference use Chrome session storage. They clear when the browser session ends or the extension is removed. Disconnect in settings to clear pairing and revoke optional localhost access. The helper reads your own OpenAI API key locally and uses it to authenticate with OpenAI. The extension never receives the API key. Stop the helper to clear its running session. Remove any environment variable you configured separately.

Page text, images and results are processed in memory. The extension and helper do not save them to disk or send them to the developer. There is no analytics, advertising, sale of data or model training by the developer. Transfers are limited to providing the requested features. FolioMint follows the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including Limited Use requirements.

## Contact and changes

Questions or data requests can be sent to [nurzat03.10q@gmail.com](mailto:nurzat03.10q@gmail.com). Updates will appear here with a revised effective date.

# 隐私政策

FolioMint · 2026 年 12 月 18 日生效

FolioMint 帮助复习 OCI 练习题。本地匹配不上传网页。配对可选的 OpenAI 助手后，发送截图会将整个标签页可见区域交给 OpenAI 处理。

## 网页与点击

打开插件时，插件临时读取当前标签页的网址和可见文字，包括题干与选项，用来匹配本地答案并检查页面变化。开启点题模式后，插件会读取该标签页中点击的元素及周围文字，同源跳转后可继续生效。插件仅显示提示，不代选或提交，不读取浏览历史数据库，不保存按键或点击记录。可在弹窗中关闭模式或关闭标签页。

## 可选截图

本地匹配失败后，只有点击截图按钮才会截取当前标签页整个可见区域，可能包含姓名、学号、成绩等信息。请仅在获准时使用。未配对时，兼容设备可通过 Gemini Nano 在本机分析。Chrome 可能需要下载模型，本地模式不向服务器发送截图。

配对后，截图与识别指令通过本机 127.0.0.1:47821 的 Python 助手经 HTTPS 发送至 OpenAI Responses API。默认先预览再确认。若主动开启本次会话的自动发送，手动点击截图按钮且页面格式符合条件时会跳过预览。此功能只检查格式，不验证网站身份，可在设置中关闭。请勿发送敏感页面。助手设置 store=false，OpenAI 仍可能依照其 [API 数据政策](https://platform.openai.com/docs/guides/your-data)保留安全监测所需的数据。

## 保存与清除

标签页编号和网站来源、临时配对码及发送偏好仅保存在 Chrome 会话存储中，结束浏览器会话或卸载插件后清除。点击断开可清除配对并撤销本机访问权限。助手在本机读取你自己的 API 密钥，用于向 OpenAI 认证。插件不接收该密钥。停止助手可结束进程会话，自行配置的环境变量需另行移除。

插件和助手在内存中处理网页文字、截图及结果，不将其写入磁盘或传给开发者。开发者不做行为分析、不投放广告、不出售数据、不使用数据训练模型。数据传输仅用于你请求的功能。FolioMint 遵守 Chrome 网上应用店用户数据政策和有限使用要求。

## 联系方式

隐私问题或数据请求请联系 [nurzat03.10q@gmail.com](mailto:nurzat03.10q@gmail.com)。政策更新将公布在本页，并注明生效日期。
