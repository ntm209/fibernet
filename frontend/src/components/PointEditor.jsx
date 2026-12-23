import React, { useState } from "react";
import { Plus, Trash2, Upload, RotateCcw, MapPin, Ban } from "lucide-react";

export default function PointEditor({
  points,
  setPoints,
  forbidden,
  setForbidden,
  useDefaultTerrain,
  setUseDefaultTerrain,
  terrainFactor,
  setTerrainFactor,
  costMatrix,
  setCostMatrix,
  addMode,
  setAddMode,
  onResetDefault,
  onError,
}) {
  const [newName, setNewName] = useState("");
  const [newLat, setNewLat] = useState("");
  const [newLon, setNewLon] = useState("");
  const [forbU, setForbU] = useState(0);
  const [forbV, setForbV] = useState(1);

  const handleAddPoint = (e) => {
    e.preventDefault();
    const lat = parseFloat(newLat);
    const lon = parseFloat(newLon);
    if (!newName.trim() || Number.isNaN(lat) || Number.isNaN(lon)) {
      onError("Vui lòng nhập đầy đủ tên, vĩ độ và kinh độ hợp lệ.");
      return;
    }
    setPoints([...points, { name: newName.trim(), lat, lon }]);
    setCostMatrix(null);
    setNewName("");
    setNewLat("");
    setNewLon("");
  };

  const handleDeletePoint = (idx) => {
    if (points.length <= 3) {
      onError("Cần giữ ít nhất 3 điểm trên đồ thị.");
      return;
    }
    const next = points.filter((_, i) => i !== idx);
    const remapped = forbidden
      .filter(([u, v]) => u !== idx && v !== idx)
      .map(([u, v]) => [u > idx ? u - 1 : u, v > idx ? v - 1 : v]);
    setPoints(next);
    setForbidden(remapped);
    setCostMatrix(null);
  };

  const handleCsvUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const lines = String(reader.result)
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        if (lines.length < 4) throw new Error("Tệp CSV cần ít nhất 3 dòng dữ liệu.");
        const header = lines[0].toLowerCase().split(",").map((s) => s.trim());
        const nameIdx = header.findIndex((h) => h.includes("name") || h.includes("ten") || h.includes("tỉnh"));
        const latIdx = header.findIndex((h) => h.includes("lat") || h.includes("vi"));
        const lonIdx = header.findIndex((h) => h.includes("lon") || h.includes("kinh"));
        const ni = nameIdx >= 0 ? nameIdx : 0;
        const lai = latIdx >= 0 ? latIdx : 1;
        const loi = lonIdx >= 0 ? lonIdx : 2;
        const parsed = lines.slice(1).map((line) => {
          const cols = line.split(",").map((s) => s.trim());
          return {
            name: cols[ni],
            lat: parseFloat(cols[lai]),
            lon: parseFloat(cols[loi]),
          };
        });
        if (parsed.some((p) => !p.name || Number.isNaN(p.lat) || Number.isNaN(p.lon))) {
          throw new Error("Định dạng CSV không hợp lệ (cần cột name, lat, lon).");
        }
        setPoints(parsed);
        setForbidden([]);
        setCostMatrix(null);
      } catch (err) {
        onError(err.message);
      }
    };
    reader.readAsText(file, "utf-8");
    e.target.value = "";
  };

  const handleCostMatrixUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result).trim();
        let mat;
        if (text.startsWith("[")) {
          mat = JSON.parse(text);
        } else {
          mat = text
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean)
            .map((line) => line.split(/[,;\s]+/).map(Number));
        }
        if (mat.length !== points.length || mat.some((r) => r.length !== points.length || r.some(Number.isNaN))) {
          throw new Error(`Ma trận chi phí phải vuông kích thước ${points.length}×${points.length}.`);
        }
        setCostMatrix(mat);
      } catch (err) {
        onError(err.message);
      }
    };
    reader.readAsText(file, "utf-8");
    e.target.value = "";
  };

  const handleAddForbidden = () => {
    const u = Number(forbU);
    const v = Number(forbV);
    if (u === v) {
      onError("Hai đầu mút của cạnh cấm phải khác nhau.");
      return;
    }
    const a = Math.min(u, v);
    const b = Math.max(u, v);
    if (forbidden.some(([x, y]) => x === a && y === b)) return;
    setForbidden([...forbidden, [a, b]]);
  };

  return (
    <>
      <div className="card">
        <div className="card-title">
          <span>Dữ liệu điểm nút ({points.length} tỉnh/thành)</span>
          <div className="btn-row">
            <button
              className={`btn btn-sm ${addMode ? "btn-blue" : ""}`}
              onClick={() => setAddMode(!addMode)}
              title="Nhấp trên bản đồ để thêm điểm"
            >
              <MapPin size={13} />
              {addMode ? "Đang chọn" : "Chọn bản đồ"}
            </button>
            <button className="btn btn-sm" onClick={onResetDefault} title="Khôi phục 63 tỉnh">
              <RotateCcw size={13} />
              63 tỉnh
            </button>
          </div>
        </div>

        <form onSubmit={handleAddPoint}>
          <div className="field" style={{ marginBottom: 6 }}>
            <input
              type="text"
              placeholder="Tên điểm / tỉnh mới"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
          </div>
          <div className="field-row">
            <input
              type="number"
              step="0.001"
              placeholder="Vĩ độ (lat)"
              value={newLat}
              onChange={(e) => setNewLat(e.target.value)}
            />
            <input
              type="number"
              step="0.001"
              placeholder="Kinh độ (lon)"
              value={newLon}
              onChange={(e) => setNewLon(e.target.value)}
            />
          </div>
          <div className="btn-row">
            <button type="submit" className="btn btn-primary btn-sm">
              <Plus size={13} /> Thêm điểm
            </button>
            <label className="btn btn-sm" style={{ cursor: "pointer" }}>
              <Upload size={13} /> Nhập CSV
              <input type="file" accept=".csv" hidden onChange={handleCsvUpload} />
            </label>
            <label className="btn btn-sm" style={{ cursor: "pointer" }}>
              <Upload size={13} /> Ma trận chi phí
              <input
                type="file"
                accept=".csv,.json,.txt"
                hidden
                onChange={handleCostMatrixUpload}
              />
            </label>
            {costMatrix && (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => setCostMatrix(null)}
              >
                Bỏ ma trận
              </button>
            )}
          </div>
        </form>

        {costMatrix && (
          <div className="alert alert-info" style={{ marginTop: 8 }}>
            Đang dùng ma trận chi phí tùy chỉnh ({costMatrix.length}×{costMatrix.length}).
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-title">Hệ số địa hình κ (Miền núi / Tây Nguyên)</div>
        <label className="toggle-line">
          <span>Áp dụng κ cho các tỉnh miền núi & Tây Nguyên</span>
          <input
            type="checkbox"
            checked={useDefaultTerrain}
            onChange={(e) => setUseDefaultTerrain(e.target.checked)}
          />
        </label>
        {useDefaultTerrain && (
          <div style={{ marginTop: 8 }}>
            <div className="muted" style={{ display: "flex", justifyContent: "space-between" }}>
              <span>Hệ số κ</span>
              <b>{terrainFactor.toFixed(2)}</b>
            </div>
            <input
              type="range"
              min="1.0"
              max="2.0"
              step="0.05"
              value={terrainFactor}
              onChange={(e) => setTerrainFactor(parseFloat(e.target.value))}
            />
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-title">
          <span>Cạnh cấm ({forbidden.length})</span>
          <Ban size={14} color="#64748b" />
        </div>
        <div className="field-row">
          <select value={forbU} onChange={(e) => setForbU(Number(e.target.value))}>
            {points.map((p, i) => (
              <option key={i} value={i}>
                {p.name}
              </option>
            ))}
          </select>
          <select value={forbV} onChange={(e) => setForbV(Number(e.target.value))}>
            {points.map((p, i) => (
              <option key={i} value={i}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <button className="btn btn-sm" onClick={handleAddForbidden}>
          <Plus size={13} /> Thêm cạnh cấm
        </button>
        {forbidden.length > 0 && (
          <div className="chip-list" style={{ marginTop: 8 }}>
            {forbidden.map(([u, v], idx) => (
              <span
                key={idx}
                className="badge badge-gray"
                style={{ cursor: "pointer" }}
                onClick={() => setForbidden(forbidden.filter((_, i) => i !== idx))}
                title="Nhấp để bỏ cạnh cấm"
              >
                {points[u]?.name} – {points[v]?.name} ×
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-title">Danh sách tỉnh/điểm</div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Tên</th>
                <th className="num">Vĩ độ</th>
                <th className="num">Kinh độ</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {points.map((p, idx) => (
                <tr key={idx}>
                  <td>{idx + 1}</td>
                  <td>{p.name}</td>
                  <td className="num">{p.lat.toFixed(3)}</td>
                  <td className="num">{p.lon.toFixed(3)}</td>
                  <td className="num">
                    <button
                      className="btn btn-sm"
                      style={{ padding: "2px 5px", border: "none" }}
                      onClick={() => handleDeletePoint(idx)}
                      title="Xóa điểm"
                    >
                      <Trash2 size={12} color="#dc2626" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
