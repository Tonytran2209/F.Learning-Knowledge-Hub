# Quy chuẩn dựng module từ tài liệu — tham chiếu Module 1

Tham chiếu biên tập: `seed/modules/comm-m1.json`, “Module 1: Xây dựng nền tảng nội tâm”. Học cách dẫn dắt, quan hệ kiến thức và độ ngắn gọn; không lấy kiến thức, tên mô hình, nguồn hay đáp án của Module 1 đưa vào tài liệu khác.

## 1. Một bài đọc, một thay đổi người học có thể thực hiện

Dẫn theo mạch: **tình huống → ý chính → đổi góc nhìn (khi phù hợp) → mô hình trực quan (khi phù hợp) → câu chốt áp dụng**.

- `title`: nêu vấn đề/kỹ năng cụ thể; ưu tiên động từ như “Làm dịu…”, “Nhìn lại…”, không đặt “Tổng quan kiến thức 1”.
- `scenario`: 2–3 câu ngắn, xưng “bạn”, có bối cảnh công việc, một trở ngại và câu hỏi cần xử lý. Có thể viết ví dụ giả định để minh họa; phải ghi rõ “Ví dụ giả định:”, không kể nó như sự kiện hay trích dẫn có thật trong tài liệu. Không tự thêm kết luận chuyên môn ngoài nguồn.
- `insights`: ưu tiên 3–4 ý, mỗi ý một câu giải thích cơ chế hoặc hành động; không chép lại nguyên đoạn nguồn. Giải nghĩa thuật ngữ ngay lần đầu, dùng tiếng Việt dễ hiểu; giữ thuật ngữ gốc khi cần đối chiếu.
- `reframe`: chỉ dùng khi bài có nhận thức/hành động cần điều chỉnh. `from` diễn đạt phản ứng cũ trong tình huống, `to` đưa góc nhìn có căn cứ và một hành động khả thi; không hứa chắc kết quả, không “tích cực hóa” để phủ nhận khó khăn. Ví dụ có thể giả định, nhưng `source` phải chứng minh nguyên tắc đổi góc nhìn. Không phù hợp thì null.
- `takeaway`: một câu trả lời “Lần tới, tôi làm gì khác đi?”. Không chỉ lặp lại tên chủ đề hoặc viết khẩu hiệu.

Module 1 dẫn từ nỗi lo trước buổi thuyết trình đến cách nhận diện, nhìn lại suy nghĩ và tập trung vào phần đã chuẩn bị. Đây là ví dụ về mạch diễn giải, không phải kiến thức được phép sao chép vào mọi module.

### Khối trình bày trong bài đọc (`blocks`, 0–3 khối)

Chỉ thêm khối khi nó giúp người học hiểu hoặc làm được nhanh hơn đoạn văn; không thêm để trang trí, không lặp lại `insights` hay `takeaway`.

| Khi nguồn có | `type` | Cách viết |
| --- | --- | --- |
| Một ý then chốt dễ bị bỏ qua hoặc hiểu sai | `keypoint` | title nêu ý, text giải thích vì sao quan trọng. Khác takeaway: takeaway là hành động, keypoint là điều cần hiểu. |
| Một con số/tỷ lệ được nêu rõ | `stat` | value chép đúng con số trong nguồn (“70%”, “3 lần”), text nói con số đó nghĩa là gì. Không tự tính hay làm tròn, không bịa số. |
| Các việc người học có thể tự kiểm/đánh dấu | `checklist` | Mỗi mục bắt đầu bằng động từ, kiểm được là đã làm hay chưa. |
| Cách nói/phản hồi cụ thể trong giao tiếp | `dialogue` | Hội thoại ngắn minh họa nguyên tắc trong nguồn; tên người nói chung chung (“Bạn”, “Quản lý”, “Đồng nghiệp”), không dùng tên thật. Đây là ví dụ giả định: source dẫn nguyên tắc, không dẫn như lời thoại có thật. |
| Hành vi cũ cần đổi thành hành vi mới | `beforeafter` | Mỗi dòng: before là cách làm phổ biến nhưng kém hiệu quả, after là cách nguồn khuyến nghị. Hai cột cùng một tình huống. |

Mỗi khối cần source riêng. Không dùng beforeafter khi reframe đã nói đúng ý đó; không dùng checklist nếu bài tập reflect đã yêu cầu đúng các việc đó.

## 2. Chọn hình theo quan hệ, không theo hình thức trang trí

| Quan hệ trong nguồn | `diagram.type` | Cách diễn đạt |
| --- | --- | --- |
| Các bước bắt buộc theo thứ tự | `process` | Nhãn hành động, mũi tên theo thứ tự; không tự thêm vòng lặp. |
| Kết quả quay lại tác động điểm khởi đầu | `cycle` | Nêu từng liên hệ và lý do quay lại; chỉ tạo cycle khi nguồn có vòng lặp. |
| Các nguyên tắc/khía cạnh song song quanh một chủ đề | `hub` | Tiêu đề là chủ đề chung, các mục ngang hàng; không đánh số thứ tự hay nối bằng mũi tên. |
| Các thành phần cùng nâng đỡ một năng lực/hệ thống | `pillars` | Tiêu đề là năng lực được nâng đỡ, mỗi mục là một trụ và vai trò của nó; không biến thành quy trình. |
| 2–3 lựa chọn/cách làm cần cân nhắc với nhau | `compare` | Mỗi mục là một lựa chọn, mô tả khi nào dùng hoặc hệ quả; đánh dấu emphasis cho cách nguồn khuyến nghị nếu có. |
| Hai tiêu chí cắt nhau tạo 4 nhóm | `matrix` | Đúng 4 mục theo thứ tự trên-trái, trên-phải, dưới-trái, dưới-phải; `axes.x`/`axes.y` nêu tên tiêu chí và hai đầu thấp/cao. Chỉ dùng khi nguồn có đủ hai tiêu chí. |
| Các mức độ trên cùng một thang | `spectrum` | 3–5 mục xếp từ `axes.x.from` đến `axes.x.to`; mỗi mục mô tả dấu hiệu nhận biết mức đó; `axes.y` là null. |
| Các mốc/giai đoạn theo thời gian | `timeline` | Nhãn mục là mốc (ví dụ “Tuần đầu”, “Sau 3 tháng”) kèm việc cần làm; khác process ở chỗ trục là thời gian, không phải thao tác. |

Tham chiếu Module 1: Confidence Cycle dùng vòng lặp; các nguyên tắc “bật lại sau vấp ngã” dùng nhóm; thể chất, cảm xúc và tinh thần dùng trụ cột. Không suy rằng mọi tài liệu đều có các mô hình này.

- Mỗi bài tối đa một sơ đồ; số mục theo loại (compare 2–3, matrix 4, spectrum 3–5, còn lại 2–6). Nhãn ngắn, cùng cấp độ khái quát; mô tả mỗi mục nói vai trò/cơ chế, không lặp lại nhãn. Với hub/pillars, trường `steps` chỉ là các mục dữ liệu, không có ý nghĩa thứ tự.
- `icon`: chọn icon trong bộ icon cố định của Hub khi nó giúp nhận ra ý nghĩa của mục (người → users, thời gian → clock, rủi ro → alert…); dùng `none` nếu không có icon hợp nghĩa. Không dùng icon chỉ để trang trí và tránh lặp một icon cho mọi mục.
- `emphasis`: true cho tối đa 2 mục mà nguồn nhấn mạnh là quan trọng nhất hoặc được khuyến nghị; không có thì false hết.
- `caption`: 1–2 câu giải thích quan hệ của toàn mô hình và ý nghĩa áp dụng; không liệt kê lại các nhãn. Với cycle phải nói kết quả củng cố/điều chỉnh điểm đầu thế nào; hub nói các nguyên tắc cùng giải quyết vấn đề gì; pillars nói các trụ cùng nâng đỡ năng lực nào.
- `source.location` và `source.quote`: dẫn đoạn có đủ căn cứ cho các mục và quan hệ. Không dùng một từ khóa để chứng minh cả mô hình. Nếu nguồn không hỗ trợ quan hệ thì đổi loại sơ đồ hoặc dùng null; không tự sáng tác framework có vẻ hợp lý.
- Không ép có sơ đồ ở mọi bài. Không nhét toàn bộ bài đọc vào sơ đồ, không sao chép nguyên văn dài vào từng ô. Hub quyết định màu, bố cục, mũi tên; AI chỉ trả dữ liệu, không HTML/SVG/Mermaid/CSS, URL hoặc mã.

## 3. Bài tập nối tiếp đúng điều vừa học

Mỗi mục kiến thức quan trọng cần được áp dụng hoặc kiểm tra. Câu hỏi dùng tình huống công việc cụ thể; đáp án nhiễu là sai lầm hợp lý và chỉ có một đáp án đúng với trắc nghiệm. `explanation` giải thích vì sao đúng bằng nguyên tắc trong nguồn, không chỉ nhắc tên đáp án.

Chọn rank cho trình tự có căn cứ, match cho khái niệm/vai trò, fill cho quan hệ cần nhớ, phản tư để người học liên hệ trải nghiệm hoặc viết hành động/câu trả lời cụ thể. Không ép đủ mọi loại bài. Không hỏi khái niệm chưa được giải thích trong reads, không để sơ đồ và đáp án dùng tên hay thứ tự mâu thuẫn. Không mặc định lựa chọn B luôn đúng.

## 4. Tự kiểm trước khi trả bản nháp; admin duyệt trước xuất bản

1. Mỗi bài giải quyết một vấn đề, tình huống–ý chính–câu chốt cùng hướng; ví dụ giả định được nhận diện rõ.
2. Mọi kiến thức/quan hệ đều từ tài liệu admin cung cấp; quy chuẩn và Module 1 chỉ là mẫu biên tập.
3. Loại sơ đồ khớp quan hệ; caption giải thích được hình; reframe có căn cứ; không có thì dùng null.
4. Bài tập chỉ hỏi điều đã học, đáp án đúng và nhất quán với bài đọc/sơ đồ; mỗi hoạt động có trích dẫn thật.
5. JSON đúng schema và giới hạn. Không tự chọn ID, điểm XP, tracking, trạng thái duyệt hay xuất bản; Hub quản lý các phần này. Không xuất bản thay admin.

Đây là hướng dẫn biên tập, không thay thế kiểm chứng chuyên môn. Admin đối chiếu nội dung, quan hệ sơ đồ, trích dẫn và đáp án trong bản nháp trước khi xuất bản. Trích dẫn tồn tại trong nguồn không tự chứng minh cách diễn giải là đúng.

## Độ bao phủ nguồn

1. Trước khi viết, lập danh mục những gì người học cần giữ lại từ tài liệu. Ưu tiên mô hình có tên, trình tự, nhánh quyết định, ngoại lệ và ví dụ thực hành. Gắn từng ý với vị trí và một đoạn trích nguyên văn. Gom các ý nhỏ liên quan khi tài liệu dài.
2. Sau khi viết, đối chiếu danh mục với bài đọc, sơ đồ, câu chốt và bài tập. Giữ nguyên điều kiện, ngoại lệ và tính tùy chọn trong mọi phần. Chỉ ra kiến thức nền của từng bài tập trong bài đọc. Dùng hội thoại, checklist hoặc ví dụ trước/sau khi chúng minh họa được một hành động cụ thể.
3. Trả kết quả đối chiếu trong coverage để admin kiểm tra. Dùng covered khi đã diễn giải và detail chỉ rõ tên bài hoặc phần tương ứng. Dùng missing khi còn bỏ sót và ghi nội dung cần bổ sung. Dùng verify khi cách diễn giải hoặc phạm vi cần xác minh, nêu rõ điểm cần kiểm tra. Giữ cả những mục còn thiếu và cập nhật báo cáo khi soát lại bản nháp.
