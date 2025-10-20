"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

const Map = dynamic(() => import("react-map-gl/maplibre").then(m => m.Map), { ssr: false });

import { Source, Layer } from "react-map-gl/maplibre"; // ✅

import { toUTM } from "@/lib/coord";
import { buildGridGeoJSON, cellContainsPoint } from "@/lib/grid";
import { computeCellStats } from "@/lib/stats";
import { HeatmapLayers, PointSource } from "@/lib/heatmap";

function metersBetweenLngLat(lon1, lat1, lon2, lat2) {
  // rough, good enough: haversine in meters
  const R = 6371000;
  const toRad = d => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// function adjustedCellSizeForViewport(map, desiredMeters, maxCells = 1200) {
//   const b = map.getBounds();
//   const widthM = metersBetweenLngLat(b.getWest(), b.getSouth(), b.getEast(), b.getSouth());
//   const heightM = metersBetweenLngLat(b.getWest(), b.getSouth(), b.getWest(), b.getNorth());
//   const nx = Math.max(1, Math.ceil(widthM / desiredMeters));
//   const ny = Math.max(1, Math.ceil(heightM / desiredMeters));
//   const total = nx * ny;
//   if (total <= maxCells) return desiredMeters;
//   const scale = Math.ceil(Math.sqrt(total / maxCells));
//   return desiredMeters * scale; // grow the cell size just enough to cap total cells
// }



// the good one 
function adjustedCellSizeForViewport(map, desiredMeters, maxCells = 1200) {
  const b = map.getBounds();
  const widthM  = metersBetweenLngLat(b.getWest(), b.getSouth(), b.getEast(), b.getSouth());
  const heightM = metersBetweenLngLat(b.getWest(), b.getSouth(), b.getWest(), b.getNorth());

  // 1) start from desired size
  let size = desiredMeters;

  // 2) cap total cells (performance guard)
  const cellsX = Math.max(1, Math.ceil(widthM / size));
  const cellsY = Math.max(1, Math.ceil(heightM / size));
  const total  = cellsX * cellsY;
  if (total > maxCells) {
    const scale = Math.ceil(Math.sqrt(total / maxCells));
    size = size * scale; // make cells bigger to reduce count
  }

  // 3) ensure a *minimum* number of columns/rows so the grid is always visible
  const MIN_COLS = 4; // at least 4 vertical lines
  const MIN_ROWS = 3; // at least 3 horizontal lines
  const cols = Math.max(1, Math.ceil(widthM / size));
  const rows = Math.max(1, Math.ceil(heightM / size));
  if (cols < MIN_COLS || rows < MIN_ROWS) {
    const sizeByCols = widthM  / MIN_COLS;
    const sizeByRows = heightM / MIN_ROWS;
    size = Math.min(size, sizeByCols, sizeByRows); // shrink cells just enough to meet the minimums
  }

  return Math.max(1, size); // never 0/negative
}


// function adjustedCellSizeForViewport(map, desiredMeters, maxCells = 1200) {
//   const b = map.getBounds();
//   const widthM  = metersBetweenLngLat(b.getWest(), b.getSouth(), b.getEast(), b.getSouth());
//   const heightM = metersBetweenLngLat(b.getWest(), b.getSouth(), b.getWest(), b.getNorth());

//   // start from desired size (meter-locked)
//   let size = Math.max(1, desiredMeters);

//   // cap total cells for performance
//   const nx = Math.max(1, Math.ceil(widthM / size));
//   const ny = Math.max(1, Math.ceil(heightM / size));
//   const total = nx * ny;
//   if (total > maxCells) {
//     const scale = Math.ceil(Math.sqrt(total / maxCells));
//     size *= scale; // grow just enough to keep within cap
//   }

//   // ensure we see *something* at any zoom (minimum visible grid)
//   const MIN_COLS = 4;
//   const MIN_ROWS = 3;
//   const cols = Math.max(1, Math.ceil(widthM / size));
//   const rows = Math.max(1, Math.ceil(heightM / size));
//   if (cols < MIN_COLS || rows < MIN_ROWS) {
//     // shrink a bit so at least 4x3 cells are visible (but don't go below desiredMeters / 2)
//     const sizeByCols = widthM  / MIN_COLS;
//     const sizeByRows = heightM / MIN_ROWS;
//     const newSize = Math.min(size, sizeByCols, sizeByRows);
//     size = Math.max(newSize, Math.max(1, desiredMeters / 2));
//   }

//   return size;
// }




// --- Mock points (replace with backend later) ---
const MOCK_POINTS = {
  type: "FeatureCollection",
  features: [
    { type:"Feature", properties:{id:1, score:0.82, type:"fiber"}, geometry:{type:"Point", coordinates:[34.7818, 32.0853]} }, // TLV
    { type:"Feature", properties:{id:2, score:0.65, type:"water"}, geometry:{type:"Point", coordinates:[35.2137, 31.7683]} }, // JRS
    { type:"Feature", properties:{id:3, score:0.93, type:"power"}, geometry:{type:"Point", coordinates:[34.9896, 32.7940]} }, // Haifa
  ]
};

export default function MapPage() {
  const mapRef = useRef(null);

  // Mission 1: GEO/UTM toggle
  const [refSys, setRefSys] = useState("GEO");
  const [cursorGeo, setCursorGeo] = useState(null);

  // Mission 2
  const [pointData, setPointData] = useState(MOCK_POINTS);

  // Mission 3
  const [gridEnabled, setGridEnabled] = useState(false);
  const [cellSizeMeters, setCellSizeMeters] = useState(1000);
  const [grid, setGrid] = useState(null);

  // Mission 4
  const [selectedCellId, setSelectedCellId] = useState(null);
  const [cellSummary, setCellSummary] = useState({});

  // // rebuild grid on activate/size/points
  // useEffect(() => {
  //   if (!gridEnabled) { setGrid(null); return; }
  //   const map = mapRef.current?.getMap?.();
  //   if (!map) return;
  //   const bounds = map.getBounds();
  //   const g = buildGridGeoJSON(bounds, cellSizeMeters);
  //   const enriched = computeCellStats(g, pointData);
  //   setGrid(enriched);
  // }, [gridEnabled, cellSizeMeters, pointData]);



  // the first useEffect
useEffect(() => {
  if (!gridEnabled) { setGrid(null); return; }
  const map = mapRef.current?.getMap?.();
  if (!map) return;
  const sizeM = adjustedCellSizeForViewport(map, cellSizeMeters, 1200);
  const bounds = map.getBounds();
  const g = buildGridGeoJSON(bounds, sizeM);
  const enriched = computeCellStats(g, pointData);
  setGrid(enriched);
}, [gridEnabled, cellSizeMeters, pointData]);




  // // rebuild grid on move end to keep squares fixed in meters
  // useEffect(() => {
  //   const map = mapRef.current?.getMap?.();
  //   if (!map) return;
  //   const onMoveEnd = () => {
  //     if (!gridEnabled) return;
  //     const bounds = map.getBounds();
  //     const g = buildGridGeoJSON(bounds, cellSizeMeters);
  //     const enriched = computeCellStats(g, pointData);
  //     setGrid(enriched);
  //   };
  //   map.on("moveend", onMoveEnd);
  //   return () => { map.off("moveend", onMoveEnd); };
  // }, [gridEnabled, cellSizeMeters, pointData]);




  // the second useEffect
useEffect(() => {
  const map = mapRef.current?.getMap?.();
  if (!map) return;

  let t = null;
  let canceled = false;

  const rebuild = () => {
    if (!gridEnabled) return;
    const sizeM = adjustedCellSizeForViewport(map, cellSizeMeters, 1000);
    const bounds = map.getBounds();
    const g = buildGridGeoJSON(bounds, sizeM);
    const enriched = computeCellStats(g, pointData);
    if (!canceled) setGrid(enriched);
  };

  const onMoveEnd = () => {
    if (t) clearTimeout(t);
    t = setTimeout(rebuild, 120); // small debounce feels smoother
  };

  map.on("moveend", onMoveEnd);
  // also build once when effect attaches
  onMoveEnd();

  return () => { canceled = true; map.off("moveend", onMoveEnd); if (t) clearTimeout(t); };
}, [gridEnabled, cellSizeMeters, pointData]);


// useEffect(() => {
//   const map = mapRef.current?.getMap?.();
//   if (!map) return;

//   let t = null;
//   let canceled = false;

//   const rebuild = () => {
//     if (!gridEnabled) { setGrid(null); return; }
//     const sizeM = adjustedCellSizeForViewport(map, cellSizeMeters, 1000); // cap ~1000 cells
//     // for a test:
//     // const sizeM = cellSizeForViewport(map, cellSizeMeters, {
//     //   strategy: "constant",
//     //   targetCols: 8,   // tweak to taste (e.g., 10)
//     //   targetRows: 6,   // tweak to taste (e.g., 8)
//     //   maxCells: 2000
//     // });


//     const bounds = map.getBounds();
//     const g = buildGridGeoJSON(bounds, sizeM);
//     const enriched = computeCellStats(g, pointData);
//     if (!canceled) setGrid(enriched);

//   };

//   // build now + after pan/zoom (debounced)
//   rebuild();

//   const onMoveEnd = () => {
//     if (t) clearTimeout(t);
//     t = setTimeout(rebuild, 120);
//   };

//   map.on("moveend", onMoveEnd);

//   return () => {
//     canceled = true;
//     map.off("moveend", onMoveEnd);
//     if (t) clearTimeout(t);
//   };
// }, [gridEnabled, cellSizeMeters, pointData]);


  // cursor coordinate readout
  const handleMouseMove = (e) => {
    const { lngLat } = e;
    setCursorGeo({ lon: lngLat.lng, lat: lngLat.lat });
  };

  // single vs double click
  const clickTimerRef = useRef(null);
  const clickDelay = 220;

  const handleClick = (e) => {
    const map = mapRef.current?.getMap?.();
    if (!map || !grid) return;

    if (clickTimerRef.current) clearTimeout(clickTimerRef.current);

    clickTimerRef.current = setTimeout(() => {
      const cell = findGridCellAt(map, grid, e.point);
      if (!cell) return;

      setSelectedCellId(cell.properties.id);

      const pts = pointsInCell(pointData, cell);
      const best = pts.sort((a,b) => (b.properties?.score ?? 0) - (a.properties?.score ?? 0))[0] || null;
      setCellSummary({ best, all: pts.slice(0,1) }); // single click: best only
    }, clickDelay);
  };

  const handleDblClick = (e) => {
    const map = mapRef.current?.getMap?.();
    if (!map || !grid) return;

    if (clickTimerRef.current) clearTimeout(clickTimerRef.current);

    const cell = findGridCellAt(map, grid, e.point);
    if (!cell) return;

    setSelectedCellId(cell.properties.id);
    const pts = pointsInCell(pointData, cell);
    setCellSummary({ best: null, all: pts }); // double click: all
  };

  const coordLabel = useMemo(() => {
    if (!cursorGeo) return "";
    if (refSys === "GEO") {
      return `GEO: ${cursorGeo.lat.toFixed(6)}, ${cursorGeo.lon.toFixed(6)}`;
    } else {
      const u = toUTM(cursorGeo.lat, cursorGeo.lon);
      return `UTM: Zone ${u.zoneNumber}${u.zoneLetter}  E ${Math.round(u.easting)}  N ${Math.round(u.northing)}`;
    }
  }, [cursorGeo, refSys]);

  return (
    <div style={{ height: "calc(100vh - 64px)", position: "relative" }}>
      {/* <Map
        ref={mapRef}
        mapLib={maplibregl}
        initialViewState={{ longitude: 34.8516, latitude: 31.0461, zoom: 7 }}
        style={{ width: "100%", height: "100%" }}
        mapStyle="https://basemaps.cartocdn.com/gl/positron-gl-style/style.json"
        onMouseMove={handleMouseMove}
        onClick={handleClick}
        onDblClick={handleDblClick}
      > */}


<Map
  ref={mapRef}
  mapLib={maplibregl}
  initialViewState={{ longitude: 34.8516, latitude: 31.0461, zoom: 7 }}
  style={{ width: "100%", height: "100%" }}
  mapStyle="https://basemaps.cartocdn.com/gl/positron-gl-style/style.json"
  onLoad={e => e.target.doubleClickZoom.disable()}  // 👈 add this line
  onMouseMove={handleMouseMove}
  onClick={handleClick}
  onDblClick={handleDblClick}
>

{/* <Map
  ref={mapRef}
  mapLib={maplibregl}
  renderWorldCopies={true}   // 👈 add this
  initialViewState={{ longitude: 34.8516, latitude: 31.0461, zoom: 7 }}
  style={{ width: "100%", height: "100%" }}
  mapStyle="https://basemaps.cartocdn.com/gl/positron-gl-style/style.json"
  onLoad={e => e.target.doubleClickZoom.disable()}
  onMouseMove={handleMouseMove}
  onClick={handleClick}
  onDblClick={handleDblClick}
> */}



        {/* Mission 2: Heatmap */}
        <PointSource id="infras" data={pointData} />
        <HeatmapLayers sourceId="infras" />

        {/* Mission 3: Grid */}
        {/* {gridEnabled && grid && (
          <>
            <Source id="grid" type="geojson" data={grid} />
            <Layer
              id="grid-fill"
              source="grid"
              type="fill"
              paint={{
                "fill-color": [
                  "case",
                  ["==", ["get", "id"], selectedCellId], "#7aa6ff",
                  "rgba(0,0,0,0)"
                ],
                "fill-opacity": 0.25
              }}
            />
            <Layer
              id="grid-lines"
              source="grid"
              type="line"
              paint={{ "line-color": "#666", "line-width": 1 }}
            />
          </>
        )} */}

        {gridEnabled && grid && (
  <>
    <Source id="grid" type="geojson" data={grid} />

    {/* transparent hit area for picking */}
    <Layer
      id="grid-hit"
      source="grid"
      type="fill"
      paint={{ "fill-color": "rgba(0,0,0,0)", "fill-opacity": 0 }}
    />

    {/* selected cell highlight */}
    <Layer
      id="grid-selected"
      source="grid"
      type="fill"
      filter={["==", ["get", "id"], selectedCellId]}
      paint={{ "fill-color": "#7aa6ff", "fill-opacity": 0.25 }}
    />

    {/* grid lines */}
    <Layer
      id="grid-lines"
      source="grid"
      type="line"
      paint={{
        "line-color": "#7a7a7a",
        "line-width": [
          "interpolate", ["linear"], ["zoom"],
          0, 0.25,
          8, 0.5,
          12, 0.75,
          15, 1.0

        ],
        "line-opacity": [
          "interpolate", ["linear"], ["zoom"],
          0, 0.2,
          10, 0.5,
          14, 0.8
        ]
      }}
    />



  </>
)}


      </Map>

      {/* Floating UI */}
      <div style={{
        position:"absolute", top:16, left:16, zIndex:10,
        padding:12, borderRadius:12, background:"rgba(255,255,255,0.92)",
        boxShadow:"0 6px 16px rgba(0,0,0,0.15)", width: 280
      }}>
        {/* Mission 1: Reference system */}
        <div style={{ display:"flex", gap:8 }}>
          <button
            onClick={() => setRefSys("GEO")}
            style={{ padding:"6px 10px", borderRadius:8, border:"1px solid #ddd", background: refSys==="GEO" ? "#111" : "#f3f3f3", color: refSys==="GEO" ? "#fff" : "#111" }}
          >GEO</button>
          <button
            onClick={() => setRefSys("UTM")}
            style={{ padding:"6px 10px", borderRadius:8, border:"1px solid #ddd", background: refSys==="UTM" ? "#111" : "#f3f3f3", color: refSys==="UTM" ? "#fff" : "#111" }}
          >UTM</button>
        </div>
        <div style={{ marginTop:6, fontFamily:"monospace", fontSize:12 }}>{coordLabel || "Move the mouse…"}</div>

        {/* Mission 3: Grid controls */}
        <div style={{ marginTop:12, paddingTop:8, borderTop:"1px solid #eee" }}>
          <div style={{ display:"flex", gap:8 }}>
            <button
              onClick={() => setGridEnabled(true)}
              style={{ padding:"6px 10px", borderRadius:8, background:"#059669", color:"#fff", border:"none" }}
            >Activate Grid</button>
            <button
              onClick={() => { setGridEnabled(false); setSelectedCellId(null); }}
              style={{ padding:"6px 10px", borderRadius:8, background:"#eee", border:"1px solid #ddd" }}
            >Cancel Grid</button>
          </div>
          <div style={{ marginTop:8, fontSize:13 }}>
            <label>Cell size (m)</label><br />
            <input
              type="number"
              min={100}
              step={100}
              value={cellSizeMeters}
              onChange={(e) => setCellSizeMeters(parseInt(e.target.value || "1000", 10))}
              style={{ padding:"6px 8px", borderRadius:8, border:"1px solid #ddd", width:120, marginTop:4 }}
            />
          </div>
        </div>

        {/* Mission 4: Results */}
        {selectedCellId && (
          <div style={{ marginTop:12, paddingTop:8, borderTop:"1px solid #eee", fontSize:13 }}>
            <div style={{ fontWeight:600, marginBottom:6 }}>Cell {selectedCellId}</div>
            {cellSummary.best && (
              <div style={{ marginBottom:8 }}>
                <div>Best product (score): <b>{cellSummary.best.properties?.score?.toFixed(2)}</b></div>
                <div>Type: {cellSummary.best.properties?.type}</div>
              </div>
            )}
            {cellSummary.all && (
              <div>
                <div>Infrastructures in cell: <b>{cellSummary.all.length}</b></div>
                <ul style={{ paddingLeft:16, maxHeight:140, overflow:"auto" }}>
                  {cellSummary.all.map((f) => (
                    <li key={f.properties?.id}>
                      #{f.properties?.id} — {f.properties?.type} (score {f.properties?.score?.toFixed(2)})
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// /** helpers (JS) */
// function findGridCellAt(map, grid, pointXY) {
//   const feats = map.queryRenderedFeatures(pointXY, { layers: ["grid-fill", "grid-lines"] });
//   const id = feats.find(f => f.layer.id === "grid-fill" || f.layer.id === "grid-lines")?.properties?.id;
//   if (!id) return null;
//   return grid.features.find(f => f.properties?.id === id) || null;
// }
function findGridCellAt(map, grid, pointXY) {
  // query the layers that actually exist now
  const feats = map.queryRenderedFeatures(pointXY, { layers: ["grid-hit", "grid-lines"] });
  const id = feats.find(f => f.properties?.id)?.properties?.id;
  if (!id) return null;
  return grid.features.find(f => f.properties?.id === id) || null;
}


function pointsInCell(pointsFC, cell) {
  return pointsFC.features.filter(pt => cellContainsPoint(cell, pt));
}
