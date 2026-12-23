import React from "react";
import { ShieldAlert, Zap } from "lucide-react";

export default function FailurePanel({
  failurePlan,
  setFailurePlan,
  failureR,
  setFailureR,
  failureData,
  onSelectCutIndex,
  onScanAll,
}) {
  const cut = failureData?.cut_result;
  const maxDamage = Math.max(1, failureData?.d_max || 1);

  return (
    <>
      <div className="card">
        <div className="card-title">
          <span>Mô phỏng sự cố đứt tuyến (F4)</span>
          <ShieldAlert size={15} color="#ea580c" />
        </div>
        <div className="field-row">
          <div className="field">
            <label>Phương án kiểm tra</label>
            <select
              value={failurePlan}
              onChange={(e) => setFailurePlan(e.target.value)}
            >
              <option value="mst">A: MST</option>
              <option value="balance">B/C: MST + r cạnh (F5)</option>
              <option value="leaf">D: 2-ECSS H1 (nối lá)</option>
              <option value="greedy">E: 2-ECSS H2 (tham lam)</option>
            </select>
          </div>
          {failurePlan === "balance" && (
            <div className="field">
              <label>Số cạnh thêm r</label>
              <input
                type="number"
                min={0}
                max={10}
                value={failureR}
                onChange={(e) =>
                  setFailureR(Math.max(0, Math.min(10, Number(e.target.value) || 0)))
                }
              />
            </div>
          )}
        </div>

        <button className="btn btn-primary btn-sm" onClick={onScanAll}>
          <Zap size={13} /> Quét tất cả sự cố
        </button>

        {failureData && (
          <div className="stat-grid" style={{ marginTop: 10 }}>
            <div className={`stat-box ${failureData.num_bridges > 0 ? "orange" : "green"}`}>
              <div className="s-label">Số cầu</div>
              <div className="s-val">{failureData.num_bridges}</div>
            </div>
            <div className={`stat-box ${failureData.d_max > 0 ? "orange" : "green"}`}>
              <div className="s-label">d_max</div>
              <div className="s-val">{failureData.d_max} tỉnh</div>
            </div>
            <div className="stat-box">
              <div className="s-label">d_tb / sự cố</div>
              <div className="s-val">{failureData.d_avg.toFixed(2)}</div>
            </div>
          </div>
        )}
      </div>

      {cut && (
        <div className="card">
          <div className="card-title">
            <span>Kết quả cắt tuyến</span>
            <span className={`badge ${cut.is_bridge ? "badge-orange" : "badge-green"}`}>
              {cut.is_bridge ? `Mất kết nối ${cut.disconnected_count} tỉnh` : "Không ảnh hưởng"}
            </span>
          </div>
          <p className="muted" style={{ margin: "0 0 8px" }}>
            Tuyến bị cắt: <b>{cut.edge.from_name} – {cut.edge.to_name}</b> (
            {cut.edge.w.toFixed(1)} km) · Mạng chính còn{" "}
            <b>{cut.main_component_size}</b> tỉnh.
          </p>
          {cut.disconnected_names.length > 0 ? (
            <div className="chip-list">
              {cut.disconnected_names.map((name, i) => (
                <span key={i} className="badge badge-orange">
                  {name}
                </span>
              ))}
            </div>
          ) : (
            <div className="alert alert-info">
              Tuyến này không phải cầu, mạng vẫn liên thông hoàn toàn khi xảy ra sự cố.
            </div>
          )}
        </div>
      )}

      {failureData && (
        <div className="card">
          <div className="card-title">
            <span>Biểu đồ thiệt hại d(e) — Top tuyến nguy hiểm</span>
          </div>
          <p className="muted" style={{ margin: "0 0 8px" }}>
            Nhấp vào một hàng hoặc nhấp tuyến trên bản đồ để tô cam các tỉnh bị tách.
          </p>
          <div className="bar-chart">
            {failureData.top_critical.map((item) => {
              const isSelected = cut?.cut_edge_index === item.index;
              const pct = (item.damage / maxDamage) * 100;
              return (
                <div
                  key={item.index}
                  className={`bar-row ${isSelected ? "selected" : ""}`}
                  onClick={() => onSelectCutIndex(item.index)}
                >
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {item.from_name} – {item.to_name}
                  </span>
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{ width: `${item.damage > 0 ? Math.max(6, pct) : 0}%` }}
                    />
                  </div>
                  <b className="num" style={{ color: item.damage > 0 ? "#ea580c" : "#15803d" }}>
                    {item.damage}
                  </b>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
