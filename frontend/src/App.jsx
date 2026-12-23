import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Network,
  MapPin,
  GitBranch,
  ShieldAlert,
  SlidersHorizontal,
  BarChart3,
} from "lucide-react";
import { api } from "./api.js";
import PlanLayer from "./components/PlanLayer.jsx";
import PointEditor from "./components/PointEditor.jsx";
import StepPlayer from "./components/StepPlayer.jsx";
import FailurePanel from "./components/FailurePanel.jsx";
import BalanceSlider from "./components/BalanceSlider.jsx";
import CompareTable from "./components/CompareTable.jsx";

function edgeKey(u, v) {
  return u < v ? `${u}-${v}` : `${v}-${u}`;
}

export default function App() {
  const [activeTab, setActiveTab] = useState("mst");
  const [points, setPoints] = useState([]);
  const [forbidden, setForbidden] = useState([]);
  const [costMatrix, setCostMatrix] = useState(null);
  const [useDefaultTerrain, setUseDefaultTerrain] = useState(false);
  const [terrainFactor, setTerrainFactor] = useState(1.3);
  const [addMode, setAddMode] = useState(false);

  const [algo, setAlgo] = useState("kruskal");
  const [twoEdgeMethod, setTwoEdgeMethod] = useState("greedy");
  const [showTwoEdge, setShowTwoEdge] = useState(false);

  const [traceCursor, setTraceCursor] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(180);

  const [failurePlan, setFailurePlan] = useState("mst");
  const [failureR, setFailureR] = useState(3);
  const [cutEdgeIndex, setCutEdgeIndex] = useState(null);

  const [balanceR, setBalanceR] = useState(3);
  const [balanceMode, setBalanceMode] = useState("f5");

  const [mstData, setMstData] = useState(null);
  const [twoEdgeData, setTwoEdgeData] = useState(null);
  const [failureData, setFailureData] = useState(null);
  const [balanceData, setBalanceData] = useState(null);
  const [compareData, setCompareData] = useState(null);
  const [selectedCompareKey, setSelectedCompareKey] = useState(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const defaultPointsRef = useRef([]);

  const basePayload = useMemo(
    () => ({
      points: points.map(({ name, lat, lon }) => ({ name, lat, lon })),
      forbidden,
      cost_matrix: costMatrix,
      use_default_terrain: useDefaultTerrain,
      terrain_factor: terrainFactor,
    }),
    [points, forbidden, costMatrix, useDefaultTerrain, terrainFactor]
  );

  // Load 63 provinces initially
  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const data = await api.getDefaultData();
        const pts = data.points.map(({ name, lat, lon }) => ({ name, lat, lon }));
        defaultPointsRef.current = pts;
        setPoints(pts);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // Recompute MST & Two-Edge when graph or algorithm changes
  useEffect(() => {
    if (points.length < 3) return;
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError("");
        const mst = await api.computeMst({
          ...basePayload,
          algo,
          trace: true,
        });
        if (cancelled) return;
        setMstData(mst);
        const two = await api.computeTwoEdge({
          ...basePayload,
          method: twoEdgeMethod,
          do_prune: true,
        });
        if (cancelled) return;
        setTwoEdgeData(two);
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [basePayload, algo, twoEdgeMethod, points.length]);

  // StepPlayer animation timer
  useEffect(() => {
    if (!isPlaying || !mstData?.steps?.length) return;
    const timer = setInterval(() => {
      setTraceCursor((prev) => {
        if (prev >= mstData.steps.length) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, speedMs);
    return () => clearInterval(timer);
  }, [isPlaying, speedMs, mstData]);

  // Compute failure analysis when needed
  const fetchFailure = useCallback(
    async (overrideCutIdx = undefined) => {
      if (points.length < 3) return;
      try {
        setLoading(true);
        setError("");
        const idxToCut = overrideCutIdx !== undefined ? overrideCutIdx : cutEdgeIndex;
        const data = await api.simulateFailure({
          ...basePayload,
          plan: failurePlan,
          r: failureR,
          cut_edge_index: idxToCut,
        });
        setFailureData(data);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    },
    [basePayload, failurePlan, failureR, cutEdgeIndex, points.length]
  );

  useEffect(() => {
    if (activeTab === "failure" && points.length >= 3) {
      fetchFailure();
    }
  }, [activeTab, failurePlan, failureR, basePayload, points.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Compute balance curve once per graph & mode; slider r slices instantly on client
  useEffect(() => {
    if (activeTab !== "balance" || points.length < 3) return;
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError("");
        const data = await api.computeBalance({
          ...basePayload,
          r: 10,
          max_r: 10,
          mode: balanceMode,
        });
        if (!cancelled) setBalanceData(data);
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeTab, balanceMode, basePayload, points.length]);

  const activeBalanceView = useMemo(() => {
    if (!balanceData) return null;
    const maxR = Math.max(0, balanceData.curve.length - 1);
    const r = Math.min(balanceR, maxR);
    const point = balanceData.curve[r];
    const addedDetails = balanceData.added_details.slice(0, r);
    const addedEdges = balanceData.added_edges.slice(0, r);
    return {
      ...balanceData,
      r,
      total_km: point.total_km,
      increase_pct: point.ratio_pct,
      num_edges: point.num_edges,
      num_bridges: point.bridges,
      d_max: point.d_max,
      sum_d: point.sum_d,
      d_avg: point.d_avg,
      added_edges: addedEdges,
      added_details: addedDetails,
    };
  }, [balanceData, balanceR]);

  // Compute comparison table when needed
  const fetchCompare = useCallback(async () => {
    if (points.length < 3) return;
    try {
      setLoading(true);
      setError("");
      const data = await api.comparePlans({
        ...basePayload,
        r_values: [3, 6],
      });
      setCompareData(data);
      setSelectedCompareKey((prev) => prev || "greedy");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [basePayload, points.length]);

  useEffect(() => {
    if (activeTab === "compare" && points.length >= 3) {
      fetchCompare();
    }
  }, [activeTab, basePayload, points.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Determine which edges & disconnected nodes are currently displayed on the map
  const mapLayers = useMemo(() => {
    const mstEdges = mstData?.edges || [];
    const mstSet = new Set(mstEdges.map(([u, v]) => edgeKey(u, v)));

    if (activeTab === "mst" || activeTab === "data") {
      return {
        baseEdges: mstEdges,
        addedEdges: showTwoEdge && twoEdgeData ? twoEdgeData.added_edges : [],
        cutEdgePair: null,
        disconnectedIds: [],
      };
    }

    if (activeTab === "failure" && failureData) {
      const base = [];
      const added = [];
      failureData.profile.forEach((p) => {
        const tuple = [p.u, p.v, p.w];
        if (mstSet.has(edgeKey(p.u, p.v))) base.push(tuple);
        else added.push(tuple);
      });
      const cut = failureData.cut_result;
      return {
        baseEdges: base,
        addedEdges: added,
        cutEdgePair: cut ? [cut.edge.u, cut.edge.v] : null,
        disconnectedIds: cut ? cut.disconnected_ids : [],
      };
    }

    if (activeTab === "balance" && activeBalanceView) {
      return {
        baseEdges: activeBalanceView.mst_edges,
        addedEdges: activeBalanceView.added_edges,
        cutEdgePair: null,
        disconnectedIds: [],
      };
    }

    if (activeTab === "compare" && compareData) {
      const chosen =
        compareData.plans.find((p) => p.key === selectedCompareKey) ||
        compareData.plans[0];
      if (chosen) {
        const base = [];
        const added = [];
        chosen.edges.forEach((e) => {
          if (mstSet.has(edgeKey(e[0], e[1]))) base.push(e);
          else added.push(e);
        });
        return {
          baseEdges: base,
          addedEdges: added,
          cutEdgePair: null,
          disconnectedIds: [],
        };
      }
    }

    return {
      baseEdges: mstEdges,
      addedEdges: [],
      cutEdgePair: null,
      disconnectedIds: [],
    };
  }, [
    activeTab,
    mstData,
    twoEdgeData,
    showTwoEdge,
    failureData,
    activeBalanceView,
    compareData,
    selectedCompareKey,
  ]);

  const handleMapClick = (lat, lon) => {
    const newPoint = {
      name: `Điểm ${points.length + 1}`,
      lat: Number(lat.toFixed(3)),
      lon: Number(lon.toFixed(3)),
    };
    setPoints((prev) => [...prev, newPoint]);
    setCostMatrix(null);
  };

  const handleEdgeClick = (u, v) => {
    if (activeTab !== "failure" || !failureData) return;
    const target = edgeKey(u, v);
    const found = failureData.profile.find((p) => edgeKey(p.u, p.v) === target);
    if (found) {
      setCutEdgeIndex(found.index);
      fetchFailure(found.index);
    }
  };

  const handleResetDefault = () => {
    setPoints([...defaultPointsRef.current]);
    setForbidden([]);
    setCostMatrix(null);
    setUseDefaultTerrain(false);
    setTerrainFactor(1.3);
    setCutEdgeIndex(null);
    setTraceCursor(0);
    setIsPlaying(false);
  };

  const activeTotalKm = useMemo(() => {
    if (activeTab === "balance" && activeBalanceView) return activeBalanceView.total_km;
    if ((activeTab === "mst" || activeTab === "data") && showTwoEdge && twoEdgeData) {
      return twoEdgeData.total_km;
    }
    if (activeTab === "compare" && compareData) {
      const p = compareData.plans.find((x) => x.key === selectedCompareKey);
      if (p) return p.total_km;
    }
    return mstData?.total_km ?? null;
  }, [activeTab, activeBalanceView, showTwoEdge, twoEdgeData, compareData, selectedCompareKey, mstData]);

  const activeDmax = useMemo(() => {
    if (activeTab === "balance" && activeBalanceView) return activeBalanceView.d_max;
    if (activeTab === "failure" && failureData) return failureData.d_max;
    if ((activeTab === "mst" || activeTab === "data") && showTwoEdge) return 0;
    if (activeTab === "compare" && compareData) {
      const p = compareData.plans.find((x) => x.key === selectedCompareKey);
      if (p) return p.d_max;
    }
    return null;
  }, [activeTab, activeBalanceView, failureData, showTwoEdge, compareData, selectedCompareKey]);

  const tabs = [
    { id: "data", label: "F1: Điểm", icon: MapPin },
    { id: "mst", label: "F2–F3", icon: GitBranch },
    { id: "failure", label: "F4: Sự cố", icon: ShieldAlert },
    { id: "balance", label: "F5: Cân bằng", icon: SlidersHorizontal },
    { id: "compare", label: "N2: So sánh", icon: BarChart3 },
  ];

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <Network size={20} />
          </div>
          <div>
            <h1>FiberNet – Thiết kế mạng cáp quang liên tỉnh</h1>
            <p>Toán rời rạc · Đề tài 31 · MST, 2-ECSS, Tarjan &amp; Cân bằng rủi ro</p>
          </div>
        </div>

        <div className="kpi-strip">
          <div className="kpi-pill">
            <span className="label">Điểm nút</span>
            <span className="value">{points.length} tỉnh</span>
          </div>
          <div className="kpi-pill">
            <span className="label">Chi phí đang xem</span>
            <span className="value">
              {activeTotalKm !== null ? `${activeTotalKm.toFixed(1)} km` : "–"}
            </span>
          </div>
          <div className={`kpi-pill ${activeDmax === 0 ? "good" : activeDmax >= 15 ? "warn" : ""}`}>
            <span className="label">d_max</span>
            <span className="value">
              {activeDmax !== null ? `${activeDmax} tỉnh` : loading ? "..." : "–"}
            </span>
          </div>
          <div className="kpi-pill">
            <span className="label">Cận dưới (LB)</span>
            <span className="value">
              {mstData ? `${mstData.lower_bound_km.toFixed(1)} km` : "–"}
            </span>
          </div>
        </div>
      </header>

      <main className="workspace">
        <aside className="sidebar">
          <nav className="tabs">
            {tabs.map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  className={`tab-btn ${activeTab === t.id ? "active" : ""}`}
                  onClick={() => {
                    setActiveTab(t.id);
                    if (t.id !== "data") setAddMode(false);
                    if (t.id !== "mst") setIsPlaying(false);
                  }}
                >
                  <Icon size={15} />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="panel-scroll">
            {error && <div className="alert alert-error">{error}</div>}
            {loading && !points.length && (
              <div className="alert alert-info">Đang tải dữ liệu 63 tỉnh/thành...</div>
            )}

            {activeTab === "data" && (
              <PointEditor
                points={points}
                setPoints={setPoints}
                forbidden={forbidden}
                setForbidden={setForbidden}
                useDefaultTerrain={useDefaultTerrain}
                setUseDefaultTerrain={setUseDefaultTerrain}
                terrainFactor={terrainFactor}
                setTerrainFactor={setTerrainFactor}
                costMatrix={costMatrix}
                setCostMatrix={setCostMatrix}
                addMode={addMode}
                setAddMode={setAddMode}
                onResetDefault={handleResetDefault}
                onError={setError}
              />
            )}

            {activeTab === "mst" && (
              <StepPlayer
                algo={algo}
                setAlgo={setAlgo}
                mstData={mstData}
                twoEdgeMethod={twoEdgeMethod}
                setTwoEdgeMethod={setTwoEdgeMethod}
                twoEdgeData={twoEdgeData}
                showTwoEdge={showTwoEdge}
                setShowTwoEdge={setShowTwoEdge}
                traceSteps={mstData?.steps || []}
                traceCursor={traceCursor}
                setTraceCursor={setTraceCursor}
                isPlaying={isPlaying}
                setIsPlaying={setIsPlaying}
                speedMs={speedMs}
                setSpeedMs={setSpeedMs}
              />
            )}

            {activeTab === "failure" && (
              <FailurePanel
                failurePlan={failurePlan}
                setFailurePlan={(plan) => {
                  setFailurePlan(plan);
                  setCutEdgeIndex(null);
                }}
                failureR={failureR}
                setFailureR={(val) => {
                  setFailureR(val);
                  setCutEdgeIndex(null);
                }}
                failureData={failureData}
                onSelectCutIndex={(idx) => {
                  setCutEdgeIndex(idx);
                  fetchFailure(idx);
                }}
                onScanAll={() => {
                  const worst = failureData?.top_critical?.[0]?.index ?? null;
                  setCutEdgeIndex(worst);
                  fetchFailure(worst);
                }}
              />
            )}

            {activeTab === "balance" && (
              <BalanceSlider
                r={balanceR}
                setR={setBalanceR}
                mode={balanceMode}
                setMode={setBalanceMode}
                balanceData={activeBalanceView}
              />
            )}

            {activeTab === "compare" && (
              <CompareTable
                compareData={compareData}
                selectedPlanKey={selectedCompareKey}
                onSelectPlan={(plan) => setSelectedCompareKey(plan.key)}
                onRefresh={fetchCompare}
              />
            )}
          </div>
        </aside>

        <PlanLayer
          points={points}
          baseEdges={mapLayers.baseEdges}
          addedEdges={mapLayers.addedEdges}
          forbidden={forbidden}
          traceSteps={activeTab === "mst" ? mstData?.steps : null}
          traceCursor={activeTab === "mst" ? traceCursor : 0}
          cutEdgePair={mapLayers.cutEdgePair}
          disconnectedIds={mapLayers.disconnectedIds}
          activeTab={activeTab}
          addMode={activeTab === "data" && addMode}
          onMapClick={handleMapClick}
          onEdgeClick={handleEdgeClick}
        />
      </main>
    </div>
  );
}
