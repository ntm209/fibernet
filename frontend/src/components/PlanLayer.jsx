import React from "react";
import {
  MapContainer,
  TileLayer,
  Polyline,
  CircleMarker,
  Tooltip,
  useMapEvents,
} from "react-leaflet";

function MapClickHandler({ enabled, onMapClick }) {
  useMapEvents({
    click(e) {
      if (enabled && onMapClick) {
        onMapClick(e.latlng.lat, e.latlng.lng);
      }
    },
  });
  return null;
}

function edgeKey(u, v) {
  return u < v ? `${u}-${v}` : `${v}-${u}`;
}

export default function PlanLayer({
  points,
  baseEdges = [],
  addedEdges = [],
  forbidden = [],
  traceSteps = null,
  traceCursor = 0,
  cutEdgePair = null,
  disconnectedIds = [],
  activeTab,
  addMode = false,
  onMapClick,
  onEdgeClick,
}) {
  const disconnectedSet = new Set(disconnectedIds);
  const cutKey = cutEdgePair ? edgeKey(cutEdgePair[0], cutEdgePair[1]) : null;
  const isTraceActive = Array.isArray(traceSteps) && traceCursor > 0;

  return (
    <div className="map-pane">
      <MapContainer
        center={[16.0, 106.4]}
        zoom={6}
        minZoom={4}
        maxZoom={14}
        scrollWheelZoom
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapClickHandler enabled={addMode} onMapClick={onMapClick} />

        {/* Cạnh cấm (nét đứt xám) */}
        {forbidden.map(([u, v], idx) => {
          const p1 = points[u];
          const p2 = points[v];
          if (!p1 || !p2) return null;
          return (
            <Polyline
              key={`forb-${idx}`}
              positions={[
                [p1.lat, p1.lon],
                [p2.lat, p2.lon],
              ]}
              pathOptions={{
                color: "#64748b",
                weight: 2,
                dashArray: "5 7",
                opacity: 0.7,
              }}
            >
              <Tooltip sticky>
                Cạnh cấm: {p1.name} – {p2.name}
              </Tooltip>
            </Polyline>
          );
        })}

        {/* Chế độ chạy từng bước (StepPlayer - F2) */}
        {isTraceActive &&
          traceSteps.slice(0, traceCursor).map((step, idx) => {
            const [u, v] = step.edge;
            const p1 = points[u];
            const p2 = points[v];
            if (!p1 || !p2) return null;
            const isCurrent = idx === traceCursor - 1;
            const color = step.accepted ? "#15803d" : "#94a3b8";
            return (
              <Polyline
                key={`step-${idx}`}
                positions={[
                  [p1.lat, p1.lon],
                  [p2.lat, p2.lon],
                ]}
                pathOptions={{
                  color: isCurrent
                    ? step.accepted
                      ? "#16a34a"
                      : "#ef4444"
                    : color,
                  weight: isCurrent ? 5 : step.accepted ? 3 : 1.5,
                  opacity: isCurrent ? 1 : step.accepted ? 0.9 : 0.45,
                  dashArray: step.accepted ? null : "4 5",
                }}
              >
                <Tooltip sticky>
                  Bước {idx + 1}: {p1.name} – {p2.name} ({step.w.toFixed(1)} km) –{" "}
                  {step.accepted ? "Chấp nhận" : "Loại (tạo chu trình)"}
                </Tooltip>
              </Polyline>
            );
          })}

        {/* Phương án nền: MST hoặc tập cạnh chính (nét liền xanh) */}
        {!isTraceActive &&
          baseEdges.map(([u, v, w], idx) => {
            const p1 = points[u];
            const p2 = points[v];
            if (!p1 || !p2) return null;
            const isCut = cutKey && edgeKey(u, v) === cutKey;
            return (
              <Polyline
                key={`base-${idx}-${u}-${v}`}
                positions={[
                  [p1.lat, p1.lon],
                  [p2.lat, p2.lon],
                ]}
                pathOptions={{
                  color: isCut ? "#ea580c" : "#1d64c2",
                  weight: isCut ? 4.5 : 2.8,
                  opacity: isCut ? 0.95 : 0.88,
                  dashArray: isCut ? "6 6" : null,
                }}
                eventHandlers={{
                  click: () => {
                    if (onEdgeClick) onEdgeClick(u, v, w);
                  },
                }}
              >
                <Tooltip sticky>
                  {p1.name} – {p2.name}: <b>{Number(w).toFixed(1)} km</b>
                  {activeTab === "failure" ? " (nhấp để cắt thử)" : ""}
                </Tooltip>
              </Polyline>
            );
          })}

        {/* Cạnh thêm vào cho phương án 2-liên thông / cân bằng (nét đứt đỏ) */}
        {!isTraceActive &&
          addedEdges.map(([u, v, w], idx) => {
            const p1 = points[u];
            const p2 = points[v];
            if (!p1 || !p2) return null;
            const isCut = cutKey && edgeKey(u, v) === cutKey;
            return (
              <Polyline
                key={`add-${idx}-${u}-${v}`}
                positions={[
                  [p1.lat, p1.lon],
                  [p2.lat, p2.lon],
                ]}
                pathOptions={{
                  color: isCut ? "#ea580c" : "#dc2626",
                  weight: isCut ? 4.5 : 2.6,
                  opacity: 0.92,
                  dashArray: "7 6",
                }}
                eventHandlers={{
                  click: () => {
                    if (onEdgeClick) onEdgeClick(u, v, w);
                  },
                }}
              >
                <Tooltip sticky>
                  Cạnh thêm: {p1.name} – {p2.name}: <b>{Number(w).toFixed(1)} km</b>
                </Tooltip>
              </Polyline>
            );
          })}

        {/* Điểm tỉnh/thành */}
        {points.map((pt, idx) => {
          const isDisc = disconnectedSet.has(idx);
          return (
            <CircleMarker
              key={`pt-${idx}`}
              center={[pt.lat, pt.lon]}
              radius={isDisc ? 6.5 : 4.5}
              pathOptions={{
                color: "#fff",
                weight: isDisc ? 2 : 1.5,
                fillColor: isDisc ? "#ea580c" : "#0f294a",
                fillOpacity: 0.95,
              }}
            >
              <Tooltip direction="top" offset={[0, -5]}>
                <b>{pt.name}</b> ({pt.lat.toFixed(3)}°N, {pt.lon.toFixed(3)}°E)
                {isDisc ? " — Mất kết nối!" : ""}
              </Tooltip>
            </CircleMarker>
          );
        })}
      </MapContainer>

      {/* Banner hướng dẫn */}
      {addMode && (
        <div className="map-overlay map-banner">
          Đang bật chế độ thêm điểm: nhấp lên bản đồ để thêm tỉnh/nút mới
        </div>
      )}
      {!addMode && activeTab === "failure" && (
        <div className="map-overlay map-banner">
          Nhấp trực tiếp vào một tuyến cáp trên bản đồ để mô phỏng sự cố đứt tuyến
        </div>
      )}

      {/* Chú thích bản đồ */}
      <div className="map-overlay map-legend">
        {isTraceActive ? (
          <>
            <div className="legend-item">
              <span className="legend-line green" />
              <span>Cạnh được nhận vào MST</span>
            </div>
            <div className="legend-item">
              <span className="legend-line gray" />
              <span>Cạnh bị loại (tạo chu trình)</span>
            </div>
          </>
        ) : (
          <>
            <div className="legend-item">
              <span className="legend-line" />
              <span>Cạnh thuộc MST / mạng chính</span>
            </div>
            <div className="legend-item">
              <span className="legend-line red" />
              <span>Cạnh tăng cường / dự phòng</span>
            </div>
          </>
        )}
        {forbidden.length > 0 && (
          <div className="legend-item">
            <span className="legend-line gray" />
            <span>Cạnh cấm</span>
          </div>
        )}
        <div className="legend-item">
          <span className="legend-dot" />
          <span>Tỉnh/thành kết nối</span>
        </div>
        {disconnectedIds.length > 0 && (
          <div className="legend-item">
            <span className="legend-dot orange" />
            <span>Tỉnh mất kết nối ({disconnectedIds.length})</span>
          </div>
        )}
      </div>
    </div>
  );
}
