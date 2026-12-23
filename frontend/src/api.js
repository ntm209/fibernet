const API_BASE = import.meta.env.VITE_API_BASE || "";

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Lỗi máy chủ (${res.status})`);
  }
  return data;
}

export const api = {
  getDefaultData: () => request("/api/default-data"),
  buildGraph: (payload) =>
    request("/api/graph", { method: "POST", body: JSON.stringify(payload) }),
  computeMst: (payload) =>
    request("/api/mst", { method: "POST", body: JSON.stringify(payload) }),
  computeTwoEdge: (payload) =>
    request("/api/two-edge", { method: "POST", body: JSON.stringify(payload) }),
  simulateFailure: (payload) =>
    request("/api/failure", { method: "POST", body: JSON.stringify(payload) }),
  computeBalance: (payload) =>
    request("/api/balance", { method: "POST", body: JSON.stringify(payload) }),
  comparePlans: (payload) =>
    request("/api/compare", { method: "POST", body: JSON.stringify(payload) }),
};
