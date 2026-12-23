import { localEngine } from "./engine.js";

const API_BASE = import.meta.env.VITE_API_BASE || "";
const FORCE_STATIC =
  import.meta.env.VITE_STATIC === "true" ||
  (typeof window !== "undefined" && window.location.hostname.endsWith("github.io"));

let backendAvailable = FORCE_STATIC ? false : null;

async function checkBackend() {
  if (backendAvailable !== null) return backendAvailable;
  try {
    const res = await fetch(`${API_BASE}/api/health`, { method: "GET" });
    const ct = res.headers.get("content-type") || "";
    backendAvailable = res.ok && ct.includes("application/json");
  } catch {
    backendAvailable = false;
  }
  return backendAvailable;
}

async function callApi(path, body, fallbackFn) {
  const useBackend = await checkBackend();
  if (!useBackend) {
    return fallbackFn(body);
  }
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    method: body ? "POST" : "GET",
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Lỗi máy chủ (${res.status})`);
  }
  return data;
}

export const api = {
  getDefaultData: () =>
    callApi("/api/default-data", null, () => localEngine.getDefaultData()),
  buildGraph: (payload) =>
    callApi("/api/graph", payload, (p) => localEngine.buildGraph(p)),
  computeMst: (payload) =>
    callApi("/api/mst", payload, (p) => localEngine.computeMst(p)),
  computeTwoEdge: (payload) =>
    callApi("/api/two-edge", payload, (p) => localEngine.computeTwoEdge(p)),
  simulateFailure: (payload) =>
    callApi("/api/failure", payload, (p) => localEngine.simulateFailure(p)),
  computeBalance: (payload) =>
    callApi("/api/balance", payload, (p) => localEngine.computeBalance(p)),
  comparePlans: (payload) =>
    callApi("/api/compare", payload, (p) => localEngine.comparePlans(p)),
};
