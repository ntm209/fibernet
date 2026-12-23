import React from "react";

function TradeoffChart({ curve, selectedR, onSelectR }) {
  if (!curve || curve.length < 2) return null;
  const W = 360;
  const H = 190;
  const padL = 34;
  const padR = 38;
  const padT = 16;
  const padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxR = Math.max(1, curve[curve.length - 1].r);
  const maxD = Math.max(1, ...curve.map((c) => c.d_max));
  const maxRatio = Math.max(1.2, ...curve.map((c) => c.ratio));
  const minRatio = 0.95;

  const xPos = (r) => padL + (r / maxR) * plotW;
  const yD = (d) => padT + plotH - (d / maxD) * plotH;
  const yRatio = (rt) =>
    padT + plotH - ((rt - minRatio) / (maxRatio - minRatio)) * plotH;
  const barW = Math.max(10, Math.min(24, plotW / (curve.length + 1) - 4));

  const linePath = curve
    .map((c, i) => `${i === 0 ? "M" : "L"} ${xPos(c.r).toFixed(1)} ${yRatio(c.ratio).toFixed(1)}`)
    .join(" ");

  return (
    <div className="chart-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block" }}>
        {/* Grid lines */}
        {[0, 0.25, 0.5, 0.75, 1].map((t, i) => {
          const y = padT + t * plotH;
          return (
            <line
              key={i}
              x1={padL}
              x2={W - padR}
              y1={y}
              y2={y}
              stroke="#e2e8f0"
              strokeWidth="1"
            />
          );
        })}

        {/* Bars for d_max */}
        {curve.map((c) => {
          const bx = xPos(c.r) - barW / 2;
          const by = yD(c.d_max);
          const bh = padT + plotH - by;
          const isSel = c.r === selectedR;
          return (
            <g
              key={c.r}
              style={{ cursor: "pointer" }}
              onClick={() => onSelectR(c.r)}
            >
              <rect
                x={bx}
                y={by}
                width={barW}
                height={Math.max(0, bh)}
                rx="3"
                fill={isSel ? "#1d64c2" : "#0f294a"}
                opacity={isSel ? 0.95 : 0.78}
              />
              <text
                x={xPos(c.r)}
                y={Math.max(10, by - 3)}
                textAnchor="middle"
                fontSize="8.5"
                fontWeight="700"
                fill={isSel ? "#1d64c2" : "#334155"}
              >
                {c.d_max}
              </text>
              <text
                x={xPos(c.r)}
                y={H - 12}
                textAnchor="middle"
                fontSize="9.5"
                fontWeight={isSel ? "700" : "500"}
                fill={isSel ? "#1d64c2" : "#475569"}
              >
                {c.r}
              </text>
            </g>
          );
        })}

        {/* Cost ratio line */}
        <path d={linePath} fill="none" stroke="#dc2626" strokeWidth="2.2" />
        {curve.map((c) => (
          <circle
            key={`dot-${c.r}`}
            cx={xPos(c.r)}
            cy={yRatio(c.ratio)}
            r={c.r === selectedR ? 4.5 : 3}
            fill={c.r === selectedR ? "#dc2626" : "#fff"}
            stroke="#dc2626"
            strokeWidth="1.8"
            style={{ cursor: "pointer" }}
            onClick={() => onSelectR(c.r)}
          />
        ))}

        {/* Axes labels */}
        <text x={padL - 5} y={padT + 4} textAnchor="end" fontSize="8.5" fill="#0f294a">
          {maxD}
        </text>
        <text x={padL - 5} y={padT + plotH} textAnchor="end" fontSize="8.5" fill="#0f294a">
          0
        </text>
        <text x={W - padR + 4} y={padT + 4} textAnchor="start" fontSize="8.5" fill="#dc2626">
          {maxRatio.toFixed(1)}×
        </text>
        <text x={W - padR + 4} y={padT + plotH} textAnchor="start" fontSize="8.5" fill="#dc2626">
          1.0×
        </text>
        <text x={padL + plotW / 2} y={H - 1} textAnchor="middle" fontSize="9" fill="#64748b">
          Số cạnh thêm r (cột: d_max · đường: chi phí / MST)
        </text>
      </svg>
    </div>
  );
}

export default function BalanceSlider({
  r,
  setR,
  mode,
  setMode,
  balanceData,
}) {
  return (
    <>
      <div className="card">
        <div className="card-title">Phương án cân bằng (F5 / F5b)</div>
        <div className="seg-group" style={{ marginBottom: 10 }}>
          <button
            className={`seg-btn ${mode === "f5" ? "active" : ""}`}
            onClick={() => setMode("f5")}
          >
            F5: Giảm d_max
          </button>
          <button
            className={`seg-btn ${mode === "f5b" ? "active" : ""}`}
            onClick={() => setMode("f5b")}
          >
            F5b: Xét chi phí
          </button>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
          <span>Số cạnh thêm vào MST:</span>
          <b>r = {r}</b>
        </div>
        <input
          type="range"
          min={0}
          max={10}
          step={1}
          value={r}
          onChange={(e) => setR(Number(e.target.value))}
        />

        {balanceData && (
          <div className="stat-grid" style={{ marginTop: 10 }}>
            <div className="stat-box">
              <div className="s-label">Tổng dài</div>
              <div className="s-val">{balanceData.total_km.toFixed(1)} km</div>
            </div>
            <div className="stat-box">
              <div className="s-label">So với MST</div>
              <div className="s-val">+{balanceData.increase_pct.toFixed(1)}%</div>
            </div>
            <div className={`stat-box ${balanceData.d_max > 0 ? "orange" : "green"}`}>
              <div className="s-label">d_max / Cầu</div>
              <div className="s-val">
                {balanceData.d_max} / {balanceData.num_bridges}
              </div>
            </div>
          </div>
        )}
      </div>

      {balanceData && (
        <div className="card">
          <div className="card-title">Đường cong đánh đổi chi phí – độ tin cậy</div>
          <TradeoffChart
            curve={balanceData.curve}
            selectedR={r}
            onSelectR={(val) => setR(val)}
          />
          <p className="muted" style={{ margin: "6px 0 0" }}>
            Nhấp vào bất kỳ cột hoặc điểm nào trên biểu đồ để đổi nhanh giá trị <b>r</b>.
          </p>
        </div>
      )}

      {balanceData && balanceData.added_details.length > 0 && (
        <div className="card">
          <div className="card-title">
            Các cạnh thêm vào (r = {balanceData.r})
          </div>
          <div className="table-wrap" style={{ maxHeight: 190 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Tỉnh A – Tỉnh B</th>
                  <th className="num">Dài (km)</th>
                </tr>
              </thead>
              <tbody>
                {balanceData.added_details.map((e, i) => (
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
        </div>
      )}
    </>
  );
}
