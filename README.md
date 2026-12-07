# Bool2Stick

Nhập biểu thức Boolean, web sẽ vẽ sơ đồ CMOS, tìm đường Euler cho mạng pull-up/pull-down và vẽ stick diagram.

Demo: https://ch1dat.github.io/bool2stick/

## Cú pháp

- NOT: `!A`, `~A`, `A'`
- AND: `A&B`, `A*B`, `AB`
- OR: `A+B`, `A|B`
- XOR: `A^B`

Ví dụ: `!(A&B + C&D)`, `!(A&(B+C))`, `A^B`

## Chạy local

Mở `public/index.html` bằng trình duyệt là chạy được.

Chạy test (Node 18 trở lên):

```
npm test
```

## License

MIT
