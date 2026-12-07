# Bool2Stick

Từ biểu thức Boolean → sơ đồ CMOS → đường Euler → stick diagram. Web tĩnh (HTML + JS thuần), không cần cài đặt, không cần build.

## Tính năng

- **Sơ đồ CMOS**: tự tách thành các tầng CMOS tĩnh. Mạng nMOS kéo xuống (AND → nối tiếp, OR → song song), mạng pMOS kéo lên là đối ngẫu. Biến bị đảo và biểu thức không đảo được thêm inverter.
- **Đường Euler**: vẽ đồ thị của từng mạng (transistor = cạnh, nút = đỉnh), đánh số thứ tự bước đi, giải thích bậc đỉnh, chọn thứ tự cổng chung cho nMOS và pMOS.
- **Stick diagram**: liệt kê nhiều phương án, xếp hạng theo số diffusion break → độ rộng → số track metal → chiều dài dây. Xuất SVG.
- **Tự kiểm tra**: chạy bảng chân trị qua chính đồ thị transistor để xác nhận mạch đúng.

## Cú pháp

| Phép toán | Cách viết |
|---|---|
| NOT | `!A`, `~A`, `A'` |
| AND | `A&B`, `A*B`, `A.B`, `AB` |
| OR | `A+B`, `A\|B` |
| XOR | `A^B` |

Tên biến là một chữ cái, có thể kèm số (`A`, `B1`). Có thể viết dạng `F = !(A&B)`.

## Cấu trúc thư mục

```
bool2stick/
├── public/                # Toàn bộ web (được deploy lên GitHub Pages)
│   ├── index.html
│   ├── favicon.svg
│   ├── css/style.css
│   └── js/
│       ├── logic.js       # parser, tổng hợp CMOS, Euler, xếp hạng phương án
│       ├── draw.js        # vẽ SVG: sơ đồ CMOS, đồ thị Euler, stick diagram
│       └── app.js         # giao diện
├── tests/logic.test.js    # test bằng node:test
├── .github/
│   ├── workflows/test.yml   # chạy test cho mọi PR
│   ├── workflows/pages.yml  # deploy lên GitHub Pages khi merge vào main
│   └── pull_request_template.md
└── package.json
```

## Chạy local

Mở `public/index.html` bằng trình duyệt, hoặc:

```bash
npm start     # mở server tĩnh cho thư mục public/
npm test      # chạy test (Node ≥ 18, không cần cài package)
```

## Deploy

1. Push repo lên GitHub.
2. Vào **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Mỗi lần merge vào `main`, workflow `pages.yml` chạy test rồi deploy thư mục `public/`.

Link: `https://<user>.github.io/bool2stick/`

## Đóng góp

Tạo branch, sửa code, chạy `npm test`, rồi mở Pull Request. Workflow `test.yml` sẽ tự chạy test cho PR.

## License

[MIT](LICENSE)
