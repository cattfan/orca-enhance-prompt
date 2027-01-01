var e=`# Nhật ký thay đổi

Bản tiếng Việt của [CHANGELOG.md](../../CHANGELOG.md), hiện trong mục **Có gì mới** của panel khi
panel dùng tiếng Việt. Định dạng theo [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/).

## [3.0.2] - 2027-01-01

### Sửa lỗi

- Phím tắt trong ô nhập của agent giữ nguyên lệnh đứng đầu (\`/review\`, \`/my-plugin:deploy\`) đúng như bạn gõ, kể cả lệnh dự án không liệt kê. Lệnh không được liệt kê mà chỉ kèm một tham số (\`/model opus\`) được để yên, và có thông báo nói rõ.
- Nhấn Enter ngay khi prompt đã cải thiện vừa hiện ra không còn làm yêu cầu cũ bị gõ lại vào ô nhập của agent.
- Phím tắt luôn làm việc cho dự án của agent mà bạn bấm phím trong đó, kể cả khi bạn chuyển sang dự án khác trong lúc nó chạy.
- Khi bạn gửi một prompt dài cho Codex lúc nó chưa vào hết ô nhập, không còn chữ nào bị gõ thêm phía sau, và có thông báo rằng agent mới nhận một phần.
- Phím tắt trả lại chữ của bạn trong nhiều trường hợp hơn: sau một prompt dài trong Codex, khi agent xoá ô nhập chậm, và khi bạn bấm nó trên một prompt, hay nửa prompt, còn sót lại sau lần đổi bị lỗi.
- Khi bật **Báo khi một lần cải thiện lâu chạy xong**, lượt chạy bạn đã dừng bằng phím tắt không còn được báo là đã xong.
- Tự cải thiện bằng quy tắc không còn thêm chữ vào một prompt chỉ là lệnh, như \`/compact\`.
- File bạn đính kèm ở lại đúng dự án bạn đính kèm, và prompt được cải thiện khi file còn đang tải lên sẽ chờ file xong rồi mới chạy, thay vì chạy mà thiếu file. Nếu lúc đó bạn đang ở dự án khác thì không có gì chạy: prompt chờ ở dự án của nó, và có ghi chú nói rõ.
- Danh sách những gì sẽ gửi luôn là của dự án trước mặt bạn, và Enter dùng được cả khi danh sách đó còn đang được đọc.
- Mở một mục lịch sử không còn giữ lại các mục bạn đã bỏ chọn, hay file bạn đã đính kèm, cho prompt trước đó. **Hoàn tác** đưa chúng trở lại.
- **Hoàn tác** trả lại đúng chữ của bạn và kiểu bạn đã chọn, kể cả sau khi mở liên tiếp nhiều mục lịch sử hoặc sang dự án khác rồi quay lại. **Xoá** cùng **Tinh chỉnh tiếp** cũng có nút này, và câu trả lời đến trong lúc đó cũng lấy lại được.
- Mục bạn đã bỏ chọn mà biến mất khỏi danh sách ngữ cảnh nay hiện lại, vẫn ở trạng thái bỏ chọn, để bạn chọn lại được.
- Khi một prompt đang được viết, mục lịch sử không còn mở đè lên nó: trước đây câu trả lời rơi vào dưới mục đó.
- Khi bật **Cải thiện xong gửi luôn**, Ctrl+Enter không còn gửi lại cùng một prompt sau khi bạn sang dự án khác rồi quay lại.
- Prompt bạn gõ trước khi Orca xác định được tên dự án vẫn còn đó khi bạn quay lại.
- Giữ Enter hoặc Ctrl+Enter hơi lâu không còn làm prompt bị cải thiện hay gửi đi nhiều lần.
- Lệnh gõ đủ tên được xếp đầu danh sách gợi ý, nên Enter chọn đúng lệnh đó.
- Panel không còn nhảy về dự án bạn vừa rời khi bạn chuyển nhanh.
- Mục lịch sử đang mở và **Có gì mới** cho biết khi bên dưới còn nội dung.
- Trong repository rất lớn, việc tìm trong code thấy được các file mà yêu cầu của bạn nhắc tới, và có ghi chú khi phải dừng sớm.
- Việc tìm trong code lại thấy được file khi cài đặt git của bạn bật \`submodule.recurse\`.
- Ở mức Tối đa, những dòng cuối trong terminal của agent có chỗ riêng, kể cả khi nhiều file khớp.
- Khi đang xung đột merge, file bị xung đột chỉ được liệt kê một lần thay vì ba.
- Trong workspace là một thư mục của repository lớn hơn, git status chỉ liệt kê file của thư mục đó, mẫu loại trừ của bạn áp dụng cho chúng, và file bạn đã đổi được xếp cao hơn khi tìm trong code.
- Khi có rất nhiều file thay đổi, git status liệt kê những file đầu và cho biết còn bao nhiêu file nữa.
- Quy tắc cho một số đường dẫn có hiệu lực khi mẫu của nó có ngoặc nhọn (\`src/**/*.{ts,tsx}\`) hoặc danh sách của nó không thụt lề.
- Mẫu có nhiều \`**/\`, của bạn hay của một quy tắc, không còn làm plugin bị treo.
- Trên Windows, hàng trăm file thay đổi thuộc mẫu loại trừ của bạn không còn làm lượt chạy dừng lại, và phần diff của các file khác vẫn được giữ.
- File bạn thêm vào **Always include files**, hoặc bỏ khỏi danh sách đó, có hiệu lực ngay từ prompt kế tiếp.
- Khi không dùng git, một thư mục lớn không còn che mất \`package.json\`, README và các file mã nguồn.
- Khi Codex lỗi, panel hiện đúng lỗi của Codex thay vì một đoạn prompt của bạn, và khi hết hạn mức thì chuyển sang model kế tiếp.
- Khi có ảnh đính kèm, Codex không còn bị yêu cầu đọc thêm một file tên \`-\`.
- Phần suy luận của model không còn lọt vào prompt khi máy chủ chỉ gửi thẻ đóng \`</think>\` ở cuối dòng, và một prompt nhắc tới các thẻ này trong code, trong ngoặc kép hay giữa câu không còn bị cắt.
- Claude Code cài qua npm trên Windows có sẵn opus, sonnet, haiku và fable khi không đọc được danh sách model.
- Thay đổi ở hai model thực hiện cùng lúc đều được giữ lại.
- Khi một model có địa chỉ riêng mà không có key, form của nó cho biết key từ biến môi trường nào được gửi tới đó, và tới máy chủ nào.

### Bảo mật

- API key đã lưu không còn bị gửi tới nhà cung cấp khác: khi bạn đổi nhà cung cấp hoặc địa chỉ của một model mà không nhập key, key đã lưu bị xoá, và form báo trước khi bạn lưu. Nếu bạn từng đổi một model như vậy ở phiên bản trước, hãy nhập lại key của nhà cung cấp mới một lần.
- Khi hỏi danh sách model của một máy chủ trong mạng của bạn, plugin không còn gửi cho nó key từ biến môi trường mà nó không cần.
- Địa chỉ API chuyển hướng sang địa chỉ khác sẽ báo lỗi và nêu địa chỉ đó; prompt và key của bạn không được gửi tới đó. Chỉ bước chuyển từ \`http\` sang \`https\` trên cùng máy chủ vẫn được theo.
- Mẫu loại trừ viết là \`/internal/\`, \`./internal/\`, \`internal\\notes.md\` hoặc có ngoặc nhọn (\`*.{log,tmp}\`) nay chặn được các file đó, không đọc và không gửi đi. Trước đây chúng không khớp gì và file có thể bị gửi đi.
- File trong **Always include files** bị mẫu loại trừ của bạn chặn lại dù đường dẫn được viết kiểu nào (\`./docs/a.md\`, \`docs\\a.md\`).
- Mẫu loại trừ có chữ có dấu khớp dù tên file được lưu theo cách nào.
- Mật khẩu trong các file cấu hình đã thay đổi được che dù cài đặt git của bạn thế nào (\`diff.noprefix\`, \`diff.mnemonicPrefix\`, màu sắc và các cài đặt khác).
- Khi git không kịp liệt kê hết các file thay đổi, không có diff nào được gửi, vì trong đó có thể có file mà mẫu loại trừ của bạn chặn.
- Mật khẩu trong chuỗi kết nối (\`postgres://user:…@host\`, \`Server=…;Password=…\`) được che cả trong mã nguồn và file JSON. Chỗ điền sẵn như \`\${PASSWORD}\` vẫn đọc được.
- **Xoá toàn bộ** trước hết dừng prompt đang được cải thiện, ở bất kỳ dự án nào, xoá cả model đang được lưu và bỏ danh sách model đang được tải đúng lúc đó, nên không có gì của chúng quay lại sau đó.
- Sau khi **Xoá toàn bộ**, chữ bạn gõ ở lại dự án của nó thay vì hiện ra ở dự án bạn mở tiếp theo.
- Tắt **Gửi vào terminal** hoặc **Đọc output terminal** khi phím tắt đang chạy sẽ dừng nó trước khi nó đổi ô nhập của agent.

## [3.0.1] - 2027-01-01

### Thay đổi

- Menu model liệt kê mọi model của Claude Code theo tên và phiên bản (**Opus 5.6**, **Haiku 5.5** và các bản cũ hơn), không còn các mục riêng cho bản "mới nhất". Model đã lưu bằng tên ngắn (\`haiku\`) hiện thành đúng model mà nó trỏ tới và vẫn chạy như trước.
- Khi tắt **Tải danh sách model qua mạng**, Claude Code không được khởi động để lấy danh sách: panel hiện các model có tên trong file chương trình của nó.

### Sửa lỗi

- Các model mới nhất của Claude Code lại có trong danh sách: với các phiên bản Claude Code gần đây, danh sách chỉ còn các tên ngắn như \`haiku\` và \`opus\`.

## [3.0.0] - 2026-12-25

### Thêm mới

- **Ctrl+Shift+L** (⌘⇧L trên macOS) trong ô nhập của Claude Code, Codex, Antigravity CLI, OpenCode hoặc OMP thay chữ bạn gõ bằng prompt đã cải thiện, để bạn đọc rồi tự gửi; bấm lần nữa để lấy lại chữ của mình. Bản này thêm một lệnh và một phím tắt, nên Orca hỏi bạn duyệt bản cập nhật một lần.
- **Antigravity CLI** và **OMP** được tự phát hiện, bấm một lần là thêm, và chạy trên tài khoản của bạn với công cụ của chúng đã tắt.
- Các agent khác mà Orca mở được (OpenCode, Qwen Code, Cursor CLI…) cũng được tìm thấy, kèm nút **Thiết lập**: nút này mở một **Custom CLI** đã điền sẵn chương trình.
- **繁體中文**: panel có tiếng Trung phồn thể, nhờ [@TW199501](https://github.com/TW199501) ([#6](https://github.com/cattfan/orca-enhance-prompt/pull/6)), và menu ngôn ngữ có thêm nó cùng **Español**.
- Trong một repository có nhiều package, stack và lệnh của các package chứa file được trích dẫn được đưa vào ngữ cảnh.

### Thay đổi

- Prompt đã cải thiện ngắn hơn: một yêu cầu rõ ràng để sửa một lỗi chỉ còn vài dòng, không kèm các bước mà agent nào cũng tự làm.
- Ví dụ bạn đưa ra vẫn là ví dụ, và agent được dặn sửa nguyên nhân ở mọi chỗ nó xuất hiện, không chỉ chỗ bạn thấy.
- Code trong ngữ cảnh được trích theo hàm: file định nghĩa một tên được xếp trước, các dòng nằm dưới hàm hoặc lớp chứa chúng, kèm sơ lược phần còn lại của file, và các test của file được nêu tên.
- Ở mức Tối đa, bộ chọn file thấy nhiều hơn của dự án và nêu thêm những gì nên tìm, giúp cho yêu cầu viết bằng ngôn ngữ khác với code.
- **Đọc output terminal** và **Gửi vào terminal** nói rõ phím tắt đọc gì và gõ gì.

### Sửa lỗi

- Model trong mạng riêng của bạn qua \`http\` thường (Ollama hoặc LM Studio trên máy chủ ở nhà) không còn bị từ chối và không cần key; tab Model báo khi những gì gửi tới đó không được mã hoá ([#9](https://github.com/cattfan/orca-enhance-prompt/issues/9)).
- **Sao chép** hoạt động trên desktop Wayland có display khác \`wayland-0\`, nhờ [@oxakromax](https://github.com/oxakromax) ([#8](https://github.com/cattfan/orca-enhance-prompt/pull/8)).
- Công cụ clipboard thoát ngay không còn làm plugin ngừng chạy.
- Mục trên thanh trạng thái không còn đứng yên khi chú thích của nó dài hơn mức Orca nhận.

## [2.9.0] - 2026-12-04

### Thêm mới

- **Skill & lệnh**: panel tìm các Agent Skill, lệnh slash, subagent và luật theo module của dự án (trong \`.claude/\`, \`.agents/\`, \`.codex/\`, \`.gemini/\` và \`.cursor/rules\`), các spec Spec Kit và OpenSpec cùng tên các MCP server, rồi đưa vào menu **/**. Lệnh đứng đầu prompt được giữ ở đầu bản viết lại.
- Các chip chế độ nhanh dưới khung prompt đặt phong cách chỉ với một lần bấm; **Spec tính năng (SDD)** đặt cấu trúc của một spec tính năng.
- **Đọc skill cá nhân**, tắt cho tới khi bạn bật, thêm các skill và lệnh trong thư mục home của bạn (\`~/.claude\`, \`~/.agents\`, \`~/.codex\`, \`~/.gemini\`).
- Cây bút trên dòng của một quy tắc trong tab **Quy tắc** cho sửa lời quy tắc ngay tại chỗ; quy tắc giữ nguyên vị trí, dự án và công tắc.
- **Sao chép những gì sẽ được gửi**, cạnh nút làm mới của danh sách ngữ cảnh, sao chép ngữ cảnh đúng như một lần chạy sẽ gửi, đã che và đã cắt, để bạn kiểm tra trước khi chạy.
- Khi tự cải thiện đang bật, chú thích của mục trên thanh trạng thái cho biết nó đã làm gì với prompt gần nhất, và lúc nào.

### Thay đổi

- **Đọc file dự án** nói rõ việc nó làm: file của dự án được đọc trên máy này ở mọi mức ngữ cảnh, cho danh sách **Skill & lệnh**, và chỉ gửi tới model từ mức Chuẩn trở lên.
- Tự cải thiện gửi nguyên văn một prompt bắt đầu bằng lệnh không có trong danh sách của dự án (\`/review …\`, lệnh của riêng bạn), thay vì viết lại nó.
- Sau một prompt mà chế độ AI để nguyên, mục trên thanh trạng thái hiện cảnh báo cho tới prompt kế tiếp được cải thiện.
- Hộp xác nhận của một công tắc bắt đầu bằng **Rủi ro**, và khung hay danh sách còn nội dung bên dưới mép hiện **Còn nữa bên dưới**.
- Danh sách chọn dùng chiều cao của cửa sổ, nên menu phong cách hiện đủ chín phong cách.
- **Báo khi một lần cải thiện lâu chạy xong** cũng báo một lần chạy lâu bị lỗi, chỉ kèm thời gian.
- Khi bật **Cải thiện xong gửi luôn**, Ctrl+Enter trên một kết quả đã gửi tới chính agent đó sẽ hỏi trước khi gửi lại.
- **Xoá lịch sử**, **Xoá toàn bộ** và xoá một quy tắc cần bấm thêm lần thứ hai.
- Yêu cầu bằng tiếng Tây Ban Nha, Bồ Đào Nha, Pháp hoặc Đức được nêu tên ngôn ngữ cho model, nên tiêu đề các mục giữ đúng ngôn ngữ đó; yêu cầu tiếng Anh có nhắc nhãn tiếng Việt nhận prompt tiếng Anh.

### Sửa lỗi

- **Gửi** không còn gõ vào agent đang hỏi bạn một câu hoặc xin quyền (Orca báo là đang chờ): nó đợi tới khi bạn bấm **Gõ vào, không nhấn Enter**, và gửi một bước cũng dừng lại.
- Khi agent ở khung chat của Orca và có một shell đang mở, shell không còn tự được chọn làm nơi **Gửi** gõ vào.
- Các dự án có workspace trùng tên, như "main", không còn dùng chung khung soạn, quy tắc dự án hay lịch sử.
- Khi Orca không cho biết agent đang làm gì, **Gửi** gõ prompt vào mà không nhấn Enter.
- Prompt khởi chạy dài hơn 4.096 ký tự bị từ chối kèm lời giải thích.
- Ở mức Tối đa, file được chọn bởi chính model của lần chạy, và model đã tắt được bỏ qua.
- Tự cải thiện ở chế độ AI mà không có model API nào để dùng sẽ báo điều đó trên thanh trạng thái.
- Trong thanh bên rộng 219 px, thông báo agent đang chờ, bộ chọn **Gửi tới**, các bộ chọn trong Tuỳ chọn và hộp xác nhận đều hiện vừa, và không chữ nào nhỏ hơn 11 px.
- Khi tắt **Tải danh sách model qua mạng**, danh sách model của Codex không còn cập nhật qua mạng.
- Các câu tiếng Việt, tiếng Trung và tiếng Tây Ban Nha gọi mỗi thứ bằng một tên.

### Bảo mật

- API key đã lưu chỉ được gửi tới đúng địa chỉ nó được lưu cho.
- **Exclude from code search** áp dụng cho mọi lần đọc dự án, kể cả tự cải thiện: file luật, README, spec hay manifest khớp mẫu không còn được đọc hay gửi.
- File mà \`.gitignore\` liệt kê cũng bị loại khi tắt **Chạy git** hoặc khi thư mục không phải repository.
- Thêm nhiều file bí mật không bao giờ được đọc (\`.env\` với mọi cách viết, khoá SSH, \`.npmrc\`, \`.netrc\`, kubeconfig, \`*.tfvars\`), kể cả khi bị đổi tên trong diff.
- Bí mật không có dấu nháy trong file cấu hình, script và Dockerfile (\`POSTGRES_PASSWORD: …\`, \`export API_TOKEN=…\`) được che, cũng như file văn bản đính kèm và mục **Stack và lệnh**.
- Ở mức Tối đa khi bỏ tick cây thư mục, không danh sách tên file nào được gửi tới model.

## [2.8.1] - 2026-11-15

### Sửa lỗi

- Panel nhận ra agent chạy trong khung chat của Orca, không còn báo "Workspace này chưa có terminal".
- Khi khung chat của Orca là nơi gửi duy nhất, nút **Gửi** đổi thành **Sao chép** (Ctrl+Enter cũng vậy), vì Orca không cho plugin gõ vào khung chat. **Cải thiện xong gửi luôn** bỏ qua bước gửi ở đó và nêu lý do.
- Link trong **Có gì mới** mở bằng trình duyệt, không còn hiện dạng Markdown thô.

## [2.8.0] - 2026-11-15

### Thêm mới

- **Español**: panel có tiếng Tây Ban Nha. Cảm ơn [@YuniorGlez](https://github.com/YuniorGlez) đã dịch toàn bộ ([#1](https://github.com/cattfan/orca-enhance-prompt/pull/1)). Tiếng Tây Ban Nha hiện ra khi ngôn ngữ panel để **Tự động** (mặc định) và Orca chạy tiếng Tây Ban Nha, kể cả chú thích ở thanh trạng thái và câu trả lời của các lệnh. Menu ngôn ngữ sẽ có lựa chọn này trong một bản phát hành vốn đã phải đổi cài đặt của plugin: thay đổi như vậy khiến Orca hỏi mọi người dùng duyệt lại bản cập nhật.
- **Góp ý chỉ cách một lần bấm, và viết nhanh hơn.** Mục Có gì mới, tự mở sau mỗi lần cập nhật, có nút **Gửi góp ý**, và trang issue có sẵn bốn mẫu ngắn: prompt viết ra chưa đúng ý, có gì đó bị lỗi, một ý tưởng, một bản dịch. Plugin không thu thập gì về cách nó được dùng, nên điều bạn báo lại chính là cách nó tốt lên.

### Thay đổi

- Một câu ngắn nói tiếp cuộc trò chuyện của agent ("tiếp tục", "ừ, dùng cách 2", "sửa luôn lỗi đó") giữ nguyên là một câu ngắn. Trước đây nó bị biến thành một nhiệm vụ mới dài 1.400 đến 5.000 ký tự, kèm các bước lục git và các TODO, kéo agent ra khỏi việc đang làm: 10/10 lần đo trước đây, nay giữ ngắn cả 10/10.
- Prompt bằng tiếng Việt, tiếng Trung hay bất kỳ ngôn ngữ nào khác tiếng Anh có tiêu đề các phần bằng chính ngôn ngữ đó. Trước đây tiêu đề hay bị để tiếng Anh: Claude Sonnet làm vậy 7/8 lần đo, nay 0/8.
- Khi ngôn ngữ đầu ra là **Đầu ra: như prompt**, một yêu cầu viết rõ bằng tiếng Việt, Trung, Nhật, Hàn hoặc Nga được báo tên ngôn ngữ cho model, nên model không còn thỉnh thoảng trả lời bằng tiếng Anh chỉ vì dự án xung quanh viết bằng tiếng Anh. Yêu cầu có câu viết bằng tiếng Anh, kèm một nhãn của ngôn ngữ khác, vẫn để model tự phán đoán.

### Sửa lỗi

- Trong thanh bên hẹp (khoảng 220 px), số phiên bản bị vẽ đè lên menu ngôn ngữ và tên plugin bị cắt mất. Giờ các biểu tượng của các mục xuống hàng thứ hai khi không đủ chỗ, và phần chân của Lịch sử xuống dòng thay vì bóp số đếm thành một cột.

### Ghi chú

- Orca không phải xin thêm quyền gì: bản cập nhật giữ nguyên sự chấp thuận cũ.
- [CONTRIBUTING.md](https://github.com/cattfan/orca-enhance-prompt/blob/main/CONTRIBUTING.md) hướng dẫn cách góp sức không cần viết code, và cách thêm một ngôn ngữ.

## [2.7.0] - 2026-11-13

### Thêm mới

- **Ctrl+Enter** gửi prompt đã cải thiện (⌘+Enter trên Mac). Từ ô nhập prompt, nó chỉ gửi kết quả khi kết quả đó được tạo từ đúng nội dung còn trong ô, nếu không thì cải thiện lại, nên một prompt cũ không bao giờ bị gửi đi vì lỡ tay; từ ô kết quả, nó gửi đúng những gì ô đang chứa, kể cả phần bạn đã sửa.
- **Cải thiện xong gửi luôn**, một công tắc dưới biểu tượng bánh răng (**Plugin được làm gì**), tắt cho đến khi bạn bật từ hộp giải thích của nó. Khi bật, Ctrl+Enter trong ô nhập prompt, hoặc nút thứ hai cạnh nút Cải thiện, sẽ cải thiện prompt rồi gõ luôn vào agent trong một lần; chỉ nhấn Enter thì vẫn dừng ở kết quả. Một prompt chưa ai đọc chỉ được gửi đi khi không còn gì đáng ngờ: terminal vẫn đang mở và vẫn là terminal được chọn, Orca xác định được đây là dự án nào và đó đúng là dự án lúc bạn bắt đầu, agent ở đó đang rảnh, và bạn không sửa nội dung trong lúc chờ. Nếu không, không có gì được gửi, kết quả nằm lại trong ô, và một ghi chú nói rõ lý do.
- **Lưu thành file**: prompt đã cải thiện (nút phía trên kết quả), hoặc phần lịch sử mà danh sách đang hiện (dưới danh sách), thành file Markdown qua hộp lưu của Orca. Plugin không bao giờ biết file được lưu ở đâu.
- Tab Lịch sử cho đọc một mục ngay tại chỗ (bấm vào mục đó), có thể chỉ hiện dự án bạn đang mở, và có nút **Hoàn tác** sau khi bạn xóa một mục.
- Khi chưa có model nào, một CLI agent tìm thấy trên máy (Claude Code, Codex, Gemini CLI) chỉ cách một lần bấm ngay trong tab Cải thiện.
- Mỗi công tắc dưới biểu tượng bánh răng đều nói nó làm gì, điều gì có thể xảy ra và khi nào nên bật (**Rủi ro và khi nào nên dùng**). Các công tắc được chia thành ba nhóm: plugin được đọc gì, được làm gì, được lưu và tải gì.
- Mục Cài đặt cho biết tự cải thiện đã làm gì với prompt gần nhất mà Orca gửi, và một ghi chú nói lý do khi nó để nguyên một prompt. Trước đây điều này chỉ có trong log.

### Thay đổi

- Agent đang chờ bạn trả lời (xin quyền, hỏi một câu) sẽ không bị gõ vào khi bạn bấm Gửi: nội dung gõ vào lúc đó có thể bị coi là câu trả lời, và Enter có thể đồng ý với điều nó vừa hỏi. Một ghi chú nói rõ điều này và có nút **Gõ vào, không nhấn Enter**: prompt được đặt vào ô nhập của agent, còn Enter để bạn tự nhấn.
- Tự cải thiện dùng quy tắc và ngữ cảnh của dự án mà prompt được gửi tới, không phải của dự án bạn đang tình cờ mở. Terminal chưa rõ thuộc dự án nào thì không nhận quy tắc của dự án nào cả, và prompt bạn dùng để mở agent từ panel không bị viết lại lần thứ hai.
- Kiểu **Ngắn gọn** đã thật sự ngắn gọn: tối đa bốn dòng ngắn. Đo qua 20 lượt chạy với Claude Haiku, prompt nằm dưới 800 ký tự ở 20 trên 20 lượt (trước đây 10 trên 20), với trung vị 467 ký tự (trước đây 801).
- Prompt cho một việc lớn luôn dặn agent hoàn thành mọi phần trước khi kết thúc lượt, và tự xử lý khi một lệnh bị lỗi: có ở 20 trên 20 lượt đo, trước đây là 9 trên 20.
- Mở một mục lịch sử trong tab Cải thiện sẽ báo rằng nó đã thay nội dung đang soạn và có nút **Hoàn tác**. Mục được viết ở dự án khác sẽ nói rõ điều đó trước khi bạn gửi nó ở đây.
- Menu terminal ghi tên từng agent kèm trạng thái bằng ngôn ngữ của panel: đang làm, đang chờ, cần bạn, xong.
- Khi ngôn ngữ của panel để **Tự động**, tooltip trên thanh trạng thái và câu trả lời của các lệnh sẽ theo ngôn ngữ của Orca sau khi panel đã mở một lần. Trước đây chúng luôn bằng tiếng Anh.
- Một cảnh báo ở lại trên màn hình 8 giây thay vì 4, đủ để đọc.

### Sửa lỗi

- Trên máy không có kho khóa (một số bản Linux), lưu một model kèm API key bị lỗi mà không có lời giải thích. Giờ tab Model nói rõ rằng không lưu được key trên máy này, và không model nào được lưu thiếu key của nó.
- "Danh sách model trực tuyến đang tắt" từng hiện bằng tiếng Anh dù panel dùng ngôn ngữ nào.
- Một con số đếm token trong output terminal hoặc dòng lệnh (\`max_tokens: 200000\`) từng bị che như thể là bí mật.

### Bảo mật

- Key bị dán vào một file mã nguồn sẽ được che trong diff và trong các dòng của file gửi cho model, ở những chỗ chắc chắn là key: một định dạng key đã biết, hoặc một giá trị trong ngoặc kép dài từ 12 ký tự, có cả chữ và số, gán cho một cái tên cho thấy nó chứa bí mật (password, token, secret, credential, API key, private key, access key). Phần mã xung quanh giữ nguyên.
- Output của terminal bạn chọn (mức Tối đa) được che key, token và mật khẩu, như phiên của các agent khác vốn đã được che.
- Nhận ra thêm nhiều định dạng key ở mọi nơi có che: key của Stripe, GitLab, npm và Google API.
- Cặp terminal–dự án đã ghi nhớ sẽ bị bỏ khi Orca hiện xếp terminal đó vào một dự án có tên hoặc nhánh khác, nên tự cải thiện không làm theo quy tắc của dự án mà terminal từng thuộc về. Giữa các dự án trùng cả tên lẫn nhánh thì không kiểm tra được điều này.

### Ghi chú

- Bản cập nhật này không xin Orca thêm gì: không quyền, cài đặt, lệnh hay hook nào được thêm hoặc đổi, nên nó cài mà không cần duyệt lại. **Cải thiện xong gửi luôn** do panel tự giữ chính vì lý do đó, và không có mục nào trong Settings của Orca.
- Việc che không bắt được mọi thứ: một bí mật có hình dạng lạ, nằm dưới một cái tên không nói nó là gì, vẫn sẽ tới model. Hãy tắt **Chạy git** hoặc **Đọc file dự án** ở nơi điều đó quan trọng.
- Ảnh của trang giới thiệu, README và hướng dẫn được vẽ lại từ panel như hiện tại, và hướng dẫn có thêm bốn ảnh mới.
- Thư mục plugin của Orca đã chuyển sang orca.dev; các liên kết đã đổi theo.
- Cho người đóng góp: \`node scripts/eval-prompts.mjs --only <case> --runs 20\` chạy một tình huống nhiều lần và đếm kết quả, còn \`--root <folder>\` đo cách diễn đạt của một cây mã khác bằng cùng các phép kiểm tra.

## [2.6.8] - 2026-11-11

### Thay đổi

- Tab bánh răng của panel có tên **Cài đặt**. Trước đây nó vẫn mang tên Quyền riêng tư, từ thời chỉ chứa các công tắc quyền truy cập; giờ nó còn chứa tự cải thiện, dữ liệu đã lưu và góp ý, và tài liệu hướng dẫn vốn đã gọi nó là Settings.
- Thông báo về một công tắc đang tắt chỉ tới đó bằng đúng tên này: "Gửi vào terminal đang tắt trong Cài đặt." Tương tự với file dự án, output terminal, mở agent mới, mở tệp và danh sách model trực tuyến.

### Ghi chú

- Trong **Settings → Plugins → Enhance Prompt** của Orca, các công tắc này giữ nguyên tên ("Privacy: …"): đổi tên ở đó sẽ khiến Orca yêu cầu mọi người duyệt lại bản cập nhật.

## [2.6.7] - 2026-11-11

### Thay đổi

- Mục trên thanh trạng thái hiện **Enhance: On** hoặc **Enhance: Off**. Trước đây nó hiện tên của chế độ ("Enhance: rules", "Enhance: AI", dịch theo ngôn ngữ panel), nhìn lướt qua khó hiểu hơn. On nghĩa là tự cải thiện đang hoạt động, theo quy tắc hoặc bằng AI; tooltip cho biết là loại nào.
- Biểu tượng của nó luôn là bóng đèn của plugin. Biểu tượng tia sét trước đây không còn nữa: mục này sáng khi tự cải thiện đang bật và mờ khi tắt.

### Sửa lỗi

- Tooltip của mục trên thanh trạng thái chỉ tới tab Models để đổi chế độ tự cải thiện; thực ra nó nằm ở biểu tượng bánh răng của panel.

## [2.6.6] - 2026-11-11

### Thay đổi

- Một lượt chạy có thể kéo dài tới 5 phút thay vì khoảng 2 phút. Orca kết thúc một yêu cầu của panel sau 120 giây, và trước đây đó cũng là điểm kết thúc của lượt chạy. Giờ lượt chạy nào lâu hơn sẽ tiếp tục trong plugin, còn panel hỏi lại cho tới khi có prompt; thẻ tiến trình vẫn đếm thời gian, và **Huỷ** dừng nó bất cứ lúc nào. Một model chậm với ngữ cảnh lớn (mức Max) không còn bị lỗi chỉ vì cần hơn hai phút.
- Thanh tiến trình tiếp tục nhích trong suốt một lượt chạy dài. Phần của bước viết prompt là ước lượng theo thời gian chạy; trước đây nó lên 95% sau khoảng nửa phút rồi đứng yên. Giờ nó tăng nhanh lúc đầu rồi chậm dần cho tới hết thời gian một lượt chạy có thể kéo dài.

### Ghi chú

- Một lượt chạy vẫn chỉ tồn tại khi panel còn chờ nó: huỷ, đóng panel hoặc thoát Orca thì nó dừng trong vòng 10 giây và không có gì được lưu.

## [2.6.5] - 2026-11-11

### Thay đổi

- Quy tắc bạn thêm trong tab Quy tắc giờ thuộc về dự án, không còn theo tên workspace. Orca đặt tên bản checkout đầu tiên của mỗi dự án theo nhánh, nên quy tắc thêm ở một dự án được lưu dưới tên "main" và được áp dụng ở mọi dự án có workspace tên main. Quy tắc mới được lưu dưới tên riêng của dự án (tên repo của nó trong Orca): nó đi theo dự án vào từng worktree và không lọt sang các dự án khác của bạn. Dòng dưới ô nhập cho thấy điều đó: "Chỉ" và tên dự án.
- Khi nhiều dự án của bạn trùng tên và Orca chưa cho biết dự án nào đang mở, tab Quy tắc hỏi thư mục của dự án, giống tab Cải thiện. Chừng nào chưa biết, không quy tắc riêng của dự án nào được áp dụng, và quy tắc bạn thêm là dành cho mọi dự án.
- Panel gọi dự án bằng tên riêng của nó ở những chỗ trước đây ghi "main": "Prompt đã cải thiện được giữ cho Reup".

### Sửa lỗi

- Một model chậm không còn bị cắt ở 60 giây khi nó là model duy nhất để thử. **Timeout per model** dành thời gian cho model kế tiếp; model cuối cùng của chuỗi (hoặc model duy nhất của bạn) giờ được dùng phần thời gian còn lại của lượt chạy, khoảng 110 giây trong panel, thay vì báo lỗi "The request was cancelled or timed out" sau một phút.
- Khi một model thật sự hết thời gian, lỗi nêu tên model và nó đã có bao lâu ("claude-fable-5-2 không trả lời trong 109 giây") và nói cách khắc phục: mức ngữ cảnh thấp hơn hoặc model nhanh hơn.
- Lỗi của một lượt chạy hiện bằng ngôn ngữ của panel. Trước đây chúng luôn hiện bằng tiếng Anh dù panel dùng ngôn ngữ nào, vì Orca chỉ chuyển mã lỗi và câu thông báo; bước bị lỗi trong thẻ tiến trình giờ ghi tên model đã thử thay vì lặp lại câu lỗi bằng tiếng Anh.
- Một dự án bị Orca gỡ rồi được mở lại không còn bị coi là đã đóng: trước đây prompt đã cải thiện hoàn tất sau khi bạn chuyển sang dự án khác bị bỏ thay vì được giữ cho dự án đó.

### Ghi chú

- Các quy tắc bạn đã lưu trước bản này không bị thay đổi: chúng được lưu dưới tên workspace và vẫn được áp dụng ở mọi nơi có workspace tên đó ("Chỉ main" nghĩa là mọi dự án có workspace tên main). Muốn gắn một quy tắc như vậy vào đúng một dự án, hãy xoá nó rồi thêm lại trong dự án đó.

## [2.6.4] - 2026-11-11

### Sửa lỗi

- Panel nhận ra bạn đang ở dự án nào khi nhiều dự án của bạn trùng tên trong Orca. Orca đặt tên bản checkout đầu tiên của mỗi dự án theo nhánh, nên các dự án đó đều là "main" trên nhánh "main", và panel cứ hỏi **Dự án này ở thư mục nào?**, kể cả sau khi bạn đã chọn. Orca có cho biết terminal của agent thuộc workspace nào, nhưng bằng một id khác với id trong danh sách workspace, và plugin không khớp được hai id đó. Giờ plugin biết dự án ngay khi có một agent chạy ở một terminal của nó, ghi nhớ điều đó, và không còn quên thư mục bạn đã chọn. Khi vẫn phải hỏi (chưa agent nào chạy ở đó), danh sách hiện tên dự án trước thư mục.
- Khi nhiều dự án trùng tên, bộ viết lại prompt và thẻ tiến trình gọi tên dự án ("Reup: main") thay vì chỉ "main".
- **Theo dõi việc các agent làm** và **Ghi nhận tệp bạn lưu** không tìm thấy gì trong một Git worktree, cũng vì lý do trên: những gì Orca báo được lưu dưới id này và tra bằng id kia. Cả hai đều tắt theo mặc định.

### Ghi chú

- Để phân biệt các dự án, plugin lưu terminal của mỗi agent thuộc workspace nào (hai id cho mỗi terminal, 500 mục mới nhất) trong bộ nhớ riêng của nó. **Xoá toàn bộ** sẽ xoá phần này, và trang Privacy của tài liệu có ghi nó ở mục "What is stored".

## [2.6.3] - 2026-11-11

### Sửa lỗi

- Ở mức ngữ cảnh **Tắt**, prompt đã cải thiện không còn nói với agent rằng không có ngữ cảnh dự án nào được cung cấp. Trước đây model viết luôn vào prompt những gì nó không được đưa, thường dưới dạng lý do ("không có file dự án nào được cung cấp, nên hãy tự tìm nút đăng nhập"), trong khi agent của bạn có cả dự án trước mặt và chỉ có thể hiểu sai câu đó. Giờ prompt chỉ nói cần tìm gì trước. Đo với model thật ở mức Tắt: khoảng một nửa số prompt từng mắc lỗi này, cả từ Claude Code lẫn các model Claude hiện tại qua API; giờ còn dưới một phần mười. Quy tắc này cũng áp dụng mỗi khi plugin đọc được rất ít về dự án (workspace từ xa, hoặc đã tắt **Đọc file dự án**).

### Ghi chú

- Bản cài bằng link GitHub (\`orca plugin install cattfan/orca-enhance-prompt\`) không được Orca tự cập nhật: hãy chạy \`orca plugin update cattfan.enhance-prompt\`. Chỉ bản cài từ catalog mới tự cập nhật, khoảng 12 giờ sau mỗi bản phát hành. README và trang xử lý sự cố giờ đã ghi rõ điều này.

## [2.6.2] - 2026-11-10

### Sửa lỗi

- Cập nhật không còn bắt bạn phê duyệt lại plugin. Bản 2.6.1 đã đưa công tắc của ghi chú mời góp ý vào Settings của Orca, mà Orca coi một thiết lập mới là thêm quyền truy cập, nên bản cập nhật phải chờ duyệt. Công tắc giờ chỉ nằm trong panel (mục Góp ý trong phần bánh răng, và nút **Đừng hỏi lại** trong ghi chú). Nếu bạn đã tắt ghi chú ở bản 2.6.1, hãy tắt lại một lần nữa.

## [2.6.1] - 2026-11-10

### Thay đổi

- Ghi chú mời góp ý hiện lại sau 3 ngày thay vì 14. Bạn có thể tắt nó: bấm **Đừng hỏi lại** ngay trong ghi chú, hoặc tắt công tắc **Thỉnh thoảng mời góp ý** ở mục Góp ý trong phần bánh răng (cũng có trong Settings của Orca), và bật lại ở đó khi muốn.

## [2.6.0] - 2026-11-10

### Thêm mới

- Thỉnh thoảng một ghi chú ngắn dưới kết quả mời bạn góp ý tưởng và phản hồi: lần đầu sau prompt thứ năm được cải thiện, sau đó tối đa hai tuần một lần. **Gửi góp ý** mở trang issue của plugin trên GitHub, dấu × đóng ghi chú, và nó tự biến mất khi bạn chạy prompt kế tiếp. Không có gì được gửi đi hay đếm ở đâu khác ngoài panel trên máy này.

## [2.5.4] - 2026-11-10

### Sửa lỗi

- Các model Claude mới trên Anthropic API không còn từ chối yêu cầu vì temperature: plugin không gửi temperature cho model nào nữa. Opus 4.7 trở lên và Fable 5 từ chối yêu cầu có đặt giá trị này. Ô Temperature không còn trong form model; các model đã lưu vẫn chạy bình thường.
- Câu trả lời dừng ở giới hạn token của model không còn được hiện như thể đã trọn vẹn. Panel nêu tên model và giới hạn của nó, nhắc bạn tăng **Số token tối đa** trong tab Model, và chế độ dự phòng chuyển sang model kế tiếp. Model mới bắt đầu ở 8.000 token tối đa thay vì 2.000 (model bạn đã lưu giữ nguyên giới hạn của nó), và yêu cầu gửi tới API của chính OpenAI dùng \`max_completion_tokens\`, tham số mà các model hiện tại của họ đòi hỏi.
- Với model CLI (Claude Code, Codex, Gemini CLI), prompt đã cải thiện không còn lặp lại những gì trình viết lại biết về thư mục tạm nơi nó chạy, chẳng hạn "thư mục này không phải git repository".
- Khi có nhiều dự án cùng tên trên cùng một nhánh, bản nháp và câu trả lời không còn bị mất lúc Orca xác định được bạn đang ở dự án nào trong khi prompt đang được viết.
- Tự cải thiện (AI): ký tự điều khiển trong câu trả lời của model được loại bỏ trước khi Orca gõ nó, và câu trả lời rỗng không bao giờ thay thế prompt của bạn.
- Bỏ tick một tệp chữ đính kèm trong danh sách ngữ cảnh thì nội dung của nó không được gửi nữa (tệp vẫn được ghi theo đường dẫn); trước đây nó vẫn bị gửi. Hai tệp đính kèm cùng tên được liệt kê riêng, và gỡ một tệp thì mục của nó rời khỏi danh sách.
- **Xoá toàn bộ** cũng xoá các tệp bạn đã đính kèm.
- Thẻ tiến độ không còn hiện thời gian âm trong chốc lát khi một lần chạy bắt đầu.
- Hộp thoại xác nhận hiện dấu đầu dòng của danh sách, và nhãn cho trình đọc màn hình của nút đóng, vòng xoay chờ và vùng thông báo theo ngôn ngữ của panel.

### Thay đổi

- Tệp chữ đính kèm dài được gửi cho model dưới dạng phần đầu và phần cuối, tổng cộng 20.000 ký tự, kèm một dòng cho biết đã lược bao nhiêu, thay vì 200.000 byte đầu tiên. Danh sách ngữ cảnh đánh dấu nó là đã cắt bớt; agent vẫn nhận đường dẫn của tệp và có thể mở toàn bộ.
- Tệp đính kèm không còn nữa (tệp đính kèm được giữ một ngày) được nêu tên, và panel nhắc bạn đính kèm lại.

### Bảo mật

- Tệp dự án không được đọc qua liên kết dẫn ra ngoài workspace hoặc dẫn tới tệp bí mật (\`.env\`, key).
- Một lần chạy chỉ đọc tệp đính kèm trong thư mục đính kèm riêng của plugin, nên một yêu cầu không thể khiến tệp khác trên máy này bị đọc.

### Ghi chú

- **Sửa lỗi này** và đính kèm ảnh bằng đường dẫn đã không còn nút bấm từ khi panel web thay panel cũ (2.4.0). Mã của chúng nay được gỡ bỏ; dán, kéo-thả và nút kẹp giấy vẫn đính kèm ảnh như trước.
- Mã của panel cũ, các công cụ xem trước của nó và những bản dịch không còn hiện ở đâu đã được gỡ, và các bài test giờ chạy đúng phần trạng thái và hành động mà panel thật sự dùng. Các tệp của panel nhẹ hơn khoảng 55 KB.

## [2.5.3] - 2026-11-10

### Sửa lỗi

- Gõ ở giữa ô prompt hoặc ô prompt đã cải thiện không còn làm con trỏ nhảy về cuối đoạn văn.

## [2.5.2] - 2026-11-10

### Thay đổi

- Prompt đã cải thiện theo hướng dẫn của Anthropic cho Claude Fable 5.2. Với việc nhiều bước, agent được dặn làm xong mọi phần, vượt qua lệnh lỗi và hết giờ thay vì dừng lại; chỉ sửa phần việc cần và liệt kê vấn đề lân cận ở cuối; nói trước việc sắp làm và kết thúc bằng bản tóm tắt tự đứng được. Việc nhỏ không có những phần này. Chỗ cần xin phép nêu đúng hành động, việc bạn đã cho phép được ghi là đã cho phép, và agent không còn bị dặn cách suy nghĩ, lập kế hoạch hay chia việc cho agent con.

### Sửa lỗi

- Khi model Claude từ chối một yêu cầu, panel nói rõ model nào và vì sao, thay vì "câu trả lời rỗng"; chế độ dự phòng chuyển sang model kế tiếp.

## [2.5.1] - 2026-11-10

### Sửa lỗi

- Model Claude mới hiện trong danh sách model của Claude Code (gói subscription) ngay khi Claude Code biết tới: Fable 5.2 bị thiếu vì chính menu /model của Claude Code vẫn dừng ở Fable 5.1. Model mới nhất đứng đầu danh sách, và danh sách đã lưu được làm mới.

## [2.5.0] - 2026-11-10

### Thêm mới

- Tận dụng thêm những gì Orca biết, mỗi thứ có công tắc riêng trong Cài đặt, tất cả tắt cho tới khi bạn bật: **Đọc phiên của các agent khác** (mức Tối đa: các agent khác trong workspace và những dòng cuối trong terminal của chúng, đã che key và mật khẩu; bạn chọn số agent, 1 đến 8, và số dòng, 10 đến 300), **Theo dõi việc các agent làm** (mức Sâu và Tối đa: công cụ agent chạy và đối tượng của nó, không bao giờ lấy kết quả, chỉ giữ trong bộ nhớ 45 phút), **Ghi nhận tệp bạn lưu** (đường dẫn tệp lưu trong trình soạn thảo của Orca được ưu tiên khi tìm code), **Mở agent mới** (nút mở Claude Code, Codex hoặc Gemini kèm prompt đã cải thiện), **Mở tệp trong Orca** (từ danh sách ngữ cảnh) và thông báo khi một lần chạy lâu xong.
- Các công tắc gửi thêm dữ liệu cho model hoặc mở chương trình sẽ hiện toàn bộ những gì chúng cho phép và hỏi bạn xác nhận trước khi bật. Chỉ bật trong Settings của Orca thì chúng vẫn tắt cho tới khi bạn xác nhận trong panel.

### Sửa lỗi

- Dán, kéo-thả hoặc đính kèm ảnh hay tệp bị lỗi "message too large": panel gửi theo từng phần 768 KB, trong khi Orca chỉ nhận tối đa 64 KiB mỗi request. Giờ mỗi phần là 44 KiB, nên mọi ảnh tới 5 MB và tệp tới 10 MB đều đính kèm được; tệp quá giới hạn bị từ chối ngay, kèm kích thước và giới hạn.

### Thay đổi

- Panel không còn thanh cuộn (vẫn cuộn được).
- Orca sẽ hỏi duyệt lại plugin: bản này thêm quyền mở agent, mở tệp trong Orca, hiện thông báo, và hai hook quan sát công cụ của agent và việc lưu tệp (không bao giờ thay đổi hay chặn gì).

## [2.4.5] - 2026-11-09

### Thay đổi

- Logo và hình nền cover được vẽ lại bằng gpt-image-2.6-sunburst: ngôi sao to và rõ hơn ở kích thước nhỏ, cover thoáng hơn. Mọi ảnh giới thiệu, ảnh README và ảnh hướng dẫn đều dùng bản mới.

## [2.4.4] - 2026-11-09

### Thay đổi

- "Có gì mới" và nhật ký thay đổi hiện theo ngôn ngữ của panel: tiếng Việt, tiếng Anh hoặc tiếng Trung.

## [2.4.3] - 2026-11-09

### Thay đổi

- Logo nổi rõ trên nền tối: icon có viền sáng mảnh, logo cạnh tiêu đề chuyển sang màu trắng ở giao diện tối.
- README, hướng dẫn sử dụng và tài liệu dùng ảnh và mô tả của panel mới: dán, kéo-thả hoặc đính kèm tệp, Enter để cải thiện, tùy chọn kèm danh sách ngữ cảnh, quy tắc theo dự án, sửa được cấu trúc, Có gì mới.

## [2.4.2] - 2026-11-09

### Thêm mới

- Có gì mới và nhật ký thay đổi: bấm số phiên bản cạnh tiêu đề. Sau mỗi lần cập nhật, Có gì mới tự mở một lần.
- Logo cạnh tiêu đề panel.

### Thay đổi

- Ngữ cảnh gửi đi luôn được liệt kê trong Tùy chọn (mở Tùy chọn là tự đọc); bỏ dòng gập và tiêu đề của nó.
- Ô chọn model trong khung soạn rộng hơn.

### Sửa lỗi

- Ảnh giới thiệu hiện trọn panel, không còn bị cắt mất góc dưới.

## [2.4.1] - 2026-11-09

### Thay đổi

- Logo mới: ô vuông phẳng, đơn sắc, có dấu nhắc terminal và ngôi sao, vẽ bằng gpt-image-2.5-sunburst.
- Ảnh giới thiệu mới: cover và ba ảnh chụp lấy từ panel mới.
- Thời gian trong Lịch sử hiện theo ngôn ngữ của panel.

## [2.4.0] - 2026-11-09

### Thay đổi

- Panel web thay panel cũ: Orca giờ chỉ có một panel Enhance Prompt (icon bóng đèn) với dán, kéo-thả và đính kèm tệp, Enter để cải thiện, thông báo dạng toast và sửa được cấu trúc.

## [2.3.1] - 2026-11-09

### Thay đổi

- Icon của panel web ở thanh bên là tia sét thay cho quả địa cầu, để trông như một công cụ chứ không phải trang web.

## [2.3.0] - 2026-11-09

### Thêm mới

- Panel web mới, Enhance Prompt (web), dựng bằng React và shadcn/ReUI, chạy song song panel cũ: dán ảnh chụp màn hình, kéo-thả tệp hoặc đính kèm bằng nút kẹp giấy, nhấn Enter để cải thiện (Shift+Enter để xuống dòng).
- Đính kèm mọi loại tệp (tối đa 8 tệp, mỗi tệp 10 MB): ảnh gửi cho model xem được ảnh, tệp chữ ngắn đưa vào ngữ cảnh, và prompt đã cải thiện ghi đường dẫn từng tệp để agent tự mở.
- Sửa được các cấu trúc prompt có sẵn, và khôi phục về mặc định.
- Viết được hướng dẫn riêng cho kiểu "Chỉ dùng hướng dẫn riêng" ngay trong Tùy chọn.

### Thay đổi

- Trong panel web, quy tắc áp dụng cho dự án đang mở, thông báo là toast, màu đen trắng trung tính.
- Mỗi dự án giữ được tới 1000 quy tắc thay vì 50.

### Ghi chú

- Bản dịch chuyển sang src/i18n-dict.ts, dùng chung cho cả hai panel. Mã nguồn panel web ở web/ và được build vào src/web-dist (npm run web:build).

## [2.2.2] - 2026-11-09

### Thay đổi

- Công cụ của khung soạn là các nút có chữ dưới ô prompt (Ảnh, Sửa lỗi, Tùy chọn, Xem trước) thay cho bốn icon trơn; nút Cải thiện nằm cạnh ô chọn model.
- Thông báo là một dòng có nền màu nhạt và nút đóng, không còn tiêu đề "Note" chưa dịch.
- Xem trước mở danh sách ngữ cảnh (tiêu đề đã có số mục và số ký tự) thay vì hiện thông báo lặp lại các con số đó.

## [2.2.1] - 2026-11-09

### Sửa lỗi

- Ngữ cảnh dự án chạy lại trên Orca mới: Orca giờ gọi workspace trên máy này là "local" thay vì để trống, nên mọi workspace bị coi là SSH/WSL và các bước quy tắc, git, tìm code, AI chọn file đều bị bỏ qua.
- Phân biệt được nhiều workspace cùng tên và cùng nhánh (nhiều bản checkout trên "main"): panel học workspace của từng terminal từ sự kiện agent của Orca, và nếu vẫn chưa rõ thì hỏi một lần thư mục của dự án.

### Thay đổi

- Bỏ dòng giải thích dưới các bước tiến độ; dấu ≈ cạnh phần của model vẫn đánh dấu ước lượng.

## [2.2.0] - 2026-11-09

### Thêm mới

- Đính kèm ảnh vào prompt: bấm icon tải lên và dán đường dẫn đầy đủ của tệp PNG, JPEG, GIF hoặc WebP (tối đa 4 ảnh, mỗi ảnh 5 MB). Model xem được ảnh nhận ảnh (Anthropic, các preset OpenAI, OpenRouter và Gemini; Codex CLI với \`-i\`), model khác nhận đường dẫn, và prompt đã cải thiện luôn ghi đường dẫn để agent mở. Tệp không có, sai loại hoặc quá lớn bị từ chối kèm lý do trước khi gọi model.
- Thẻ tiến độ hiện phần trăm: tổng và từng bước, có thanh nhỏ dưới bước đang chạy. Bước đếm được thì tăng dần (lệnh git, từ đã tìm, phần dự án đã đọc); lời gọi model là ước lượng đánh dấu ≈, chỉ đạt 100% khi có câu trả lời. Khi hủy hoặc lỗi, phần trăm đã đạt được giữ lại.
- Hướng dẫn sử dụng có ảnh: docs/user-guide.md.

### Thay đổi

- Logo phẳng mới (ô màu chàm, dấu nhắc trắng, ngôi sao vàng) và màu phẳng trong ảnh giới thiệu: không dùng dải chuyển màu.
- "Enhance Prompt" là tên riêng nên giữ nguyên ở mọi ngôn ngữ: tiêu đề panel và thanh trạng thái đều hiện đúng tên này ở tiếng Anh, tiếng Việt và tiếng Trung.

### Ghi chú

- \`npm run mock:progress\` (hoặc http://localhost:5173/mock-progress khi chạy \`npm run dev\`) phát lại thẻ tiến độ qua các lần chạy giả lập; \`node scripts/make-guide-images.mjs\` vẽ ảnh cho hướng dẫn.

## [2.1.1] - 2026-11-09

### Sửa lỗi

- Prompt đã cải thiện ở lại đúng dự án nơi nó được viết. Chuyển dự án thì bản nháp và kết quả của từng dự án tách riêng, nên nút Gửi không thể dán prompt của dự án này vào agent của dự án khác; câu trả lời về sau khi bạn đã chuyển dự án sẽ chờ ở dự án của nó, còn câu trả lời cho dự án đã đóng thì bị bỏ.

### Thêm mới

- Panel hiện số phiên bản cạnh tiêu đề (ví dụ "Enhance v2.1.1").
- Mục Góp ý (icon bánh răng) có nút mở issue trên GitHub; các README cũng mời bạn gửi issue.

## [2.1.0] - 2026-11-09

### Thêm mới

- Sửa lỗi này: bấm icon con bọ, chọn terminal nơi build, test hoặc dev server bị lỗi, Enhance đọc lỗi mới nhất (tối đa 150 dòng) và viết prompt sửa lỗi cho agent bạn gửi tới. Tuân theo Quyền riêng tư → Đọc output terminal.
- Tab Quy tắc: quy tắc riêng của bạn cho bộ viết lại, cho mọi workspace hoặc chỉ một, dùng cho mọi lần Cải thiện và cho tự cải thiện bằng AI; và cấu trúc prompt, các tiêu đề prompt được viết theo (có sẵn Brief nhiệm vụ và Các bước, hoặc của bạn bằng bất kỳ ngôn ngữ nào), chọn trong Tùy chọn của khung soạn.

### Thay đổi

- Prompt đã cải thiện theo hướng dẫn viết prompt của Anthropic và OpenAI: giữ lý do bạn đưa ra, chỉ dẫn nói điều cần làm thay vì điều không được làm, giọng văn bình thường (không MUST / IMPORTANT), agent được dặn khi nào dừng lại hỏi và phải báo các lệnh đã chạy kèm kết quả, tránh chỉ dẫn mâu thuẫn nhau.
- Prompt đã cải thiện không còn chép lại AGENTS.md hay CLAUDE.md (agent tự đọc), chỉ nêu một hai lệnh kiểm tra thay vì tất cả, để agent tự quyết các lựa chọn còn mở, và giữ ngắn khi yêu cầu nhỏ; kiểu Ngắn gọn ngắn thật; Claude Code chỉ nhận tiêu đề Markdown.
- Ngữ cảnh Sâu và Tối đa nhanh hơn trên repo lớn: git status, log và diff chạy song song.

### Ghi chú

- \`scripts/eval-prompts.mjs\` kiểm tra bộ viết lại trên các tình huống cố định với một model thật. Xóa toàn bộ cũng xóa quy tắc và cấu trúc của bạn.

## [2.0.2] - 2026-11-09

### Sửa lỗi

- Hủy và hết thời gian giờ dừng hẳn lần chạy: CLI gói subscription bị dừng cùng mọi thứ nó đã khởi chạy (kể cả bản Codex và Gemini cài qua npm \`.cmd\` trên Windows), các lệnh git đang chạy bị dừng, và không bước nào bắt đầu sau khi hủy.
- Lần chạy trả lời trong thời gian chờ 120 giây của panel, dù chuỗi dự phòng thử bao nhiêu model; câu trả lời đến sau khi panel đã thôi chờ bị bỏ và không lưu vào lịch sử.
- "Mặc định của CLI" chạy CLI đúng với model mặc định của nó (Claude Code từng bị gửi \`--model haiku\`). Tắt, bật hoặc đổi model từ thẻ của nó không còn ghi URL và model của preset vào hồ sơ.
- Tự cải thiện bằng AI chỉ cho chọn model API đang bật (CLI gói subscription quá chậm so với giới hạn 2 giây), và panel cảnh báo khi không có model nào chạy được thay vì lặng lẽ không làm gì.
- Endpoint model trả về trang HTML hoặc rỗng (proxy, trang đăng nhập Wi-Fi) cho lỗi rõ ràng và dự phòng chuyển tiếp, kể cả khi chọn "chỉ lỗi tạm thời".
- \`claude --help\` từng lỗi một lần sẽ được hỏi lại; lần chạy CLI bị hủy không để lại thư mục tạm.

### Bảo mật

- Thay đổi chưa commit ở các tệp bí mật (thông tin đăng nhập, secrets, khóa riêng, chứng chỉ) và ở các mẫu loại trừ của bạn không được đưa vào git diff gửi ở mức Sâu và Tối đa, kể cả tệp bí mật đã đổi tên.
- Đọc git không bao giờ chạy chương trình \`core.fsmonitor\` của repo.
- Khi tắt "Lưu lịch sử", bản nháp và kết quả cuối không còn được giữ trên đĩa giữa các lần mở panel; "Xóa toàn bộ" cũng xóa chúng.
- Mục ngữ cảnh bạn bỏ tick sẽ không bị đọc chút nào (ví dụ output terminal).

### Thay đổi

- Lịch sử: xóa một mục và Xóa lịch sử đi qua worker, theo đúng thứ tự với các mục mới (không mất mục nào); Xóa lịch sử cần bấm hai lần; prompt rất dài được cắt bớt khi lưu và toàn bộ lịch sử bị giới hạn dung lượng; tab Lịch sử hiện 50 mục một lần, có nút Xem thêm.
- Lỗi, ghi chú ngữ cảnh và nhãn từ worker hiện theo ngôn ngữ của panel (có tiếng Việt và tiếng Trung).
- Danh sách model của Gemini CLI lấy từ \`gemini models list\` (Gemini CLI 0.67 trở lên) khi cho phép tải danh sách model qua mạng.
- Danh sách model của Claude Code được tải lại ngay khi Claude Code cập nhật, thay vì sau một ngày.

### Ghi chú

- Thêm test (tổng 99) và một bài kiểm tra đầu-cuối trong Orca thật (\`scripts/e2e.mjs\`); script phát hành chỉ commit manifest và changelog, từ nhánh \`main\` sạch, và chỉ với phiên bản kế tiếp.

## [2.0.1] - 2026-11-08

### Sửa lỗi

- Panel mở nhanh hơn. Danh sách model của Claude Code đọc thẳng từ các byte của tệp chương trình và được nhớ tới khi tệp đó đổi, \`claude --help\` chỉ đọc một lần mỗi phiên bản, và các yêu cầu cùng lúc của panel cho một danh sách dùng chung một lần tải. Số liệu dữ liệu đã lưu chỉ tải khi mở Quyền riêng tư.
- Chữ gửi vào terminal không còn mang ký tự điều khiển (ESC, Ctrl-C, DEL…) từ câu trả lời của model, nên không thể gõ phím vào agent.
- Lần gửi lỗi giữa chừng vẫn đóng bracketed paste, nên agent không bị kẹt ở chế độ dán.
- Xem trước ngữ cảnh giờ tuân theo các công tắc Quyền riêng tư (tệp dự án, git, output terminal) giống hệt một lần chạy.
- Tự cải thiện (AI) không còn thêm ngữ cảnh dự án đã lưu đệm khi tắt "Đọc tệp dự án".
- Danh sách model chỉ dùng API key từ biến môi trường khi công tắc Quyền riêng tư đó bật.
- Lịch sử không còn mất mục khi một lần chạy của panel và tự cải thiện kết thúc cùng lúc.
- Đóng panel trong lúc chạy sẽ dừng lời gọi model; lần chạy bị hủy hiện bước đang mở là bỏ qua, không phải lỗi.

## [2.0.0] - 2026-11-08

### Sửa lỗi

- **Gửi prompt dài bị lỗi** "text: Too big: expected string to have <=4096 characters": Orca nhận tối đa 4096 ký tự mỗi lần ghi vào terminal, nên prompt giờ được gửi thành từng phần tối đa 4.000 ký tự, đúng thứ tự, vẫn là một lần dán (chỗ cắt rơi vào dấu xuống dòng và không bao giờ tách đôi một emoji).

### Thêm mới

- **Tiến độ trực tiếp khi cải thiện**: một thẻ hiện từng bước khi worker thực sự tới đó (workspace, quy tắc và stack của dự án, git, code liên quan, AI chọn file, terminal, rồi model kèm tên và lần thử dự phòng nếu có), một thanh đầy dần khi các bước xong, và đồng hồ đếm giờ. Lời gọi model không tự báo phần trăm nên là một bước kèm đồng hồ. Kết thúc là xong (kết quả hiện "Xong · x s"), lỗi (thẻ giữ lỗi kèm nút **Thử lại**) hoặc đã hủy; mỗi lần chạy bắt đầu mới, tiến độ của lần chạy cũ bị bỏ qua.

### Thay đổi

- **Quyền riêng tư chứa phần cài đặt**: ngôn ngữ panel và tự cải thiện (chế độ và model cho hook) chuyển từ mục Models sang đây, cạnh các công tắc quyền và dữ liệu đã lưu. Icon là bánh răng cài đặt. Giá trị đã lưu giữ nguyên.
- **Thiết kế lại khung soạn**: ô prompt và thanh công cụ nằm chung một thẻ; nút tùy chọn dùng icon phễu (để không nhầm với bánh răng cài đặt); nút Hủy thay nút Cải thiện khi đang chạy.
- Tên, loại của các mục ngữ cảnh và ghi chú của worker hiện theo ngôn ngữ của panel.

## [1.9.0] - 2026-11-08

### Thêm mới

- **Mọi model Claude theo tên**, không chỉ bí danh: Opus 5.5, Sonnet 5.5, Fable 5.1, Haiku 5.5, rồi các bản cũ hơn (Opus 4.8, 4.7, 4.6, Sonnet 4.6, Haiku 4.5…), kèm mô tả. Đọc từ bảng model có sẵn trong Claude Code đã cài (danh sách menu /model của nó hiện), nên luôn khớp với phiên bản của bạn. Các bí danh nằm cuối, dạng "sonnet (mới nhất)" và tương tự.
- Menu hiện tên hiển thị: "Claude Code · Fable 5.1" trong khung soạn, "Fable 5.1 — For your toughest challenges" trên thẻ model.

### Thay đổi

- Danh sách model đã lưu đệm từ các phiên bản trước bị bỏ qua, để danh sách mới hiện ngay.

## [1.8.2] - 2026-11-08

### Sửa lỗi

- **Không gì bị ẩn khi thanh bên hẹp**: dải tab của Orca ẩn những tab không vừa, nên panel giờ dùng thanh điều hướng bằng icon (Cải thiện, Lịch sử, Models, Quyền riêng tư) với tên mục bên trái; vừa mọi độ rộng. Hàng gửi và các hàng của thẻ model xuống dòng thay vì bị cắt.

### Thêm mới

- Nút **Mở trong Orca** và các bước cài từ danh mục cộng đồng trong README (tiếng Anh, tiếng Việt, tiếng Trung).
- Bản xem trước trực tiếp nhận \`?width=\` và \`?theme=\` trên URL.

## [1.8.1] - 2026-11-08

### Sửa lỗi

- Tab không còn tràn ra ngoài thanh bên hẹp: tên ngắn, không kèm số ("Privacy" là "Riêng tư" trong tiếng Việt).
- Các công tắc Quyền riêng tư là ô tick, nên mọi hàng thẳng hàng (Orca vẽ công tắc ngay sau nhãn).

### Thay đổi

- **Plugin nhẹ hơn khoảng 6 lần** (7,8 MB còn 1,3 MB): cover, ảnh chụp và ảnh README dùng JPEG, ảnh README ở 1,5x. Danh mục cộng đồng giữ lại các bản cập nhật lớn để duyệt.

## [1.8.0] - 2026-11-08

### Thêm mới

- **Tab Quyền riêng tư có công tắc cho từng loại quyền**: đọc tệp dự án, chạy git, đọc output terminal, gửi vào terminal, lưu lịch sử, dùng API key từ biến môi trường, tải danh sách model qua mạng. Orca duyệt quyền một lần cho cả plugin; các công tắc này quyết định plugin thực sự dùng gì, và worker kiểm tra chúng trước mỗi lần đọc, gửi, lưu hoặc tải. Cũng có trong Cài đặt dưới tên "Privacy: …".
- **Những gì được lưu, và xóa chúng**: số mục lịch sử, model đã lưu, key đã mã hóa và danh sách model đã lưu đệm, kèm Xóa lịch sử, Xóa danh sách model và Xóa toàn bộ (bấm hai lần).

### Thay đổi

- **Panel gọn hơn nhiều** (khoảng một nửa chiều cao):
  - Không có tiêu đề; menu ngôn ngữ chuyển xuống cuối tab Models.
  - Ô prompt không có nhãn; một hàng công cụ chứa menu model, Tùy chọn (⚙), Xem trước (🔍) và Cải thiện.
  - Kiểu, ngữ cảnh, ngôn ngữ đầu ra và "Nhấn Enter sau khi gửi" mở từ ⚙.
  - Thẻ kết quả có sao chép, tinh chỉnh tiếp và xóa dạng icon, và một hàng cho terminal và **Gửi**.
  - Thẻ model gồm hai hàng: vị trí, tên và thao tác; rồi menu model và trạng thái key. Bật hoặc tắt bằng icon tạm dừng/phát.
  - Menu model của khung soạn hiện tên ngắn, ví dụ "Claude Code · sonnet".

## [1.7.0] - 2026-11-08

### Thay đổi

- **Sắp xếp model bằng một cú bấm**: số trên mỗi thẻ model giờ là menu vị trí (#1, #2…); chọn #1 để thử model đó trước. Bỏ mũi tên lên/xuống. Giao diện plugin của Orca không có kéo-thả, nên đây là cách nhanh nhất để đổi chỗ model.
- **Tên model chi tiết** ở mọi nơi: tiêu đề hiện model sẽ trả lời, ví dụ "Claude Code · sonnet" hoặc "Tự động: Claude Code · haiku"; menu hiện id kèm mô tả, ví dụ "sonnet — Sonnet, newest".
- Menu model có hàng riêng phía trên **Cải thiện**, nên tên dài không đẩy lệch các nút.

## [1.6.2] - 2026-11-08

### Thay đổi

- Các đoạn giải thích dài chuyển vào icon thông tin (ⓘ): rê chuột để đọc, bấm để hiện thành thông báo. Áp dụng cho các mục của tab Models, phần cuối của nó (giờ là "Thêm cài đặt và quyền riêng tư ⓘ") và ghi chú CLI gói subscription trong biểu mẫu model.
- Bản xem trước trực tiếp nhận \`?scenario=<tên>\` trên URL.

## [1.6.1] - 2026-11-08

### Thêm mới

- **Xem trước giao diện trực tiếp trên localhost** khi phát triển: \`npm run dev\` mở http://localhost:5173 với mọi tình huống của panel đặt cạnh nhau, sáng/tối, chỉnh được độ rộng và các phần gập, vẽ lại mỗi lần lưu trong \`src/\`.

## [1.6.0] - 2026-11-08

### Thêm mới

- **Menu model cạnh nút Cải thiện**, giống ô chọn model của ChatGPT hay Claude: mọi model của mọi hồ sơ đang bật, lấy từ danh sách trực tiếp của nó (Claude Code · Haiku / Sonnet / Opus / Fable, Codex · từng model trong danh mục, model API), cùng **Tự động**. Model riêng của hồ sơ được đánh dấu **mặc định**.
- Model đã chọn chỉ dùng cho prompt đó; hồ sơ đã lưu và phần còn lại của chuỗi dự phòng giữ model của chúng. Huy hiệu ở tiêu đề hiện model đã chọn.

### Thay đổi

- Phần tùy chọn gập giờ chứa kiểu, ngữ cảnh và ngôn ngữ đầu ra; **Xem trước ngữ cảnh** là một nút icon.

## [1.5.0] - 2026-11-08

### Thay đổi

- **Thiết kế lại tab Cải thiện** quanh một luồng: viết, cải thiện, xem lại, gửi.
  - **Cải thiện** là nút chính; **Xem trước ngữ cảnh** nằm cạnh.
  - Kiểu, ngữ cảnh, ngôn ngữ đầu ra và model gập vào một dòng hiện lựa chọn hiện tại ("Sửa lỗi · Sâu · Tự động"); mở ra là bộ chọn hai cột có nhãn.
  - Kết quả là một thẻ: prompt, sao chép và xóa ở trên, rồi **Gửi tới**, công tắc Enter, **Gửi cho agent** (nút chính) và **Tinh chỉnh tiếp**.
  - Khi trống, panel giải thích rằng chưa có gì tới agent cho tới khi bạn bấm Gửi, kèm nút **Gửi nguyên văn**.
- **Tab Models chia mục**: Model của bạn, Dự phòng, Tự cải thiện (kèm model cho hook), Mức ngữ cảnh tối đa.
- **Logo mới**: ô tối giống icon của chính Orca, dấu nhắc và con trỏ, cùng ngôi sao chuyển màu tím-xanh.
- Ảnh giới thiệu và ảnh README giờ dùng giao diện tối, giống panel trong Orca.

### Sửa lỗi

- "Không có terminal trong workspace này", "Chọn một terminal" và phần cuối tab Models chưa được dịch.

## [1.4.0] - 2026-11-08

### Thêm mới

- **Danh sách model luôn mới**: ô Model là danh sách những gì mỗi nguồn đang cung cấp, nên bạn không còn phải gõ id model.
  - Claude Code: các bí danh (\`haiku\`, \`sonnet\`, \`opus\`, \`fable\`…), luôn trỏ tới model mới nhất. Đọc từ \`claude --help\` và schema cài đặt Claude Code trên schemastore.org, giới hạn theo \`availableModels\` của bạn, đánh dấu model mặc định.
  - Codex CLI: \`codex debug models\`, danh mục chính Codex hiện, đánh dấu model trong \`config.toml\` của bạn.
  - Gemini CLI: các model đã biết cùng model trong \`~/.gemini/settings.json\` của bạn.
  - API: \`GET /models\` của nhà cung cấp (Anthropic \`/v1/models\`), mới nhất trước.
  - Lưu đệm một ngày, có nút Làm mới, và **Khác (gõ id)…** cho model chưa có trong danh sách.
- **Đổi model tại chỗ** từ menu trên mỗi thẻ model.
- **Chế độ tự cải thiện ngay trong panel** (tab Models), cạnh dự phòng.
- **Icon mới**, từ \`assets/icon.svg\`.
- **Tài liệu theo định dạng của Orca**: README cùng bố cục với Orca (bảng tính năng, model hỗ trợ, cài đặt), README tiếng Việt và tiếng Trung, và các trang bắt đầu, mức ngữ cảnh, model, tự cải thiện, cài đặt, quyền riêng tư và xử lý sự cố.

### Thay đổi

- **Bấm mục ở thanh trạng thái giờ mở thanh bên phải**, nơi có panel; chú thích của nó giải thích panel, cài đặt và bản cập nhật nằm ở đâu. Để đổi chế độ tự cải thiện, dùng panel hoặc bảng lệnh.
- Lệnh mới **Enhance Prompt: Hiện / ẩn thanh bên phải**.

### Sửa lỗi

- Tùy chọn model "Mặc định của CLI" bị Orca bỏ vì giá trị của nó trống.
- Hai chuỗi trong biểu mẫu model chưa được dịch.

## [1.3.0] - 2026-11-08

### Thêm mới

- **Panel bằng tiếng Anh, tiếng Việt và tiếng Trung**: ô chọn ngôn ngữ ở góc trên bên phải panel, và cài đặt "Ngôn ngữ panel" (Tự động theo ngôn ngữ của Orca). Mọi nhãn, nút, gợi ý và thông báo đều được dịch.
- **Ngôn ngữ đầu ra cho từng prompt**: giống prompt, tiếng Anh, tiếng Việt hoặc tiếng Trung, cạnh Kiểu và Ngữ cảnh (cài đặt vẫn có thêm ngôn ngữ làm mặc định).
- **Tùy chọn thanh trạng thái**: menu chuột phải của thanh trạng thái Orca chỉ liệt kê mục của chính Orca, nên cài đặt mới "Mục thanh trạng thái" cho hiện icon và chữ, chỉ icon, hoặc ẩn. Mục này giờ hiện icon tia sét khi bật tự cải thiện, chữ và chú thích theo ngôn ngữ panel.
- Lệnh: \`Auto-enhance with rules\`, \`Auto-enhance with AI\`, \`Show / hide status bar item\`.
- **Ảnh giới thiệu**: cover và 3 ảnh chụp (ngữ cảnh, model, ngôn ngữ), cùng một ảnh chụp thật trong README. \`scripts/make-images.mjs\` tạo lại chúng từ chính cây component của panel với dữ liệu mẫu.

### Thay đổi

- Tab đang chọn, lần chạy cuối và danh sách ngữ cảnh được giữ khi bạn chuyển sang tab khác của thanh bên rồi quay lại.
- Model CLI hiện "model · Claude Code CLI" thay vì URL trống.

## [1.2.0] - 2026-11-08

### Thêm mới

- **Dùng gói subscription, không cần API key**: loại model mới chạy một CLI agent đã đăng nhập sẵn trên máy, ở chế độ chạy một lần:
  - Claude Code (Claude Pro/Max): \`claude -p\`, không công cụ, không lưu phiên, model mặc định \`haiku\`.
  - Codex CLI (gói ChatGPT): \`codex exec\`, sandbox chỉ đọc, phiên tạm.
  - Gemini CLI (tài khoản Google): \`gemini -p\`.
  - CLI tùy chỉnh: bất kỳ lệnh nào đọc prompt từ stdin và in ra câu trả lời.
- Tab Models phát hiện các CLI đã cài (PATH cùng các thư mục cài phổ biến) và thêm bằng một cú bấm.
- Model CLI tham gia chuỗi dự phòng như model API. Prompt truyền qua stdin và CLI chạy trong một thư mục tạm trống, nên nó không nạp quy tắc, hook hay tệp nào của riêng nó.

### Thay đổi

- Tìm code liên quan chính xác hơn nhiều:
  - Mỗi từ khóa được grep riêng và được tính trọng số theo độ hiếm trong repo (IDF), nên tên cụ thể như \`agent.prompt.before\` nặng hơn từ phổ biến như "timeout" hay "agent".
  - Tên có dấu chấm (\`agent.prompt.before\`, \`user.profile.update\`) được giữ nguyên làm từ tìm chính xác.
  - Khớp đường dẫn được tính theo độ cụ thể của từ khóa.
  - Đoạn trích được cắt quanh các dòng khớp, chỉ của những tệp được chọn.

### Ghi chú

- Tự cải thiện (hook giới hạn 2 giây) bỏ qua model CLI vì chúng mất vài giây để khởi động.
- Mỗi lời gọi CLI dùng hạn mức của chính CLI đó. Codex thêm system prompt lớn của riêng nó (khoảng 45k token mỗi lần gọi).

## [1.1.0] - 2026-11-08

### Thêm mới

- **5 mức ngữ cảnh dự án** (Tắt, Cơ bản, Chuẩn, Sâu, Tối đa), làm mặc định và cho từng prompt:
  - Chuẩn: tệp quy tắc agent (\`AGENTS.md\`, \`CLAUDE.md\`, \`GEMINI.md\`, \`.cursorrules\`, \`.cursor/rules\`, hướng dẫn Copilot), tóm tắt README, stack và lệnh thực tế, cây thư mục. Lưu đệm theo workspace.
  - Sâu: git status, các commit gần đây, diff chưa commit, code liên quan tới prompt.
  - Tối đa: tệp do AI chọn (hai bước) và output gần đây của terminal agent đích.
- Danh sách "Ngữ cảnh đã dùng" bỏ được từng mục, và **Xem trước ngữ cảnh**.
- **Nhiều model**: 10 preset (OpenAI, Anthropic, OpenRouter, Gemini, Groq, DeepSeek, Mistral, Ollama, LM Studio, tùy chỉnh), sắp xếp, bật/tắt, kiểm tra, chọn theo từng prompt, một model cho hook và một model cho bộ chọn file.
- **Dự phòng** giữa các model, khi gặp mọi lỗi hoặc chỉ lỗi mạng/hết giờ/429/5xx.
- Prompt theo từng agent cho Claude Code, Codex, Gemini CLI và Aider.
- Cài đặt: tệp luôn đưa vào, mẫu loại trừ, số dòng terminal, thích ứng theo agent.

### Bảo mật

- Các tệp \`.env*\`, \`*.pem\`, \`*.key\`, thông tin đăng nhập và bí mật không bao giờ bị đọc, liệt kê, grep hay diff.

## [1.0.0] - 2026-11-08

### Thêm mới

- Panel Cải thiện: viết, cải thiện, sửa, rồi gửi vào terminal agent, sao chép hoặc tinh chỉnh tiếp.
- API tương thích OpenAI và Anthropic, key lưu trong kho bí mật được mã hóa của Orca.
- 9 kiểu, ngôn ngữ đầu ra, hướng dẫn riêng.
- Lịch sử có tìm kiếm, dùng lại, sao chép và xóa.
- Hook tự cải thiện cho prompt Orca gửi tới agent (quy tắc hoặc AI), bật tắt từ thanh trạng thái.
- Bracketed paste cho prompt nhiều dòng.
`;export{e as default};