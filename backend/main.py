"""FastAPI backend cho ứng dụng web bản đồ FiberNet (Mục 8 báo cáo)."""

import sys
from pathlib import Path
from typing import Any, Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

import fibernet as fn  # noqa: E402

app = FastAPI(
    title="FiberNet API",
    description="API thiết kế và đánh giá mạng cáp quang liên tỉnh (Đề tài 31 - Toán rời rạc)",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class PointModel(BaseModel):
    name: str
    lat: float
    lon: float


class GraphRequest(BaseModel):
    points: list[PointModel]
    forbidden: list[tuple[int, int]] = Field(default_factory=list)
    cost_matrix: list[list[float]] | None = None
    terrain: dict[str, float] | None = None
    use_default_terrain: bool = False
    terrain_factor: float = Field(default=1.3, ge=1.0, le=5.0)


class MstRequest(GraphRequest):
    algo: Literal["kruskal", "prim", "prim_dense"] = "kruskal"
    start: int = 0
    trace: bool = False


class TwoEdgeRequest(GraphRequest):
    method: Literal["leaf", "greedy"] = "greedy"
    do_prune: bool = True


class EdgeInput(BaseModel):
    u: int
    v: int
    w: float | None = None


class FailureRequest(GraphRequest):
    edges: list[EdgeInput] | None = None
    plan: Literal["mst", "balance", "leaf", "greedy", "custom"] = "mst"
    r: int = Field(default=3, ge=0, le=20)
    cut_edge_index: int | None = None
    cut_pair: tuple[int, int] | None = None


class BalanceRequest(GraphRequest):
    r: int = Field(default=3, ge=0, le=15)
    max_r: int = Field(default=10, ge=1, le=15)
    mode: Literal["f5", "f5b"] = "f5"


class CompareRequest(GraphRequest):
    r_values: list[int] = Field(default_factory=lambda: [3, 6])


def _prepare_graph(req: GraphRequest):
    pts = [(p.name.strip(), float(p.lat), float(p.lon)) for p in req.points]
    forbidden = [(int(u), int(v)) for u, v in req.forbidden]
    cost = req.cost_matrix

    try:
        fn.validate_graph_input(pts, forbidden=forbidden, cost=cost)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    terrain = req.terrain
    if req.use_default_terrain and not terrain:
        terrain = {
            name: float(req.terrain_factor)
            for name in fn.DEFAULT_MOUNTAIN_PROVINCES
        }

    forbidden_set = {(min(u, v), max(u, v)) for u, v in forbidden}
    edges = fn.complete_graph(
        pts,
        terrain=terrain if terrain else None,
        forbidden=forbidden_set,
        cost=cost,
    )
    connected, bridges = fn.analyze(len(pts), edges)
    return pts, edges, connected, bridges, forbidden_set


def _edge_to_dict(e, pts):
    w, u, v = e
    return {
        "u": u,
        "v": v,
        "w": round(w, 6),
        "from_name": pts[u][0],
        "to_name": pts[v][0],
    }


def _edge_to_tuple(e):
    w, u, v = e
    return [u, v, round(w, 6)]


@app.get("/api/health")
def health():
    return {"status": "ok", "service": "fibernet-api"}


@app.get("/api/default-data")
def default_data():
    csv_path = ROOT_DIR / "data" / "provinces.csv"
    pts = fn.load_provinces(csv_path)
    return {
        "points": [
            {"id": i, "name": name, "lat": lat, "lon": lon}
            for i, (name, lat, lon) in enumerate(pts)
        ],
        "mountain_provinces": sorted(fn.DEFAULT_MOUNTAIN_PROVINCES),
    }


@app.post("/api/graph")
def build_graph(req: GraphRequest):
    pts, edges, connected, bridges, forbidden_set = _prepare_graph(req)
    return {
        "num_points": len(pts),
        "num_edges": len(edges),
        "connected": connected,
        "num_bridges": len(bridges),
        "forbidden_count": len(forbidden_set),
        "points": [
            {"id": i, "name": name, "lat": lat, "lon": lon}
            for i, (name, lat, lon) in enumerate(pts)
        ],
        "edges": [_edge_to_tuple(e) for e in edges],
    }


@app.post("/api/mst")
def compute_mst(req: MstRequest):
    pts, edges, connected, _, _ = _prepare_graph(req)
    if not connected:
        raise HTTPException(
            status_code=400,
            detail="Đồ thị không liên thông (có đỉnh bị cô lập do cạnh cấm). Không thể tìm MST.",
        )

    n = len(pts)
    start = max(0, min(req.start, n - 1))
    if req.algo == "kruskal":
        total, tree, steps = fn.kruskal(n, edges, trace=req.trace)
    elif req.algo == "prim":
        total, tree, steps = fn.prim(n, edges, start=start, trace=req.trace)
    else:
        total, tree, steps = fn.prim_dense(n, edges, start=start, trace=req.trace)

    # Đếm bậc lớn nhất và số lá của MST
    deg = [0] * n
    for _, u, v in tree:
        deg[u] += 1
        deg[v] += 1
    max_deg = max(deg) if deg else 0
    max_deg_node = deg.index(max_deg) if deg else 0
    leaves = [i for i, d in enumerate(deg) if d == 1]
    lb = fn.lower_bound(n, tree, edges)

    resp: dict[str, Any] = {
        "algo": req.algo,
        "total_km": round(total, 6),
        "lower_bound_km": round(lb, 6),
        "num_edges": len(tree),
        "num_leaves": len(leaves),
        "max_degree": max_deg,
        "max_degree_node": pts[max_deg_node][0] if pts else "",
        "edges": [_edge_to_tuple(e) for e in tree],
        "edge_details": [_edge_to_dict(e, pts) for e in tree],
    }
    if req.trace:
        resp["steps"] = [
            {
                "edge": s["edge"],
                "w": round(s["w"], 6),
                "accepted": bool(s.get("accepted", True)),
                "from_name": pts[s["edge"][0]][0],
                "to_name": pts[s["edge"][1]][0],
            }
            for s in steps
        ]
    return resp


@app.post("/api/two-edge")
def compute_two_edge(req: TwoEdgeRequest):
    pts, edges, connected, _, _ = _prepare_graph(req)
    if not connected:
        raise HTTPException(status_code=400, detail="Đồ thị không liên thông.")
    n = len(pts)
    mst_w, tree, _ = fn.kruskal(n, edges)

    try:
        if req.method == "leaf":
            total, H, added = fn.leaf_link(
                n, pts, tree, edges, root=0, do_prune=req.do_prune
            )
        else:
            total, H, added = fn.greedy_cover(
                n, tree, edges, do_prune=req.do_prune
            )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    lb = fn.lower_bound(n, tree, edges)
    _, bridges = fn.analyze(n, H)
    return {
        "method": req.method,
        "mst_total_km": round(mst_w, 6),
        "total_km": round(total, 6),
        "increase_pct": round((total / mst_w - 1.0) * 100.0, 2) if mst_w > 0 else 0.0,
        "lower_bound_km": round(lb, 6),
        "ratio_to_lb": round(total / lb, 3) if lb > 0 else 1.0,
        "num_edges": len(H),
        "num_added": len(added),
        "num_bridges": len(bridges),
        "mst_edges": [_edge_to_tuple(e) for e in tree],
        "added_edges": [_edge_to_tuple(e) for e in added],
        "added_details": [_edge_to_dict(e, pts) for e in added],
        "edges": [_edge_to_tuple(e) for e in H],
    }


@app.post("/api/failure")
def simulate_failure(req: FailureRequest):
    pts, all_edges, connected, _, _ = _prepare_graph(req)
    if not connected:
        raise HTTPException(status_code=400, detail="Đồ thị không liên thông.")
    n = len(pts)
    _, tree, _ = fn.kruskal(n, all_edges)

    if req.plan == "custom" and req.edges:
        edge_lookup = {
            (min(u, v), max(u, v)): w for w, u, v in all_edges
        }
        plan_edges = []
        for e in req.edges:
            key = (min(e.u, e.v), max(e.u, e.v))
            w = e.w if e.w is not None else edge_lookup.get(key)
            if w is None:
                raise HTTPException(
                    status_code=400,
                    detail=f"Không tìm thấy trọng số cho cạnh ({e.u}, {e.v}).",
                )
            plan_edges.append((float(w), e.u, e.v))
    elif req.plan == "balance":
        plan_edges, _ = fn.balance(n, tree, all_edges, req.r)
    elif req.plan == "leaf":
        _, plan_edges, _ = fn.leaf_link(n, pts, tree, all_edges, root=0)
    elif req.plan == "greedy":
        _, plan_edges, _ = fn.greedy_cover(n, tree, all_edges)
    else:
        plan_edges = list(tree)

    prof = fn.damage_profile(n, plan_edges)
    _, bridges = fn.analyze(n, plan_edges)
    d_max = max(prof) if prof else 0
    d_sum = sum(prof)
    d_avg = (d_sum / len(plan_edges)) if plan_edges else 0.0

    #Xác định cạnh bị cắt (nếu có)
    cut_idx = req.cut_edge_index
    if cut_idx is None and req.cut_pair is not None:
        target = (min(req.cut_pair[0], req.cut_pair[1]), max(req.cut_pair[0], req.cut_pair[1]))
        for idx, (_, u, v) in enumerate(plan_edges):
            if (min(u, v), max(u, v)) == target:
                cut_idx = idx
                break

    cut_result = None
    if cut_idx is not None:
        if not (0 <= cut_idx < len(plan_edges)):
            raise HTTPException(status_code=400, detail="Chỉ số cạnh cắt không hợp lệ.")
        main_comp, disc_nodes = fn.disconnected_nodes(n, plan_edges, cut_idx)
        w, u, v = plan_edges[cut_idx]
        cut_result = {
            "cut_edge_index": cut_idx,
            "edge": _edge_to_dict((w, u, v), pts),
            "is_bridge": len(disc_nodes) > 0,
            "disconnected_count": len(disc_nodes),
            "disconnected_ids": disc_nodes,
            "disconnected_names": [pts[i][0] for i in disc_nodes],
            "main_component_size": len(main_comp),
        }

    profile_items = [
        {
            "index": idx,
            "u": u,
            "v": v,
            "w": round(w, 6),
            "from_name": pts[u][0],
            "to_name": pts[v][0],
            "damage": prof[idx],
            "is_bridge": prof[idx] > 0,
        }
        for idx, (w, u, v) in enumerate(plan_edges)
    ]
    top_critical = sorted(profile_items, key=lambda x: (-x["damage"], -x["w"]))[:10]

    return {
        "plan": req.plan,
        "num_edges": len(plan_edges),
        "num_bridges": len(bridges),
        "d_max": d_max,
        "sum_d": d_sum,
        "d_avg": round(d_avg, 2),
        "cut_result": cut_result,
        "profile": profile_items,
        "top_critical": top_critical,
    }


@app.post("/api/balance")
def compute_balance(req: BalanceRequest):
    pts, all_edges, connected, _, _ = _prepare_graph(req)
    if not connected:
        raise HTTPException(status_code=400, detail="Đồ thị không liên thông.")
    n = len(pts)
    mst_w, tree, _ = fn.kruskal(n, all_edges)

    max_r = max(req.max_r, req.r)
    max_possible = len(all_edges) - len(tree)
    max_r = min(max_r, max_possible)
    selected_r = min(req.r, max_r)

    hist, curve = fn.balance_curve(n, tree, all_edges, max_r, mode=req.mode)
    added = hist[:selected_r]
    H = list(tree) + added
    total = sum(e[0] for e in H)
    prof = fn.damage_profile(n, H)
    _, bridges = fn.analyze(n, H)

    curve_formatted = []
    for item in curve:
        ae = item["added_edge"]
        curve_formatted.append(
            {
                **{k: (round(v, 4) if isinstance(v, float) else v) for k, v in item.items() if k != "added_edge"},
                "added_edge": _edge_to_dict(ae, pts) if ae is not None else None,
            }
        )

    return {
        "mode": req.mode,
        "r": selected_r,
        "mst_total_km": round(mst_w, 6),
        "total_km": round(total, 6),
        "increase_pct": round((total / mst_w - 1.0) * 100.0, 2) if mst_w > 0 else 0.0,
        "num_edges": len(H),
        "num_bridges": len(bridges),
        "d_max": max(prof) if prof else 0,
        "sum_d": sum(prof),
        "d_avg": round(sum(prof) / len(H), 2) if H else 0.0,
        "mst_edges": [_edge_to_tuple(e) for e in tree],
        "added_edges": [_edge_to_tuple(e) for e in added],
        "added_details": [_edge_to_dict(e, pts) for e in added],
        "curve": curve_formatted,
    }


@app.post("/api/compare")
def compare_plans(req: CompareRequest):
    pts, all_edges, connected, _, _ = _prepare_graph(req)
    if not connected:
        raise HTTPException(status_code=400, detail="Đồ thị không liên thông.")
    n = len(pts)
    mst_w, tree, _ = fn.kruskal(n, all_edges)
    lb = fn.lower_bound(n, tree, all_edges)

    r_vals = [r for r in req.r_values if r >= 1]
    if not r_vals:
        r_vals = [3, 6]

    plans_raw = [("A: MST", tree, "mst")]
    for idx, r in enumerate(r_vals[:2]):
        label = "B" if idx == 0 else "C"
        H_b, _ = fn.balance(n, tree, all_edges, r)
        plans_raw.append((f"{label}: MST + {r} cạnh (F5)", H_b, f"balance_{r}"))

    try:
        _, H_d, _ = fn.leaf_link(n, pts, tree, all_edges, root=0)
        plans_raw.append(("D: 2-ECSS H1 (nối lá + tỉa)", H_d, "leaf"))
    except ValueError:
        pass

    try:
        _, H_e, _ = fn.greedy_cover(n, tree, all_edges)
        plans_raw.append(("E: 2-ECSS H2 (tham lam + tỉa)", H_e, "greedy"))
    except ValueError:
        pass

    H_f = fn.k_nearest_union(n, tree, all_edges, k=3)
    plans_raw.append(("F: MST ∪ 3-NN", H_f, "knn3"))

    for r in r_vals[:2]:
        H_g, _ = fn.balance_cost_aware(n, tree, all_edges, r)
        plans_raw.append((f"G: MST + {r} cạnh (F5b)", H_g, f"f5b_{r}"))

    rows = []
    for name, edge_list, key in plans_raw:
        s = fn.summarize_plan(name, n, edge_list, mst_w)
        rows.append(
            {
                "key": key,
                "name": s["name"],
                "num_edges": s["num_edges"],
                "total_km": round(s["total_km"], 1),
                "ratio_pct": round(s["ratio_pct"], 1),
                "bridges": s["bridges"],
                "d_max": s["d_max"],
                "d_avg": round(s["d_avg"], 2),
                "edges": [_edge_to_tuple(e) for e in edge_list],
            }
        )

    return {
        "mst_total_km": round(mst_w, 6),
        "lower_bound_km": round(lb, 1),
        "plans": rows,
    }


# Serve built React frontend if available
FRONTEND_DIST = ROOT_DIR / "frontend" / "dist"
if FRONTEND_DIST.is_dir():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        candidate = FRONTEND_DIST / full_path
        if full_path and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(FRONTEND_DIST / "index.html")
