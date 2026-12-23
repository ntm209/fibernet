import React from "react";
import { Play, Pause, RotateCcw, SkipBack, SkipForward } from "lucide-react";

export default function StepPlayer({
  algo,
  setAlgo,
  mstData,
  twoEdgeMethod,
  setTwoEdgeMethod,
  twoEdgeData,
  showTwoEdge,
  setShowTwoEdge,
  traceSteps,
  traceCursor,
  setTraceCursor,
  isPlaying,
  setIsPlaying,
  speedMs,
  setSpeedMs,
}) {
  const totalSteps = traceSteps?.length || 0;
  const currentStep = traceCursor > 0 && traceSteps ? traceSteps[traceCursor - 1] : null;

  return (
    <>
      <div className="card">
        <div className="card-title">Thuật toán cây khung nhỏ nhất (F2, T2)</div>
        <div className="seg-group" style={{ marginBottom: 10 }}>
          <button
            className={`seg-btn ${algo === "kruskal" ? "active" : ""}`}
            onClick={() => {
              setAlgo("kruskal");
              setIsPlaying(false);
              setTraceCursor(0);
            }}
          >
            Kruskal (DSU)
          </button>
          <button
            className={`seg-btn ${algo === "prim" ? "active" : ""}`}
            onClick={() => {
              setAlgo("prim");
              setIsPlaying(false);
              setTraceCursor(0);
            }}
          >
            Prim (Heap)
          </button>
          <button
            className={`seg-btn ${algo === "prim_dense" ? "active" : ""}`}
            onClick={() => {
              setAlgo("prim_dense");
              setIsPlaying(false);
              setTraceCursor(0);
            }}
          >
            Prim O(n²)
          </button>
        </div>

        {mstData && (
          <div className="stat-grid">
            <div className="stat-box">
              <div className="s-label">Tổng dài MST</div>
              <div className="s-val">{mstData.total_km.toFixed(1)} km</div>
            </div>
            <div className="stat-box">
              <div className="s-label">Số cạnh / lá</div>
              <div className="s-val">
                {mstData.num_edges} / {mstData.num_leaves}
              </div>
            </div>
            <div className="stat-box">
              <div className="s-label">Bậc max</div>
              <div className="s-val" title={mstData.max_degree_node}>
                {mstData.max_degree}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-title">
          <span>Trực quan hóa từng bước (StepPlayer)</span>
          <span className="badge badge-gray">
            {traceCursor} / {totalSteps}
          </span>
        </div>

        <input
          type="range"
          min={0}
          max={totalSteps}
          value={traceCursor}
          disabled={!totalSteps}
          onChange={(e) => {
            setIsPlaying(false);
            setTraceCursor(Number(e.target.value));
          }}
        />

        <div className="btn-row" style={{ marginTop: 8, justifyContent: "space-between" }}>
          <div className="btn-row">
            <button
              className="btn btn-sm"
              disabled={!totalSteps || traceCursor <= 0}
              onClick={() => {
                setIsPlaying(false);
                setTraceCursor((c) => Math.max(0, c - 1));
              }}
              title="Lùi 1 bước"
            >
              <SkipBack size={13} />
            </button>
            <button
              className="btn btn-blue btn-sm"
              disabled={!totalSteps}
              onClick={() => {
                if (traceCursor >= totalSteps) setTraceCursor(0);
                setIsPlaying(!isPlaying);
              }}
            >
              {isPlaying ? <Pause size={13} /> : <Play size={13} />}
              {isPlaying ? "Tạm dừng" : "Phát"}
            </button>
            <button
              className="btn btn-sm"
              disabled={!totalSteps || traceCursor >= totalSteps}
              onClick={() => {
                setIsPlaying(false);
                setTraceCursor((c) => Math.min(totalSteps, c + 1));
              }}
              title="Tiến 1 bước"
            >
              <SkipForward size={13} />
            </button>
            <button
              className="btn btn-sm"
              disabled={!totalSteps}
              onClick={() => {
                setIsPlaying(false);
                setTraceCursor(0);
              }}
              title="Hiện toàn bộ kết quả"
            >
              <RotateCcw size={13} /> Đặt lại
            </button>
          </div>
          <select
            style={{ width: 92 }}
            value={speedMs}
            onChange={(e) => setSpeedMs(Number(e.target.value))}
          >
            <option value={450}>Chậm</option>
            <option value={180}>Vừa</option>
            <option value={60}>Nhanh</option>
          </select>
        </div>

        {currentStep ? (
          <div className="step-status" style={{ marginTop: 9 }}>
            <span>
              <b>
                {currentStep.from_name} – {currentStep.to_name}
              </b>{" "}
              ({currentStep.w.toFixed(1)} km)
            </span>
            <span className={`badge ${currentStep.accepted ? "badge-green" : "badge-gray"}`}>
              {currentStep.accepted ? "Nhận" : "Loại"}
            </span>
          </div>
        ) : (
          <p className="muted" style={{ margin: "8px 0 0" }}>
            Nhấn <b>Phát</b> hoặc kéo thanh trượt để xem từng cạnh được duyệt và chấp nhận/loại.
          </p>
        )}
      </div>

      <div className="card">
        <div className="card-title">
          <span>Tăng cường 2-liên thông cạnh (F3)</span>
          <label className="toggle-line" style={{ fontSize: 11.5 }}>
            <input
              type="checkbox"
              checked={showTwoEdge}
              onChange={(e) => setShowTwoEdge(e.target.checked)}
            />
            <span>Hiển thị</span>
          </label>
        </div>

        <div className="seg-group" style={{ marginBottom: 10 }}>
          <button
            className={`seg-btn ${twoEdgeMethod === "greedy" ? "active" : ""}`}
            onClick={() => {
              setTwoEdgeMethod("greedy");
              setShowTwoEdge(true);
            }}
          >
            H2: Tham lam phủ cầu
          </button>
          <button
            className={`seg-btn ${twoEdgeMethod === "leaf" ? "active" : ""}`}
            onClick={() => {
              setTwoEdgeMethod("leaf");
              setShowTwoEdge(true);
            }}
          >
            H1: Nối lá DFS
          </button>
        </div>

        {twoEdgeData && (
          <>
            <div className="stat-grid">
              <div className="stat-box green">
                <div className="s-label">Tổng dài</div>
                <div className="s-val">{twoEdgeData.total_km.toFixed(1)} km</div>
              </div>
              <div className="stat-box">
                <div className="s-label">Tăng chi phí</div>
                <div className="s-val">+{twoEdgeData.increase_pct.toFixed(1)}%</div>
              </div>
              <div className="stat-box">
                <div className="s-label">Thêm / Cầu</div>
                <div className="s-val">
                  +{twoEdgeData.num_added} / {twoEdgeData.num_bridges}
                </div>
              </div>
            </div>
            <p className="muted" style={{ margin: "8px 0 6px" }}>
              Cận dưới (Mệnh đề 1): <b>{twoEdgeData.lower_bound_km.toFixed(1)} km</b> · Tỷ số so
              với cận dưới: <b>{twoEdgeData.ratio_to_lb.toFixed(3)}×</b>
            </p>
            <div className="table-wrap" style={{ maxHeight: 170 }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Cạnh thêm (đỏ đứt)</th>
                    <th className="num">Dài (km)</th>
                  </tr>
                </thead>
                <tbody>
                  {twoEdgeData.added_details.map((e, i) => (
                    <tr key={i}>
                      <td>{i + 1}</td>
                      <td>
                        {e.from_name} – {e.to_name}
                      </td>
                      <td className="num">{e.w.toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </>
  );
}
