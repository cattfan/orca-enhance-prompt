<h1 align="center">
  <img src="../../assets/icon.png" alt="Enhance Prompt" width="64" valign="middle" /> Enhance Prompt
</h1>

<p align="center">
  <a href="https://github.com/cattfan/orca-enhance-prompt/releases"><img src="https://img.shields.io/github/v/release/cattfan/orca-enhance-prompt?style=flat&amp;label=release&amp;color=08C" alt="Bản phát hành mới nhất" /></a>
  <a href="https://orca.dev/plugins/cattfan/orca-enhance-prompt"><img src="https://img.shields.io/badge/Orca-plugin-4493F8?style=flat" alt="Plugin Orca" /></a>
  <img src="https://img.shields.io/badge/license-MIT-08C?style=flat" alt="Giấy phép MIT" />
  <img src="https://img.shields.io/badge/macOS%20%7C%20Windows%20%7C%20Linux-4493F8?style=flat-square" alt="Hỗ trợ macOS, Windows và Linux" />
</p>

<p align="center">
  <sub><a href="../../README.md">English</a> · <a href="README.zh-CN.md">中文</a></sub>
</p>

<p align="center">
  <strong>Ý tưởng thô vào, prompt hiểu dự án ra.</strong><br/>
  Plugin cho <a href="https://github.com/stablyai/orca">Orca</a>: viết lại yêu cầu của bạn thành một prompt rõ ràng, dựa trên file, luật và lệnh thật trong repo, rồi gửi thẳng tới Claude Code, Codex hay bất kỳ terminal agent nào.
</p>

<h3 align="center"><a href="#cài-đặt"><ins>Cài Enhance Prompt</ins></a></h3>

<p align="center"><sub>Có gì chưa ổn, hay có ý tưởng? <a href="#góp-ý-và-báo-lỗi">Hãy cho biết</a>: mỗi góp ý đều góp phần làm nên bản tiếp theo.</sub></p>

<p align="center">
  <img src="../../assets/cover.jpg" alt="Panel Enhance Prompt biến “login page is broken on mobile” thành prompt sửa lỗi có cấu trúc, nêu rõ file và lệnh test" width="960" />
</p>

## Tính năng

<table>
<tr>
<td width="50%" valign="middle">

### Cải thiện và gửi

Gõ một câu mô tả việc cần làm. Enhance viết lại thành prompt có mục tiêu, yêu cầu và tiêu chí "xong khi nào", rồi gửi vào terminal agent bạn chọn, không tự nhấn Enter nếu bạn chưa muốn.

[Hướng dẫn →](../getting-started.md)

</td>
<td width="50%">
  <img src="../assets/readme-features/enhance-and-send.jpg" alt="Một yêu cầu một dòng và prompt đã cải thiện từ nó, cùng terminal để gửi tới" width="100%" />
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### Hiểu đúng repo của bạn

Năm mức ngữ cảnh, từ chỉ prompt tới luật agent, stack, thay đổi git và đoạn code khớp với yêu cầu: hàm liên quan, dàn ý phần còn lại của file, và test của nó. Xem từng mục đã gửi và bỏ tick mục không muốn.

[Hướng dẫn →](../context-levels.md)

</td>
<td width="50%">
  <img src="../assets/readme-features/project-context.jpg" alt="Phần tùy chọn: kiểu, mức ngữ cảnh, ngôn ngữ đầu ra và cấu trúc, rồi từng mục ngữ cảnh được gửi, từ workspace và AGENTS.md tới thay đổi git và hai file liên quan" width="100%" />
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### Dùng gói subscription

Claude Code, Codex, Gemini CLI, Antigravity CLI và OMP trên máy được tự phát hiện, bấm một lần là thêm; các agent khác mà Orca chạy được cũng được tìm thấy và thiết lập như một Custom CLI. Enhance chạy chúng một lần trên chính gói bạn đang trả tiền, không cần API key.

[Hướng dẫn →](../models.md#subscription-clis)

</td>
<td width="50%">
  <img src="../assets/readme-features/subscription.jpg" alt="Tab Model: Claude Code dùng gói đăng ký của bạn, một key OpenAI, và Codex tìm thấy trên máy, thêm vào không cần API key" width="100%" />
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### Mọi model, có fallback

OpenAI, Anthropic, OpenRouter, Gemini, Groq, DeepSeek, Mistral, Ollama, LM Studio hoặc endpoint tương thích OpenAI. Danh sách model tự cập nhật. Model này lỗi thì model kế tiếp trả lời.

[Hướng dẫn →](../models.md)

</td>
<td width="50%">
  <img src="../assets/readme-features/models-fallback.jpg" alt="Một kết quả ở giao diện tối, đã chuyển sang model kế tiếp sau khi model đầu bị lỗi" width="100%" />
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### English, Tiếng Việt, 中文, 繁體中文, Español

Panel theo ngôn ngữ của Orca hoặc theo lựa chọn của bạn. Prompt đầu ra có thể cùng ngôn ngữ với yêu cầu, hoặc tiếng Anh, Việt, Trung, chọn riêng cho từng lần.

[Hướng dẫn →](../settings.md#language)

</td>
<td width="50%">
  <img src="../assets/readme-features/languages.jpg" alt="Panel tiếng Việt cạnh tab lịch sử tiếng Trung" width="100%" />
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### Lịch sử

Mọi prompt đã cải thiện đều được lưu kèm kiểu và model. Tìm kiếm, mở lại hoặc sao chép.

[Hướng dẫn →](../getting-started.md#5-reuse-from-history)

</td>
<td width="50%">
  <img src="../assets/readme-features/history.jpg" alt="Tab Lịch sử với năm prompt đã dùng" width="100%" />
</td>
</tr>
</table>

**Ngoài ra:**

- **[Một phím tắt ngay trong ô nhập của agent](../user-guide.md#in-the-agents-own-input-one-shortcut)**: cứ gõ trong Claude Code, Codex, Antigravity, OpenCode hay OMP như thường, rồi nhấn `Ctrl+Shift+L` (`⌘⇧L`): prompt đã cải thiện thay vào chỗ chữ của bạn để bạn đọc rồi tự gửi. Nhấn lần nữa để lấy lại chữ của mình.
- **[Tệp và ảnh chụp màn hình](../user-guide.md#2-attach-files-and-screenshots)**: dán ảnh, kéo-thả hoặc đính kèm tệp; model xem được ảnh sẽ dùng ảnh, tệp chữ vào ngữ cảnh (tệp dài chỉ lấy phần đầu và phần cuối), và prompt ghi đường dẫn từng tệp cho agent.
- **[Quy tắc và cấu trúc prompt](../rules-and-fixes.md)**: quy tắc cho dự án đang mở, và các mục bạn muốn prompt được viết theo (sửa được cả cấu trúc có sẵn).
- **[Skill và lệnh](../user-guide.md#skills-and-commands)**: lệnh slash, skill và subagent của dự án trong một danh sách, hoặc gõ `/`; lệnh bạn chọn được giữ nguyên ở đầu prompt đã cải thiện. Hàng chế độ nhanh dưới ô prompt chọn kiểu bằng một lần bấm.
- **[Có gì mới](../user-guide.md#8-whats-new)**: bấm số phiên bản trong panel để xem ghi chú bản này và toàn bộ nhật ký thay đổi.
- **[Tự cải thiện](../auto-enhance.md)**: viết lại prompt mà chính Orca gửi cho agent (khi launch, task, orchestration), bằng luật của bạn hoặc một model nhanh.
- **[Prompt theo từng agent](../context-levels.md#agent-aware-prompts)**: định dạng hợp với Claude Code, Codex, Gemini CLI hay Aider.
- **[Chín kiểu prompt](../getting-started.md#styles)**: Cân bằng, Ngắn gọn, Đặc tả chi tiết, Sửa lỗi, Tính năng mới, Refactor, Review code, Lập kế hoạch trước, Chỉ hướng dẫn riêng.
- **[Xem ngữ cảnh](../context-levels.md#see-what-is-sent)**: phần tùy chọn liệt kê những gì sẽ được gửi, trước khi gọi bất kỳ model nào.
- **[Làm một lần](../user-guide.md#in-one-go-enhance-and-send-without-reading)**: với yêu cầu nhỏ, một lần bấm là cải thiện prompt rồi gửi luôn cho agent. Tắt cho đến khi bạn bật, và prompt được giữ lại mỗi khi terminal, dự án hay trạng thái của agent còn chưa chắc chắn.
- **[Giữ lại prompt](../user-guide.md#1-write-enhance-send)**: lưu một prompt đã cải thiện, hoặc phần lịch sử bạn đang xem, thành file Markdown.
- **[An toàn mặc định](../privacy.md)**: không bao giờ đọc file `.env`, key hay credentials; prompt chỉ gửi tới model bạn cấu hình.

---

## Cài đặt

### Từ Orca

**[Mở trong Orca](https://orca.dev/plugins/cattfan.enhance-prompt?catalog=community)** đưa bạn thẳng tới trang của plugin trong Orca. Hoặc làm tay:

1. Mở **Settings → Plugins**. Lần đầu, thêm catalog cộng đồng bằng **Add marketplace**: URL `https://github.com/stablyai/orca-community-plugins.git`, ref `main`. Bật setting cho phép plugin full access.
2. Tìm **Enhance Prompt** và bấm **Install**.
3. Xem các quyền plugin xin và duyệt.
4. Mở thanh bên phải bằng `Ctrl+L` (`⌘L` trên macOS) rồi bấm tab **bóng đèn**. Bấm **Enhance** ở thanh trạng thái cũng được.

### Từ CLI

```bash
orca plugin install cattfan/orca-enhance-prompt
# Cập nhật sau này
orca plugin update cattfan.enhance-prompt
```

Cài theo cách này, plugin được lấy thẳng từ repo này và Orca không tự cập nhật nó: hãy chạy lệnh cập nhật khi có bản mới. Cài từ catalog của Orca thì plugin tự cập nhật. Xem [Cập nhật ở đâu?](../troubleshooting.md#where-do-i-update-it)

Sau đó làm theo **[Prompt đầu tiên](../getting-started.md)**.

> [!NOTE]
> Cần Orca 1.4.248 trở lên.

---

## Tài liệu

Tài liệu chi tiết bằng tiếng Anh:

| Trang | Nội dung |
| --- | --- |
| [User guide](../user-guide.md) | Hướng dẫn mọi tính năng kèm ảnh: cải thiện và gửi, skill và lệnh, chế độ nhanh, tệp và ảnh chụp, tiến độ, tùy chọn, quy tắc, model, lịch sử, có gì mới |
| [Your first enhanced prompt](../getting-started.md) | Mở panel, thêm model, cải thiện, gửi |
| [Context levels](../context-levels.md) | Mỗi mức đọc gì và cách kiểm soát |
| [Models](../models.md) | CLI subscription, API key, danh sách model, fallback |
| [Rules and prompt structures](../rules-and-fixes.md) | Quy tắc, cấu trúc prompt, cách prompt được viết |
| [Auto-enhance](../auto-enhance.md) | Tự cải thiện prompt Orca gửi cho agent |
| [Settings](../settings.md) | Mọi tuỳ chọn và giá trị mặc định |
| [Privacy & permissions](../privacy.md) | Chạy gì, đọc gì, gửi đi đâu |
| [Troubleshooting & FAQ](../troubleshooting.md) | Lỗi thường gặp và cách xử lý |

Danh sách [model được hỗ trợ](../../README.md#supported-models) và phần [phát triển plugin](../../README.md#developing) (chạy kiểm tra, xem thử panel) chỉ có ở trang tiếng Anh.

---

## Góp ý và báo lỗi

Plugin không thu thập gì về cách bạn dùng nó, nên điều bạn kể lại chính là cách nó tốt lên. Mọi góp ý đều được đọc.

- **Prompt viết ra chưa đúng ý:** [báo lại](https://github.com/cattfan/orca-enhance-prompt/issues/new?template=1-prompt-came-out-wrong.yml) kèm điều bạn gõ và kết quả nhận được. Loại góp ý này giúp nhiều nhất.
- **Lỗi, chậm hay khó hiểu:** [báo lỗi](https://github.com/cattfan/orca-enhance-prompt/issues/new?template=2-something-is-broken.yml).
- **Ý tưởng hay mong muốn**, nhỏ cũng được: [chia sẻ](https://github.com/cattfan/orca-enhance-prompt/issues/new?template=3-idea.yml).
- **Bản dịch:** panel có tiếng Anh, Việt, Trung giản thể, Trung phồn thể (cảm ơn [@TW199501](https://github.com/TW199501)) và Tây Ban Nha (cảm ơn [@YuniorGlez](https://github.com/YuniorGlez)). Muốn sửa câu chữ hay thêm ngôn ngữ: xem [CONTRIBUTING.md](../../CONTRIBUTING.md).
- **Ngay trong panel:** biểu tượng bánh răng → Góp ý, hoặc nút dưới mục What's new sau mỗi lần cập nhật. Viết bằng tiếng Việt cũng được.
- **Nhật ký thay đổi:** [CHANGELOG.vi.md](../changelog/CHANGELOG.vi.md) và [các bản phát hành](https://github.com/cattfan/orca-enhance-prompt/releases).
- **Quyền riêng tư:** không theo dõi, không analytics. Xem [Privacy & permissions](../privacy.md).
- **Ủng hộ:** [gắn sao](https://github.com/cattfan/orca-enhance-prompt) cho repo này.

---

## Giấy phép

Enhance Prompt miễn phí và mã nguồn mở theo [giấy phép MIT](../../LICENSE). Không liên kết với Orca, Anthropic, OpenAI hay Google.
