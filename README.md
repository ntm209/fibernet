# FiberNet – Thiết kế mạng cáp quang liên tỉnh

Bài tập lớn học phần **Toán rời rạc** – Đề tài 31.

- **Sinh viên thực hiện:** Ngô Tuấn Minh (MSV: 25112076)
- **Ngôn ngữ:** Python 3 (chỉ dùng thư viện chuẩn)

## Cấu trúc thư mục

- `fibernet.py`: Mã nguồn hoàn chỉnh gồm các thuật toán trong báo cáo:
  - Đồ thị đầy đủ & trọng số `haversine` (hỗ trợ hệ số địa hình, ma trận chi phí, cạnh cấm)
  - MST: `kruskal` (DSU), `prim` (đống nhị phân), `prim_dense` ($O(n^2)$), `kruskal_deg_limited` (ràng buộc bậc)
  - Phân tích cầu & mô phỏng sự cố: `analyze` (Tarjan low-link không đệ quy), `damage_profile`, `is_two_edge_connected`
  - Cận dưới mạng 2-liên thông cạnh: `lower_bound` (Mệnh đề 1)
  - Heuristic 2-liên thông cạnh: `leaf_link` (H1), `greedy_cover` (H2), `prune` (bước tỉa)
  - Vét cạn tối ưu 2-ECSS cho đồ thị nhỏ: `exact_2ecss`
  - Cân bằng chi phí – độ tin cậy: `balance` (F5), `balance_cost_aware` (F5b), `k_nearest_union` (phương án F)
- `data/provinces.csv`: Tọa độ xấp xỉ 63 tỉnh/thành (Phụ lục B, dữ liệu N1).

## Chạy thử

```bash
python fibernet.py
```

## Kết quả đối chứng trên 63 tỉnh/thành

- `Kruskal = Prim (heap) = Prim (dense) = 3717.310747 km` (62 cạnh)
- Cận dưới (Mệnh đề 1): `3763.2 km`

| Phương án | Cạnh | Dài (km) | So với MST | Cầu | `d_max` | `d_tb` |
|---|---:|---:|---:|---:|---:|---:|
| A: MST | 62 | 3717.3 | +0.0% | 62 | 31 | 11.69 |
| B: MST + 3 cạnh (F5) | 65 | 6586.1 | +77.2% | 12 | 2 | 0.23 |
| C: MST + 6 cạnh (F5) | 68 | 6929.4 | +86.4% | 3 | 1 | 0.04 |
| D: 2-ECSS H1 (nối lá + tỉa) | 73 | 6157.3 | +65.6% | 0 | 0 | 0.00 |
| E: 2-ECSS H2 (tham lam + tỉa) | 78 | 5564.8 | +49.7% | 0 | 0 | 0.00 |
| F: MST ∪ 3-NN | 127 | 9346.7 | +151.4% | 1 | 19 | 0.15 |
| G: MST + 3 cạnh (F5b) | 65 | 3963.8 | +6.6% | 46 | 31 | 7.03 |
| G: MST + 6 cạnh (F5b) | 68 | 4351.3 | +17.1% | 36 | 29 | 3.60 |
