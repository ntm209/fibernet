import { DEFAULT_PROVINCES, DEFAULT_MOUNTAIN_PROVINCES } from "./defaultProvinces.js";

function edgeKey(u, v) {
  return u < v ? `${u}-${v}` : `${v}-${u}`;
}

function cmpEdge(a, b) {
  if (a[0] !== b[0]) return a[0] - b[0];
  if (a[1] !== b[1]) return a[1] - b[1];
  return a[2] - b[2];
}

function round(val, digits = 6) {
  const f = 10 ** digits;
  return Math.round(val * f) / f;
}

export function haversine(lat1, lon1, lat2, lon2, R = 6371.0088) {
  const rad = Math.PI / 180;
  const p1 = lat1 * rad;
  const p2 = lat2 * rad;
  const dphi = (lat2 - lat1) * rad;
  const dlmb = (lon2 - lon1) * rad;
  const a =
    Math.sin(dphi / 2) ** 2 +
    Math.cos(p1) * Math.cos(p2) * Math.sin(dlmb / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function validateGraphInput(pts, forbidden = [], cost = null) {
  const n = pts.length;
  if (n < 3) throw new Error("Cần ít nhất 3 tỉnh/điểm để xây dựng mạng.");
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    if (!p.name || !String(p.name).trim()) {
      throw new Error(`Điểm thứ ${i} chưa có tên.`);
    }
    if (
      Number.isNaN(p.lat) ||
      Number.isNaN(p.lon) ||
      p.lat < -90 ||
      p.lat > 90 ||
      p.lon < -180 ||
      p.lon > 180
    ) {
      throw new Error(`Tọa độ điểm '${p.name}' ngoài phạm vi hợp lệ.`);
    }
  }
  for (const [u, v] of forbidden) {
    if (u < 0 || u >= n || v < 0 || v >= n || u === v) {
      throw new Error(`Cạnh cấm (${u}, ${v}) không hợp lệ.`);
    }
  }
  if (cost) {
    if (cost.length !== n || cost.some((r) => r.length !== n)) {
      throw new Error("Ma trận chi phí phải là ma trận vuông kích thước n × n.");
    }
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (cost[i][j] < 0) throw new Error("Ma trận chi phí không được âm.");
        if (i !== j && Math.abs(cost[i][j] - cost[j][i]) > 1e-6) {
          throw new Error("Ma trận chi phí phải đối xứng.");
        }
      }
    }
  }
}

function prepareGraph(req) {
  const pts = req.points.map((p) => ({
    name: String(p.name).trim(),
    lat: Number(p.lat),
    lon: Number(p.lon),
  }));
  const forbidden = (req.forbidden || []).map(([u, v]) => [Number(u), Number(v)]);
  const cost = req.cost_matrix || null;
  validateGraphInput(pts, forbidden, cost);

  const terrain =
    req.use_default_terrain && !req.terrain
      ? Object.fromEntries(
          Array.from(DEFAULT_MOUNTAIN_PROVINCES, (name) => [
            name,
            Number(req.terrain_factor || 1.3),
          ])
        )
      : req.terrain || null;

  const forbSet = new Set(forbidden.map(([u, v]) => edgeKey(u, v)));
  const edges = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (forbSet.has(edgeKey(i, j))) continue;
      let w;
      if (cost) {
        w = Number(cost[i][j]);
      } else {
        w = haversine(pts[i].lat, pts[i].lon, pts[j].lat, pts[j].lon);
        if (terrain) {
          w *= Math.max(terrain[pts[i].name] || 1.0, terrain[pts[j].name] || 1.0);
        }
      }
      edges.push([w, i, j]);
    }
  }
  const { connected, bridges } = analyze(n, edges);
  return { pts, edges, connected, bridges, forbSet };
}

class DSU {
  constructor(n) {
    this.p = Array.from({ length: n }, (_, i) => i);
    this.r = new Array(n).fill(0);
  }
  find(x) {
    while (this.p[x] !== x) {
      this.p[x] = this.p[this.p[x]];
      x = this.p[x];
    }
    return x;
  }
  union(a, b) {
    let ra = this.find(a);
    let rb = this.find(b);
    if (ra === rb) return false;
    if (this.r[ra] < this.r[rb]) [ra, rb] = [rb, ra];
    this.p[rb] = ra;
    if (this.r[ra] === this.r[rb]) this.r[ra] += 1;
    return true;
  }
}

function kruskal(n, edges, trace = false) {
  const dsu = new DSU(n);
  const tree = [];
  const steps = [];
  let total = 0;
  const sorted = [...edges].sort(cmpEdge);
  for (const e of sorted) {
    const [w, u, v] = e;
    const ok = dsu.union(u, v);
    if (trace) steps.push({ edge: [u, v], w, accepted: ok });
    if (ok) {
      tree.push(e);
      total += w;
      if (tree.length === n - 1) break;
    }
  }
  return { total, tree, steps };
}

class MinHeap {
  constructor() {
    this.a = [];
  }
  get length() {
    return this.a.length;
  }
  push(item) {
    const a = this.a;
    a.push(item);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (cmpEdge(a[p], a[i]) <= 0) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop() {
    const a = this.a;
    const top = a[0];
    const last = a.pop();
    if (a.length > 0) {
      a[0] = last;
      let i = 0;
      const n = a.length;
      while (true) {
        let best = i;
        const l = i * 2 + 1;
        const r = l + 1;
        if (l < n && cmpEdge(a[l], a[best]) < 0) best = l;
        if (r < n && cmpEdge(a[r], a[best]) < 0) best = r;
        if (best === i) break;
        [a[i], a[best]] = [a[best], a[i]];
        i = best;
      }
    }
    return top;
  }
}

function prim(n, edges, start = 0, trace = false) {
  const adj = Array.from({ length: n }, () => []);
  for (const [w, u, v] of edges) {
    adj[u].push([w, v]);
    adj[v].push([w, u]);
  }
  const seen = new Array(n).fill(false);
  const heap = new MinHeap();
  const tree = [];
  const steps = [];
  let total = 0;
  seen[start] = true;
  for (const [w, v] of adj[start]) heap.push([w, start, v]);
  while (heap.length > 0 && tree.length < n - 1) {
    const [w, u, v] = heap.pop();
    if (seen[v]) continue;
    seen[v] = true;
    tree.push([w, u, v]);
    total += w;
    if (trace) steps.push({ edge: [u, v], w, accepted: true });
    for (const [w2, x] of adj[v]) {
      if (!seen[x]) heap.push([w2, v, x]);
    }
  }
  return { total, tree, steps };
}

function primDense(n, edges, start = 0, trace = false) {
  const mat = Array.from({ length: n }, () => new Float64Array(n).fill(Infinity));
  for (const [w, u, v] of edges) {
    if (w < mat[u][v]) {
      mat[u][v] = w;
      mat[v][u] = w;
    }
  }
  const dist = new Float64Array(n).fill(Infinity);
  const parent = new Int32Array(n).fill(-1);
  const seen = new Uint8Array(n);
  dist[start] = 0;
  const tree = [];
  const steps = [];
  let total = 0;

  for (let iter = 0; iter < n; iter++) {
    let u = -1;
    let best = Infinity;
    for (let i = 0; i < n; i++) {
      if (!seen[i] && dist[i] < best) {
        best = dist[i];
        u = i;
      }
    }
    if (u === -1) break;
    seen[u] = 1;
    if (parent[u] !== -1) {
      tree.push([best, parent[u], u]);
      total += best;
      if (trace) steps.push({ edge: [parent[u], u], w: best, accepted: true });
    }
    const row = mat[u];
    for (let v = 0; v < n; v++) {
      if (!seen[v] && row[v] < dist[v]) {
        dist[v] = row[v];
        parent[v] = u;
      }
    }
  }
  return { total, tree, steps };
}

function analyze(n, edges) {
  const adj = Array.from({ length: n }, () => []);
  for (let idx = 0; idx < edges.length; idx++) {
    const [, u, v] = edges[idx];
    adj[u].push([v, idx]);
    adj[v].push([u, idx]);
  }
  const disc = new Int32Array(n).fill(-1);
  const low = new Int32Array(n);
  const size = new Int32Array(n).fill(1);
  const pe = new Int32Array(n).fill(-1);
  const ptr = new Int32Array(n);
  const par = new Int32Array(n).fill(-1);
  const bridges = [];
  let timer = 1;
  disc[0] = 0;
  low[0] = 0;
  const stack = [0];

  while (stack.length > 0) {
    const u = stack[stack.length - 1];
    if (ptr[u] < adj[u].length) {
      const [v, idx] = adj[u][ptr[u]++];
      if (idx === pe[u]) continue;
      if (disc[v] === -1) {
        disc[v] = low[v] = timer++;
        par[v] = u;
        pe[v] = idx;
        stack.push(v);
      } else if (disc[v] < low[u]) {
        low[u] = disc[v];
      }
    } else {
      stack.pop();
      const p = par[u];
      if (p !== -1) {
        if (low[u] < low[p]) low[p] = low[u];
        size[p] += size[u];
        if (low[u] > disc[p]) {
          bridges.push([pe[u], Math.min(size[u], n - size[u])]);
        }
      }
    }
  }
  let connected = true;
  for (let i = 0; i < n; i++) {
    if (disc[i] === -1) {
      connected = false;
      break;
    }
  }
  return { connected, bridges };
}

function isTwoEdgeConnected(n, edges) {
  const { connected, bridges } = analyze(n, edges);
  return connected && bridges.length === 0;
}

function damageProfile(n, edges) {
  const { bridges } = analyze(n, edges);
  const prof = new Int32Array(edges.length);
  for (const [idx, s] of bridges) prof[idx] = s;
  return prof;
}

function disconnectedNodes(n, edges, cutIdx) {
  const adj = Array.from({ length: n }, () => []);
  for (let idx = 0; idx < edges.length; idx++) {
    if (idx === cutIdx) continue;
    const [, u, v] = edges[idx];
    adj[u].push(v);
    adj[v].push(u);
  }
  const vis = new Uint8Array(n);
  const comps = [];
  for (let s = 0; s < n; s++) {
    if (vis[s]) continue;
    const comp = [];
    const q = [s];
    vis[s] = 1;
    for (let qi = 0; qi < q.length; qi++) {
      const u = q[qi];
      comp.push(u);
      for (const v of adj[u]) {
        if (!vis[v]) {
          vis[v] = 1;
          q.push(v);
        }
      }
    }
    comp.sort((a, b) => a - b);
    comps.push(comp);
  }
  comps.sort((a, b) => b.length - a.length || a[0] - b[0]);
  const mainComp = comps[0] || [];
  const disconnected = comps
    .slice(1)
    .flat()
    .sort((a, b) => a - b);
  return { mainComp, disconnected };
}

function lowerBound(n, tree, allEdges) {
  const mstW = tree.reduce((s, e) => s + e[0], 0);
  const inc = Array.from({ length: n }, () => []);
  for (const [w, u, v] of allEdges) {
    inc[u].push(w);
    inc[v].push(w);
  }
  let degSum = 0;
  for (const ws of inc) {
    ws.sort((a, b) => a - b);
    degSum += ws[0] + ws[1];
  }
  return Math.max(mstW, 0.5 * degSum);
}

function prune(n, baseEdges, addedEdges) {
  let kept = [...addedEdges];
  const order = [...addedEdges].sort((a, b) => b[0] - a[0]);
  for (const cand of order) {
    const trial = kept.filter((e) => e !== cand);
    if (isTwoEdgeConnected(n, [...baseEdges, ...trial])) {
      kept = trial;
    }
  }
  return kept;
}

function leafLink(n, pts, tree, allEdges, root = 0, doPrune = true) {
  const adj = Array.from({ length: n }, () => []);
  for (const [, u, v] of tree) {
    adj[u].push(v);
    adj[v].push(u);
  }
  for (let u = 0; u < n; u++) {
    adj[u].sort((a, b) => pts[b].lat - pts[a].lat || pts[a].lon - pts[b].lon);
  }
  const leaves = [];
  const vis = new Uint8Array(n);
  const stack = [[root, -1]];
  while (stack.length > 0) {
    const [u, p] = stack.pop();
    if (vis[u]) continue;
    vis[u] = 1;
    if (adj[u].length === 1) leaves.push(u);
    for (let i = adj[u].length - 1; i >= 0; i--) {
      const v = adj[u][i];
      if (v !== p && !vis[v]) stack.push([v, u]);
    }
  }
  const edgeMap = new Map();
  for (const e of allEdges) edgeMap.set(edgeKey(e[1], e[2]), e);
  const have = new Set(tree.map((e) => edgeKey(e[1], e[2])));
  let added = [];
  if (leaves.length >= 2) {
    const pairs =
      leaves.length === 2
        ? [[leaves[0], leaves[1]]]
        : leaves.map((u, i) => [u, leaves[(i + 1) % leaves.length]]);
    for (const [u, v] of pairs) {
      const k = edgeKey(u, v);
      if (!have.has(k) && edgeMap.has(k)) {
        added.push(edgeMap.get(k));
        have.add(k);
      }
    }
  }
  if (doPrune) added = prune(n, tree, added);
  const H = [...tree, ...added];
  return { total: H.reduce((s, e) => s + e[0], 0), H, added };
}

function bridgeTreeComponents(n, edges, bridgeIndices) {
  const isBr = new Set(bridgeIndices);
  const adj = Array.from({ length: n }, () => []);
  for (let idx = 0; idx < edges.length; idx++) {
    if (isBr.has(idx)) continue;
    const [, u, v] = edges[idx];
    adj[u].push(v);
    adj[v].push(u);
  }
  const comp = new Int32Array(n).fill(-1);
  let cid = 0;
  for (let s = 0; s < n; s++) {
    if (comp[s] !== -1) continue;
    const q = [s];
    comp[s] = cid;
    for (let qi = 0; qi < q.length; qi++) {
      const u = q[qi];
      for (const v of adj[u]) {
        if (comp[v] === -1) {
          comp[v] = cid;
          q.push(v);
        }
      }
    }
    cid += 1;
  }
  const tadj = Array.from({ length: cid }, () => []);
  for (const idx of bridgeIndices) {
    const [, u, v] = edges[idx];
    const cu = comp[u];
    const cv = comp[v];
    if (cu !== cv) {
      tadj[cu].push(cv);
      tadj[cv].push(cu);
    }
  }
  const dist = [];
  for (let s = 0; s < cid; s++) {
    const d = new Int32Array(cid).fill(-1);
    d[s] = 0;
    const q = [s];
    for (let qi = 0; qi < q.length; qi++) {
      const u = q[qi];
      for (const v of tadj[u]) {
        if (d[v] === -1) {
          d[v] = d[u] + 1;
          q.push(v);
        }
      }
    }
    dist.push(d);
  }
  return { comp, dist };
}

function greedyCover(n, tree, allEdges, doPrune = true) {
  const H = [...tree];
  const have = new Set(H.map((e) => edgeKey(e[1], e[2])));
  let added = [];
  while (true) {
    const { connected, bridges } = analyze(n, H);
    if (!connected) throw new Error("Đồ thị không liên thông.");
    if (bridges.length === 0) break;
    const { comp, dist } = bridgeTreeComponents(
      n,
      H,
      bridges.map((b) => b[0])
    );
    let bestEdge = null;
    let bestKey = null;
    for (const e of allEdges) {
      const [w, u, v] = e;
      if (have.has(edgeKey(u, v))) continue;
      const cov = dist[comp[u]][comp[v]];
      if (cov >= 1) {
        const key = [w / cov, w, u, v];
        if (
          !bestKey ||
          key[0] < bestKey[0] ||
          (key[0] === bestKey[0] &&
            (key[1] < bestKey[1] ||
              (key[1] === bestKey[1] &&
                (key[2] < bestKey[2] ||
                  (key[2] === bestKey[2] && key[3] < bestKey[3])))))
        ) {
          bestKey = key;
          bestEdge = e;
        }
      }
    }
    if (!bestEdge) throw new Error("Không đủ cạnh ứng viên để 2-liên thông cạnh.");
    H.push(bestEdge);
    added.push(bestEdge);
    have.add(edgeKey(bestEdge[1], bestEdge[2]));
  }
  if (doPrune) added = prune(n, tree, added);
  const res = [...tree, ...added];
  return { total: res.reduce((s, e) => s + e[0], 0), H: res, added };
}

function balance(n, tree, allEdges, r) {
  const H = [...tree];
  const have = new Set(H.map((e) => edgeKey(e[1], e[2])));
  const hist = [];
  for (let step = 0; step < r; step++) {
    let best = null;
    let bkey = null;
    for (const e of allEdges) {
      if (have.has(edgeKey(e[1], e[2]))) continue;
      H.push(e);
      const prof = damageProfile(n, H);
      H.pop();
      let mx = 0;
      let sm = 0;
      for (let i = 0; i < prof.length; i++) {
        if (prof[i] > mx) mx = prof[i];
        sm += prof[i];
      }
      if (
        !bkey ||
        mx < bkey[0] ||
        (mx === bkey[0] && (sm < bkey[1] || (sm === bkey[1] && e[0] < bkey[2])))
      ) {
        best = e;
        bkey = [mx, sm, e[0]];
      }
    }
    if (!best) break;
    H.push(best);
    have.add(edgeKey(best[1], best[2]));
    hist.push(best);
  }
  return { H, hist };
}

function balanceCostAware(n, tree, allEdges, r) {
  const H = [...tree];
  const have = new Set(H.map((e) => edgeKey(e[1], e[2])));
  const hist = [];
  let curSum = damageProfile(n, H).reduce((s, v) => s + v, 0);
  for (let step = 0; step < r; step++) {
    let best = null;
    let bestSum = curSum;
    let bkey = null;
    for (const e of allEdges) {
      if (have.has(edgeKey(e[1], e[2]))) continue;
      H.push(e);
      const prof = damageProfile(n, H);
      H.pop();
      let newSum = 0;
      for (let i = 0; i < prof.length; i++) newSum += prof[i];
      const gain = curSum - newSum;
      if (gain <= 0) continue;
      const ratio = e[0] / gain;
      if (!bkey || ratio < bkey[0] || (ratio === bkey[0] && e[0] < bkey[1])) {
        best = e;
        bestSum = newSum;
        bkey = [ratio, e[0]];
      }
    }
    if (!best) break;
    H.push(best);
    have.add(edgeKey(best[1], best[2]));
    hist.push(best);
    curSum = bestSum;
  }
  return { H, hist };
}

function kNearestUnion(n, tree, allEdges, k = 3) {
  const adj = Array.from({ length: n }, () => []);
  for (const e of allEdges) {
    adj[e[1]].push(e);
    adj[e[2]].push(e);
  }
  const have = new Set(tree.map((e) => edgeKey(e[1], e[2])));
  const H = [...tree];
  for (let u = 0; u < n; u++) {
    const top = adj[u].sort(cmpEdge).slice(0, k);
    for (const e of top) {
      const key = edgeKey(e[1], e[2]);
      if (!have.has(key)) {
        have.add(key);
        H.push(e);
      }
    }
  }
  return H;
}

function edgeToDict(e, pts) {
  const [w, u, v] = e;
  return {
    u,
    v,
    w: round(w, 6),
    from_name: pts[u].name,
    to_name: pts[v].name,
  };
}

function edgeToTuple(e) {
  return [e[1], e[2], round(e[0], 6)];
}

export const localEngine = {
  getDefaultData: async () => ({
    points: DEFAULT_PROVINCES.map((p, id) => ({ id, ...p })),
    mountain_provinces: Array.from(DEFAULT_MOUNTAIN_PROVINCES).sort(),
  }),

  buildGraph: async (req) => {
    const { pts, edges, connected, bridges, forbSet } = prepareGraph(req);
    return {
      num_points: pts.length,
      num_edges: edges.length,
      connected,
      num_bridges: bridges.length,
      forbidden_count: forbSet.size,
      points: pts.map((p, id) => ({ id, ...p })),
      edges: edges.map(edgeToTuple),
    };
  },

  computeMst: async (req) => {
    const { pts, edges, connected } = prepareGraph(req);
    if (!connected) {
      throw new Error("Đồ thị không liên thông (có đỉnh bị cô lập do cạnh cấm).");
    }
    const n = pts.length;
    const start = Math.max(0, Math.min(req.start || 0, n - 1));
    const res =
      req.algo === "prim"
        ? prim(n, edges, start, !!req.trace)
        : req.algo === "prim_dense"
        ? primDense(n, edges, start, !!req.trace)
        : kruskal(n, edges, !!req.trace);

    const deg = new Int32Array(n);
    for (const [, u, v] of res.tree) {
      deg[u]++;
      deg[v]++;
    }
    let maxDeg = 0;
    let maxNode = 0;
    let numLeaves = 0;
    for (let i = 0; i < n; i++) {
      if (deg[i] === 1) numLeaves++;
      if (deg[i] > maxDeg) {
        maxDeg = deg[i];
        maxNode = i;
      }
    }
    const lb = lowerBound(n, res.tree, edges);
    return {
      algo: req.algo || "kruskal",
      total_km: round(res.total, 6),
      lower_bound_km: round(lb, 6),
      num_edges: res.tree.length,
      num_leaves: numLeaves,
      max_degree: maxDeg,
      max_degree_node: pts[maxNode]?.name || "",
      edges: res.tree.map(edgeToTuple),
      edge_details: res.tree.map((e) => edgeToDict(e, pts)),
      ...(req.trace
        ? {
            steps: res.steps.map((s) => ({
              edge: s.edge,
              w: round(s.w, 6),
              accepted: !!s.accepted,
              from_name: pts[s.edge[0]].name,
              to_name: pts[s.edge[1]].name,
            })),
          }
        : {}),
    };
  },

  computeTwoEdge: async (req) => {
    const { pts, edges, connected } = prepareGraph(req);
    if (!connected) throw new Error("Đồ thị không liên thông.");
    const n = pts.length;
    const { total: mstW, tree } = kruskal(n, edges);
    const out =
      req.method === "leaf"
        ? leafLink(n, pts, tree, edges, 0, req.do_prune !== false)
        : greedyCover(n, tree, edges, req.do_prune !== false);
    const lb = lowerBound(n, tree, edges);
    const { bridges } = analyze(n, out.H);
    return {
      method: req.method || "greedy",
      mst_total_km: round(mstW, 6),
      total_km: round(out.total, 6),
      increase_pct: mstW > 0 ? round((out.total / mstW - 1) * 100, 2) : 0,
      lower_bound_km: round(lb, 6),
      ratio_to_lb: lb > 0 ? round(out.total / lb, 3) : 1,
      num_edges: out.H.length,
      num_added: out.added.length,
      num_bridges: bridges.length,
      mst_edges: tree.map(edgeToTuple),
      added_edges: out.added.map(edgeToTuple),
      added_details: out.added.map((e) => edgeToDict(e, pts)),
      edges: out.H.map(edgeToTuple),
    };
  },

  simulateFailure: async (req) => {
    const { pts, edges: allEdges, connected } = prepareGraph(req);
    if (!connected) throw new Error("Đồ thị không liên thông.");
    const n = pts.length;
    const { tree } = kruskal(n, allEdges);

    let planEdges;
    if (req.plan === "balance") {
      planEdges = balance(n, tree, allEdges, req.r ?? 3).H;
    } else if (req.plan === "leaf") {
      planEdges = leafLink(n, pts, tree, allEdges, 0).H;
    } else if (req.plan === "greedy") {
      planEdges = greedyCover(n, tree, allEdges).H;
    } else {
      planEdges = [...tree];
    }

    const prof = damageProfile(n, planEdges);
    const { bridges } = analyze(n, planEdges);
    let dMax = 0;
    let dSum = 0;
    for (let i = 0; i < prof.length; i++) {
      if (prof[i] > dMax) dMax = prof[i];
      dSum += prof[i];
    }
    const dAvg = planEdges.length > 0 ? dSum / planEdges.length : 0;

    let cutResult = null;
    if (req.cut_edge_index !== null && req.cut_edge_index !== undefined) {
      const idx = req.cut_edge_index;
      if (idx >= 0 && idx < planEdges.length) {
        const { mainComp, disconnected } = disconnectedNodes(n, planEdges, idx);
        cutResult = {
          cut_edge_index: idx,
          edge: edgeToDict(planEdges[idx], pts),
          is_bridge: disconnected.length > 0,
          disconnected_count: disconnected.length,
          disconnected_ids: disconnected,
          disconnected_names: disconnected.map((i) => pts[i].name),
          main_component_size: mainComp.length,
        };
      }
    }

    const profileItems = planEdges.map((e, idx) => ({
      index: idx,
      u: e[1],
      v: e[2],
      w: round(e[0], 6),
      from_name: pts[e[1]].name,
      to_name: pts[e[2]].name,
      damage: prof[idx],
      is_bridge: prof[idx] > 0,
    }));
    const topCritical = [...profileItems]
      .sort((a, b) => b.damage - a.damage || b.w - a.w)
      .slice(0, 10);

    return {
      plan: req.plan || "mst",
      num_edges: planEdges.length,
      num_bridges: bridges.length,
      d_max: dMax,
      sum_d: dSum,
      d_avg: round(dAvg, 2),
      cut_result: cutResult,
      profile: profileItems,
      top_critical: topCritical,
    };
  },

  computeBalance: async (req) => {
    const { pts, edges: allEdges, connected } = prepareGraph(req);
    if (!connected) throw new Error("Đồ thị không liên thông.");
    const n = pts.length;
    const { total: mstW, tree } = kruskal(n, allEdges);
    const maxR = Math.min(Math.max(req.max_r || 10, req.r || 0), allEdges.length - tree.length);
    const mode = req.mode || "f5";
    const { hist } =
      mode === "f5b"
        ? balanceCostAware(n, tree, allEdges, maxR)
        : balance(n, tree, allEdges, maxR);

    const H = [...tree];
    const curve = [];
    for (let r = 0; r <= hist.length; r++) {
      if (r > 0) H.push(hist[r - 1]);
      const total = H.reduce((s, e) => s + e[0], 0);
      const { bridges } = analyze(n, H);
      const prof = damageProfile(n, H);
      let dMax = 0;
      let dSum = 0;
      for (let i = 0; i < prof.length; i++) {
        if (prof[i] > dMax) dMax = prof[i];
        dSum += prof[i];
      }
      curve.push({
        r,
        num_edges: H.length,
        total_km: round(total, 4),
        ratio: mstW > 0 ? round(total / mstW, 4) : 1,
        ratio_pct: mstW > 0 ? round((total / mstW - 1) * 100, 4) : 0,
        bridges: bridges.length,
        d_max: dMax,
        sum_d: dSum,
        d_avg: H.length > 0 ? round(dSum / H.length, 4) : 0,
        added_edge: r > 0 ? edgeToDict(hist[r - 1], pts) : null,
      });
    }

    const selR = Math.min(req.r ?? 3, hist.length);
    const selPoint = curve[selR];
    return {
      mode,
      r: selR,
      mst_total_km: round(mstW, 6),
      total_km: selPoint.total_km,
      increase_pct: round(selPoint.ratio_pct, 2),
      num_edges: selPoint.num_edges,
      num_bridges: selPoint.bridges,
      d_max: selPoint.d_max,
      sum_d: selPoint.sum_d,
      d_avg: round(selPoint.d_avg, 2),
      mst_edges: tree.map(edgeToTuple),
      added_edges: hist.slice(0, selR).map(edgeToTuple),
      added_details: hist.slice(0, selR).map((e) => edgeToDict(e, pts)),
      curve,
    };
  },

  comparePlans: async (req) => {
    const { pts, edges: allEdges, connected } = prepareGraph(req);
    if (!connected) throw new Error("Đồ thị không liên thông.");
    const n = pts.length;
    const { total: mstW, tree } = kruskal(n, allEdges);
    const lb = lowerBound(n, tree, allEdges);
    const rVals = (req.r_values || [3, 6]).filter((r) => r >= 1).slice(0, 2);
    if (!rVals.length) rVals.push(3, 6);

    const plans = [["A: MST", tree, "mst"]];
    rVals.forEach((r, idx) => {
      plans.push([
        `${idx === 0 ? "B" : "C"}: MST + ${r} cạnh (F5)`,
        balance(n, tree, allEdges, r).H,
        `balance_${r}`,
      ]);
    });
    plans.push(["D: 2-ECSS H1 (nối lá + tỉa)", leafLink(n, pts, tree, allEdges, 0).H, "leaf"]);
    plans.push(["E: 2-ECSS H2 (tham lam + tỉa)", greedyCover(n, tree, allEdges).H, "greedy"]);
    plans.push(["F: MST ∪ 3-NN", kNearestUnion(n, tree, allEdges, 3), "knn3"]);
    rVals.forEach((r) => {
      plans.push([
        `G: MST + ${r} cạnh (F5b)`,
        balanceCostAware(n, tree, allEdges, r).H,
        `f5b_${r}`,
      ]);
    });

    return {
      mst_total_km: round(mstW, 6),
      lower_bound_km: round(lb, 1),
      plans: plans.map(([name, edgeList, key]) => {
        const total = edgeList.reduce((s, e) => s + e[0], 0);
        const { bridges } = analyze(n, edgeList);
        const prof = damageProfile(n, edgeList);
        let dMax = 0;
        let dSum = 0;
        for (let i = 0; i < prof.length; i++) {
          if (prof[i] > dMax) dMax = prof[i];
          dSum += prof[i];
        }
        return {
          key,
          name,
          num_edges: edgeList.length,
          total_km: round(total, 1),
          ratio_pct: round((total / mstW - 1) * 100, 1),
          bridges: bridges.length,
          d_max: dMax,
          d_avg: round(edgeList.length > 0 ? dSum / edgeList.length : 0, 2),
          edges: edgeList.map(edgeToTuple),
        };
      }),
    };
  },
};
