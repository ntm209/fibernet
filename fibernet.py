"""FiberNet - Thiet ke mang cap quang lien tinh (De tai 31 - Toan roi rac).

Cài đặt đầy đủ thuật toán trong báo cáo:
- Đồ thị & trọng số haversine (hỗ trợ hệ số địa hình, ma trận chi phí, cạnh cấm)
- MST: Kruskal (DSU), Prim (đống nhị phân), Prim (mảng O(n^2)), Kruskal ràng buộc bậc
- Phân tích cầu & mô phỏng sự cố: Tarjan low-link không đệ quy, damage_profile
- Cận dưới chi phí mạng 2-liên thông cạnh (Mệnh đề 1)
- Heuristic 2-liên thông cạnh: H1 (leaf_link), H2 (greedy_cover), bước tỉa (prune)
- Vét cạn tối ưu 2-ECSS cho đồ thị nhỏ (exact_2ecss)
- Cân bằng chi phí - độ tin cậy: F5 (balance) và biến thể xét chi phí F5b (balance_cost_aware)
"""

import csv
import heapq
import math
from collections import deque
from pathlib import Path


def load_provinces(csv_path="data/provinces.csv"):
    """Đọc danh sách [(name, lat, lon)] từ tệp CSV."""
    path = Path(csv_path)
    if not path.is_file():
        path = Path(__file__).resolve().parent / csv_path
    with path.open(encoding="utf-8", newline="") as f:
        return [
            (row["name"], float(row["lat"]), float(row["lon"]))
            for row in csv.DictReader(f)
        ]


def haversine(lat1, lon1, lat2, lon2, R=6371.0088):
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dphi, dlmb = p2 - p1, math.radians(lon2 - lon1)
    a = (
        math.sin(dphi / 2) ** 2
        + math.cos(p1) * math.cos(p2) * math.sin(dlmb / 2) ** 2
    )
    return 2 * R * math.asin(math.sqrt(a))


def complete_graph(pts, terrain=None, forbidden=(), cost=None):
    """pts: [(name, lat, lon)]. Tra ve list canh (w, u, v). terrain: dict ten->he so;
    forbidden: tap {(u,v)}."""
    n, edges = len(pts), []
    for i in range(n):
        for j in range(i + 1, n):
            if (i, j) in forbidden or (j, i) in forbidden:
                continue
            if cost is not None:
                w = cost[i][j]
            else:
                w = haversine(pts[i][1], pts[i][2], pts[j][1], pts[j][2])
                if terrain:
                    w *= max(
                        terrain.get(pts[i][0], 1.0),
                        terrain.get(pts[j][0], 1.0),
                    )
            edges.append((w, i, j))
    return edges


class DSU:
    def __init__(self, n):
        self.p, self.r = list(range(n)), [0] * n

    def find(self, x):
        while self.p[x] != x:
            self.p[x] = self.p[self.p[x]]  # nen duong di (path halving)
            x = self.p[x]
        return x

    def union(self, a, b):
        a, b = self.find(a), self.find(b)
        if a == b:
            return False
        if self.r[a] < self.r[b]:
            a, b = b, a
        self.p[b] = a
        if self.r[a] == self.r[b]:
            self.r[a] += 1
        return True


def kruskal(n, edges, trace=False):
    """O(m log m). Tra ve (tong, cay, steps)."""
    dsu, tree, steps, total = DSU(n), [], [], 0.0
    for w, u, v in sorted(edges):
        ok = dsu.union(u, v)
        if trace:
            steps.append({"edge": [u, v], "w": w, "accepted": ok})
        if ok:
            tree.append((w, u, v))
            total += w
            if len(tree) == n - 1:
                break
    return total, tree, steps


def kruskal_deg_limited(n, edges, max_deg):
    """Mục 9.2: Heuristic Kruskal có ràng buộc bậc tối đa max_deg."""
    dsu, tree, deg, total = DSU(n), [], [0] * n, 0.0
    for w, u, v in sorted(edges):
        if deg[u] >= max_deg or deg[v] >= max_deg:
            continue
        if dsu.union(u, v):
            tree.append((w, u, v))
            deg[u] += 1
            deg[v] += 1
            total += w
            if len(tree) == n - 1:
                break
    return total, tree


def prim(n, edges, start=0, trace=False):
    """Dong nhi phan, O(m log n)."""
    adj = [[] for _ in range(n)]
    for w, u, v in edges:
        adj[u].append((w, v))
        adj[v].append((w, u))
    seen, heap, tree, steps, total = [False] * n, [], [], [], 0.0
    seen[start] = True
    for w, v in adj[start]:
        heapq.heappush(heap, (w, start, v))
    while heap and len(tree) < n - 1:
        w, u, v = heapq.heappop(heap)
        if seen[v]:
            continue
        seen[v] = True
        tree.append((w, u, v))
        total += w
        if trace:
            steps.append({"edge": [u, v], "w": w, "accepted": True})
        for w2, x in adj[v]:
            if not seen[x]:
                heapq.heappush(heap, (w2, v, x))
    return total, tree, steps


def prim_dense(n, edges, start=0, trace=False):
    """Prim dùng mảng khoảng cách, O(n^2) - tối ưu cho đồ thị đầy đủ."""
    inf = float("inf")
    mat = [[inf] * n for _ in range(n)]
    for w, u, v in edges:
        if w < mat[u][v]:
            mat[u][v] = mat[v][u] = w
    dist = [inf] * n
    parent = [-1] * n
    seen = [False] * n
    dist[start] = 0.0
    tree, steps, total = [], [], 0.0
    for _ in range(n):
        u = -1
        best = inf
        for i in range(n):
            if not seen[i] and dist[i] < best:
                best = dist[i]
                u = i
        if u == -1:
            break
        seen[u] = True
        if parent[u] != -1:
            edge = (best, parent[u], u)
            tree.append(edge)
            total += best
            if trace:
                steps.append({"edge": [parent[u], u], "w": best, "accepted": True})
        row = mat[u]
        for v in range(n):
            if not seen[v] and row[v] < dist[v]:
                dist[v] = row[v]
                parent[v] = u
    return total, tree, steps


def analyze(n, edges):
    """Tarjan low-link (khong de quy). edges: list (w,u,v). Tra ve (lien_thong, [(idx_canh,
    so_tinh_bi_cat)])."""
    adj = [[] for _ in range(n)]
    for idx, (_, u, v) in enumerate(edges):
        adj[u].append((v, idx))
        adj[v].append((u, idx))
    disc, low, size, pe = [-1] * n, [0] * n, [1] * n, [-1] * n
    ptr, par, timer, bridges = [0] * n, [-1] * n, 1, []
    disc[0] = low[0] = 0
    stack = [0]
    while stack:
        u = stack[-1]
        if ptr[u] < len(adj[u]):
            v, idx = adj[u][ptr[u]]
            ptr[u] += 1
            if idx == pe[u]:
                continue
            if disc[v] == -1:
                disc[v] = low[v] = timer
                timer += 1
                par[v], pe[v] = u, idx
                stack.append(v)
            else:
                low[u] = min(low[u], disc[v])
        else:
            stack.pop()
            if par[u] != -1:
                p = par[u]
                low[p] = min(low[p], low[u])
                size[p] += size[u]
                if low[u] > disc[p]:
                    bridges.append((pe[u], min(size[u], n - size[u])))
    return all(d != -1 for d in disc), bridges


def is_two_edge_connected(n, edges):
    """Kiểm tra đồ thị có liên thông và không có cầu (λ >= 2)."""
    connected, bridges = analyze(n, edges)
    return connected and not bridges


def damage_profile(n, edges):
    """So tinh bi tach khoi mang chinh khi mot canh bi dut (0 voi canh khong phai cau)."""
    _, br = analyze(n, edges)
    d = {idx: s for idx, s in br}
    return [d.get(i, 0) for i in range(len(edges))]


DEFAULT_MOUNTAIN_PROVINCES = {
    "Hà Giang",
    "Cao Bằng",
    "Bắc Kạn",
    "Tuyên Quang",
    "Lào Cai",
    "Yên Bái",
    "Thái Nguyên",
    "Lạng Sơn",
    "Điện Biên",
    "Lai Châu",
    "Sơn La",
    "Hòa Bình",
    "Kon Tum",
    "Gia Lai",
    "Đắk Lắk",
    "Đắk Nông",
    "Lâm Đồng",
}


def validate_graph_input(pts, forbidden=(), cost=None):
    """Kiểm tra tính hợp lệ của dữ liệu đồ thị (F1)."""
    n = len(pts)
    if n < 3:
        raise ValueError("Cần ít nhất 3 tỉnh/điểm để xây dựng mạng.")
    for i, item in enumerate(pts):
        if len(item) != 3:
            raise ValueError(f"Điểm thứ {i} không đúng định dạng (name, lat, lon).")
        name, lat, lon = item
        if not str(name).strip():
            raise ValueError(f"Điểm thứ {i} chưa có tên.")
        if not (-90.0 <= float(lat) <= 90.0 and -180.0 <= float(lon) <= 180.0):
            raise ValueError(f"Tọa độ điểm '{name}' ngoài phạm vi hợp lệ.")
    for pair in forbidden:
        u, v = pair
        if not (0 <= u < n and 0 <= v < n and u != v):
            raise ValueError(f"Cạnh cấm ({u}, {v}) không hợp lệ.")
    if cost is not None:
        if len(cost) != n or any(len(row) != n for row in cost):
            raise ValueError("Ma trận chi phí phải là ma trận vuông kích thước n × n.")
        for i in range(n):
            for j in range(n):
                val = float(cost[i][j])
                if val < 0:
                    raise ValueError("Ma trận chi phí không được chứa giá trị âm.")
                if i != j and abs(val - float(cost[j][i])) > 1e-6:
                    raise ValueError("Ma trận chi phí phải đối xứng.")


def disconnected_nodes(n, edges, cut_idx):
    """F4: trả về (main_component, disconnected) khi cắt cạnh ở chỉ số cut_idx."""
    if not (0 <= cut_idx < len(edges)):
        raise ValueError(f"Chỉ số cạnh {cut_idx} không hợp lệ.")
    adj = [[] for _ in range(n)]
    for idx, (_, u, v) in enumerate(edges):
        if idx == cut_idx:
            continue
        adj[u].append(v)
        adj[v].append(u)

    visited = [False] * n
    components = []
    for s in range(n):
        if visited[s]:
            continue
        comp = []
        q = deque([s])
        visited[s] = True
        while q:
            u = q.popleft()
            comp.append(u)
            for v in adj[u]:
                if not visited[v]:
                    visited[v] = True
                    q.append(v)
        comp.sort()
        components.append(comp)

    components.sort(key=lambda c: (-len(c), c[0]))
    main_comp = components[0] if components else []
    disconnected = sorted(v for comp in components[1:] for v in comp)
    return main_comp, disconnected


def balance_curve(n, tree, all_edges, max_r, mode="f5"):
    """F5/F5b: trả về đường cong đánh đổi cho r = 0..max_r cùng danh sách cạnh thêm."""
    mst_w = sum(e[0] for e in tree)
    if mode == "f5b":
        _, hist = balance_cost_aware(n, tree, all_edges, max_r)
    else:
        _, hist = balance(n, tree, all_edges, max_r)

    H = list(tree)
    curve = []
    for r in range(len(hist) + 1):
        if r > 0:
            H.append(hist[r - 1])
        total = sum(e[0] for e in H)
        _, br = analyze(n, H)
        prof = damage_profile(n, H)
        added = hist[r - 1] if r > 0 else None
        curve.append(
            {
                "r": r,
                "num_edges": len(H),
                "total_km": total,
                "ratio": (total / mst_w) if mst_w > 0 else 1.0,
                "ratio_pct": ((total / mst_w - 1.0) * 100.0) if mst_w > 0 else 0.0,
                "bridges": len(br),
                "d_max": max(prof) if prof else 0,
                "sum_d": sum(prof),
                "d_avg": (sum(prof) / len(H)) if H else 0.0,
                "added_edge": list(added) if added is not None else None,
            }
        )
    return hist, curve


def lower_bound(n, tree, all_edges):
    """Mệnh đề 1: cận dưới w(H*) >= max(w(T*), 0.5 * sum_v (d1(v) + d2(v)))."""
    mst_w = sum(e[0] for e in tree)
    inc = [[] for _ in range(n)]
    for w, u, v in all_edges:
        inc[u].append(w)
        inc[v].append(w)
    deg_bound = 0.0
    for ws in inc:
        ws.sort()
        deg_bound += ws[0] + ws[1]
    return max(mst_w, 0.5 * deg_bound)


def _edge_key(u, v):
    return (u, v) if u < v else (v, u)


def prune(n, base_edges, added_edges):
    """Mục 5.3: duyệt cạnh đã thêm theo trọng số giảm dần; bỏ nếu vẫn 2-liên thông."""
    kept = list(added_edges)
    for cand in sorted(added_edges, key=lambda e: e[0], reverse=True):
        trial = [e for e in kept if e is not cand]
        if is_two_edge_connected(n, list(base_edges) + trial):
            kept = trial
    return kept


def leaf_link(n, pts, tree, all_edges, root=0, do_prune=True):
    """Heuristic H1 (Mục 5.1): nối các lá của MST theo thứ tự DFS (bắc -> nam) rồi tỉa."""
    adj = [[] for _ in range(n)]
    for _, u, v in tree:
        adj[u].append(v)
        adj[v].append(u)
    for u in range(n):
        adj[u].sort(key=lambda x: (-pts[x][1], pts[x][2]))

    leaves = []
    visited = [False] * n
    stack = [(root, -1)]
    while stack:
        u, p = stack.pop()
        if visited[u]:
            continue
        visited[u] = True
        if len(adj[u]) == 1:
            leaves.append(u)
        for v in reversed(adj[u]):
            if v != p and not visited[v]:
                stack.append((v, u))

    edge_map = {_edge_key(u, v): (w, u, v) for w, u, v in all_edges}
    have = {_edge_key(u, v) for _, u, v in tree}
    added = []
    if len(leaves) >= 2:
        pairs = (
            [(leaves[0], leaves[1])]
            if len(leaves) == 2
            else [(leaves[i], leaves[(i + 1) % len(leaves)]) for i in range(len(leaves))]
        )
        for u, v in pairs:
            k = _edge_key(u, v)
            if k not in have and k in edge_map:
                added.append(edge_map[k])
                have.add(k)

    if do_prune:
        added = prune(n, tree, added)
    H = list(tree) + added
    return sum(e[0] for e in H), H, added


def _bridge_tree_components(n, edges, bridge_indices):
    """Co các thành phần 2-liên thông thành đỉnh của cây cầu và tính độ sâu."""
    is_bridge = set(bridge_indices)
    adj = [[] for _ in range(n)]
    for idx, (_, u, v) in enumerate(edges):
        if idx not in is_bridge:
            adj[u].append(v)
            adj[v].append(u)

    comp = [-1] * n
    cid = 0
    for s in range(n):
        if comp[s] != -1:
            continue
        q = deque([s])
        comp[s] = cid
        while q:
            u = q.popleft()
            for v in adj[u]:
                if comp[v] == -1:
                    comp[v] = cid
                    q.append(v)
        cid += 1

    tadj = [[] for _ in range(cid)]
    for idx in bridge_indices:
        _, u, v = edges[idx]
        cu, cv = comp[u], comp[v]
        if cu != cv:
            tadj[cu].append(cv)
            tadj[cv].append(cu)

    # Khoảng cách giữa mọi cặp thành phần trên cây cầu (O(cid^2))
    dist = []
    for s in range(cid):
        d = [-1] * cid
        d[s] = 0
        q = deque([s])
        while q:
            u = q.popleft()
            for v in tadj[u]:
                if d[v] == -1:
                    d[v] = d[u] + 1
                    q.append(v)
        dist.append(d)
    return comp, dist


def greedy_cover(n, tree, all_edges, do_prune=True):
    """Heuristic H2 (Mục 5.2): tham lam phủ cầu theo tỷ số chi phí / số cầu phủ rồi tỉa."""
    H = list(tree)
    have = {_edge_key(u, v) for _, u, v in H}
    added = []

    while True:
        connected, br = analyze(n, H)
        if not connected:
            raise ValueError("Đồ thị không liên thông.")
        if not br:
            break
        bridge_indices = [idx for idx, _ in br]
        comp, dist = _bridge_tree_components(n, H, bridge_indices)

        best_edge = None
        best_key = None
        for e in all_edges:
            w, u, v = e
            k = _edge_key(u, v)
            if k in have:
                continue
            cov = dist[comp[u]][comp[v]]
            if cov >= 1:
                key = (w / cov, w, u, v)
                if best_key is None or key < best_key:
                    best_key = key
                    best_edge = e
        if best_edge is None:
            raise ValueError("Không đủ cạnh ứng viên để làm đồ thị 2-liên thông cạnh.")
        H.append(best_edge)
        added.append(best_edge)
        have.add(_edge_key(best_edge[1], best_edge[2]))

    if do_prune:
        added = prune(n, tree, added)
    H = list(tree) + added
    return sum(e[0] for e in H), H, added


def exact_2ecss(n, edges):
    """Mục 5.4: Vét cạn tìm mạng 2-liên thông cạnh tối ưu cho đồ thị nhỏ (n <= 8)."""
    sorted_edges = sorted(edges)
    m = len(sorted_edges)
    best_w = float("inf")
    best_set = None

    def dfs(idx, chosen, cur_w):
        nonlocal best_w, best_set
        if cur_w >= best_w:
            return
        if len(chosen) >= n and is_two_edge_connected(n, chosen):
            best_w = cur_w
            best_set = list(chosen)
            return
        if idx == m:
            return
        # Bỏ cạnh nếu số cạnh còn lại không đủ đạt bậc >= 2 cho ít nhất n cạnh
        if len(chosen) + (m - idx) < n:
            return
        e = sorted_edges[idx]
        chosen.append(e)
        dfs(idx + 1, chosen, cur_w + e[0])
        chosen.pop()
        dfs(idx + 1, chosen, cur_w)

    dfs(0, [], 0.0)
    return best_w, best_set


def balance(n, tree, all_edges, r):
    """F5: them r canh vao MST de giam so tinh bi anh huong nhieu nhat (tham lam)."""
    H = list(tree)
    have = {_edge_key(u, v) for _, u, v in H}
    hist = []
    for _ in range(r):
        best, bkey = None, None
        for e in all_edges:
            if _edge_key(e[1], e[2]) in have:
                continue
            prof = damage_profile(n, H + [e])
            key = (max(prof), sum(prof), e[0])
            if bkey is None or key < bkey:
                best, bkey = e, key
        if best is None:
            break
        H.append(best)
        have.add(_edge_key(best[1], best[2]))
        hist.append(best)
    return H, hist


def balance_cost_aware(n, tree, all_edges, r):
    """F5b (Mục 6.3): thêm r cạnh theo tỷ số w(e) / (mức giảm tổng thiệt hại) nhỏ nhất."""
    H = list(tree)
    have = {_edge_key(u, v) for _, u, v in H}
    hist = []
    cur_sum = sum(damage_profile(n, H))
    for _ in range(r):
        best, best_sum, bkey = None, cur_sum, None
        for e in all_edges:
            if _edge_key(e[1], e[2]) in have:
                continue
            prof = damage_profile(n, H + [e])
            new_sum = sum(prof)
            gain = cur_sum - new_sum
            if gain <= 0:
                continue
            key = (e[0] / gain, e[0])
            if bkey is None or key < bkey:
                best, best_sum, bkey = e, new_sum, key
        if best is None:
            break
        H.append(best)
        have.add(_edge_key(best[1], best[2]))
        hist.append(best)
        cur_sum = best_sum
    return H, hist


def k_nearest_union(n, tree, all_edges, k=3):
    """Phương án đối chứng F (Mục 7.2): hợp MST và k láng giềng gần nhất của mỗi đỉnh."""
    adj = [[] for _ in range(n)]
    for w, u, v in all_edges:
        adj[u].append((w, u, v))
        adj[v].append((w, u, v))
    have = {_edge_key(u, v) for _, u, v in tree}
    H = list(tree)
    for u in range(n):
        for w, a, b in sorted(adj[u])[:k]:
            key = _edge_key(a, b)
            if key not in have:
                have.add(key)
                H.append((w, a, b))
    return H


def summarize_plan(name, n, edges, mst_w):
    """Tính các chỉ số đánh giá cho một phương án mạng (Bảng 5)."""
    total = sum(e[0] for e in edges)
    _, br = analyze(n, edges)
    prof = damage_profile(n, edges)
    d_max = max(prof) if prof else 0
    d_avg = sum(prof) / len(edges) if edges else 0.0
    return {
        "name": name,
        "num_edges": len(edges),
        "total_km": total,
        "ratio_pct": (total / mst_w - 1.0) * 100.0,
        "bridges": len(br),
        "d_max": d_max,
        "d_avg": d_avg,
    }


def main():
    pts = load_provinces()
    n = len(pts)
    all_edges = complete_graph(pts)

    mst_k, tree_k, _ = kruskal(n, all_edges)
    mst_p, _, _ = prim(n, all_edges)
    mst_d, _, _ = prim_dense(n, all_edges)
    lb = lower_bound(n, tree_k, all_edges)

    print(f"So tinh: {n} | So canh K_n: {len(all_edges)}")
    print(f"Kruskal      : {mst_k:.6f} km")
    print(f"Prim (heap)  : {mst_p:.6f} km (diff={abs(mst_k - mst_p):.2e})")
    print(f"Prim (dense) : {mst_d:.6f} km (diff={abs(mst_k - mst_d):.2e})")
    print(f"Can duoi (LB): {lb:.1f} km\n")

    plan_b, _ = balance(n, tree_k, all_edges, 3)
    plan_c, _ = balance(n, tree_k, all_edges, 6)
    _, plan_d, _ = leaf_link(n, pts, tree_k, all_edges)
    _, plan_e, _ = greedy_cover(n, tree_k, all_edges)
    plan_f = k_nearest_union(n, tree_k, all_edges, k=3)
    plan_g3, _ = balance_cost_aware(n, tree_k, all_edges, 3)
    plan_g6, _ = balance_cost_aware(n, tree_k, all_edges, 6)

    plans = [
        summarize_plan("A: MST", n, tree_k, mst_k),
        summarize_plan("B: MST + 3 canh (F5)", n, plan_b, mst_k),
        summarize_plan("C: MST + 6 canh (F5)", n, plan_c, mst_k),
        summarize_plan("D: 2-ECSS H1 (noi la + tia)", n, plan_d, mst_k),
        summarize_plan("E: 2-ECSS H2 (tham lam + tia)", n, plan_e, mst_k),
        summarize_plan("F: MST U 3-NN", n, plan_f, mst_k),
        summarize_plan("G: MST + 3 canh (F5b)", n, plan_g3, mst_k),
        summarize_plan("G: MST + 6 canh (F5b)", n, plan_g6, mst_k),
    ]

    print(
        f"{'Phuong an':<31} {'Canh':>4} {'Dai (km)':>10} {'So MST':>8} "
        f"{'Cau':>4} {'d_max':>5} {'d_tb':>6}"
    )
    print("-" * 74)
    for p in plans:
        print(
            f"{p['name']:<31} {p['num_edges']:>4} {p['total_km']:>10.1f} "
            f"{p['ratio_pct']:>+7.1f}% {p['bridges']:>4} {p['d_max']:>5} {p['d_avg']:>6.2f}"
        )


if __name__ == "__main__":
    main()
