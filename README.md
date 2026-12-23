# FiberNet – Thiết kế mạng cáp quang liên tỉnh

Bài tập lớn học phần **Toán rời rạc** – Đề tài 31.

- **Sinh viên thực hiện:** Ngô Tuấn Minh (MSV: 25112076)
- **Kiến trúc (theo Mục 8 báo cáo):**
  - Lõi thuật toán: Python 3 (`fibernet.py`, chỉ dùng thư viện chuẩn)
  - Backend: **FastAPI** + Uvicorn (`backend/main.py`)
  - Frontend: **React + Vite + Leaflet / OpenStreetMap** (`frontend/`)

## Cấu trúc thư mục

```text
fibernet/
├── fibernet.py              # Lõi thuật toán: MST, 2-ECSS, Tarjan, sự cố, cân bằng
├── data/provinces.csv       # Tọa độ 63 tỉnh/thành (Phụ lục B, dữ liệu N1)
├── backend/
│   ├── main.py              # REST API FastAPI (F1–F5, N2) + phục vụ frontend build
│   └── requirements.txt
├── frontend/                # Giao diện bản đồ React + Leaflet
│   └── src/components/      # PointEditor, StepPlayer, PlanLayer, FailurePanel, BalanceSlider, CompareTable
└── run.ps1                  # Script khởi chạy nhanh trên Windows
```

## Chạy nhanh ứng dụng web

### Cách 1: Dùng script `run.ps1` (Windows PowerShell)

```powershell
.\run.ps1
```

Mở trình duyệt tại `http://127.0.0.1:8000`.

### Cách 2: Chạy thủ công (Backend + Frontend build)

```bash
# Cài đặt và build frontend
cd frontend
npm install
npm run build
cd ..

# Cài đặt và chạy backend FastAPI
python -m venv .venv
.venv\Scripts\activate   # macOS/Linux: source .venv/bin/activate
pip install -r backend/requirements.txt
uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

### Chế độ phát triển frontend (tùy chọn)

Chạy backend ở cổng `8000`, sau đó mở terminal khác:

```bash
cd frontend
npm run dev
```

Mở `http://localhost:5173` (đã cấu hình proxy `/api` về cổng `8000`).

### Chạy riêng lõi thuật toán (CLI)

```bash
python fibernet.py
```

## Các endpoint API (Mục 8.2)

- `GET /api/default-data`: Dữ liệu 63 tỉnh/thành mặc định
- `POST /api/graph` (**F1**): Kiểm tra hợp lệ, tạo đồ thị (hệ số địa hình, ma trận chi phí, cạnh cấm), kiểm tra liên thông
- `POST /api/mst` (**F2, T2**): Kruskal / Prim (heap) / Prim $O(n^2)$ kèm chuỗi bước chạy `trace`
- `POST /api/two-edge` (**F3, T4**): Heuristic 2-liên thông cạnh (`leaf` H1 / `greedy` H2) + bước tỉa
- `POST /api/failure` (**F4**): Mô phỏng đứt 1 tuyến (trả danh sách tỉnh mất kết nối) và quét hồ sơ thiệt hại `d(e)`
- `POST /api/balance` (**F5/F5b**): Thêm `r` cạnh cân bằng chi phí – độ tin cậy và đường cong đánh đổi
- `POST /api/compare` (**N2**): Bảng so sánh các phương án A–G (Bảng 5)

## Kết quả đối chứng chính (63 tỉnh/thành)

- `Kruskal = Prim (heap) = Prim (dense) = 3717.310747 km` (62 cạnh)
- Cận dưới lý thuyết (Mệnh đề 1): `3763.2 km`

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
