import React from "react";
import { RefreshCw } from "lucide-react";

export default function CompareTable({
  compareData,
  selectedPlanKey,
  onSelectPlan,
  onRefresh,
}) {
  return (
    <div className="card">
      <div className="card-title">
        <span>Bảng so sánh phương án (N2 – Bảng 5)</span>
        <button className="btn btn-sm" onClick={onRefresh}>
          <RefreshCw size={12} /> Tính lại
        </button>
      </div>
      <p className="muted" style={{ margin: "0 0 8px" }}>
        Nhấp vào một dòng để hiển thị phương án đó trên bản đồ.
      </p>

      {compareData && (
        <>
          <div className="table-wrap" style={{ maxHeight: 360 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Phương án</th>
                  <th className="num">Cạnh</th>
                  <th className="num">km</th>
                  <th className="num">+MST</th>
                  <th className="num">Cầu</th>
                  <th className="num">d_max</th>
                  <th className="num">d_tb</th>
                </tr>
              </thead>
              <tbody>
                {compareData.plans.map((p) => {
                  const isSel = selectedPlanKey === p.key;
                  return (
                    <tr
                      key={p.key}
                      className={`clickable ${isSel ? "selected" : ""}`}
                      onClick={() => onSelectPlan(p)}
                    >
                      <td style={{ fontWeight: isSel ? 700 : 500 }}>{p.name}</td>
                      <td className="num">{p.num_edges}</td>
                      <td className="num">{p.total_km.toFixed(1)}</td>
                      <td className="num">
                        {p.ratio_pct === 0 ? "–" : `+${p.ratio_pct.toFixed(1)}%`}
                      </td>
                      <td className="num">{p.bridges}</td>
                      <td
                        className="num"
                        style={{
                          fontWeight: 700,
                          color: p.d_max === 0 ? "#15803d" : p.d_max >= 15 ? "#ea580c" : "#0f294a",
                        }}
                      >
                        {p.d_max}
                      </td>
                      <td className="num">{p.d_avg.toFixed(2)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="muted" style={{ margin: "8px 0 0" }}>
            Cận dưới lý thuyết 2-liên thông cạnh (Mệnh đề 1):{" "}
            <b>{compareData.lower_bound_km.toFixed(1)} km</b>
          </p>
        </>
      )}
    </div>
  );
}
