import React from "react";
import { Source, Layer } from "react-map-gl/maplibre";

export function PointSource({ id, data }) {
  return <Source id={id} type="geojson" data={data} />;
}

/** Green → Red heatmap using 'score' property */
export function HeatmapLayers({ sourceId }) {
  return (
    <>
      <Layer
        id={`${sourceId}-heat`}
        type="heatmap"
        source={sourceId}
        maxzoom={15}
        paint={{
          "heatmap-weight": ["coalesce", ["get", "score"], 0.5],
          "heatmap-intensity": [
            "interpolate", ["linear"], ["zoom"],
            0, 0.5,
            9, 1.2,
            13, 2.0
          ],
          "heatmap-color": [
            "interpolate",
            ["linear"],
            ["heatmap-density"],
            0.0, "rgba(0,255,0,0)",
            0.2, "rgba(0,200,0,0.6)",
            0.4, "rgba(180,200,0,0.7)",
            0.6, "rgba(255,165,0,0.8)",
            0.8, "rgba(255,0,0,0.9)"
          ],
          "heatmap-radius": [
            "interpolate", ["linear"], ["zoom"],
            0, 2,
            9, 20,
            13, 40
          ],
          "heatmap-opacity": 0.9
        }}
      />
      <Layer
        id={`${sourceId}-points`}
        type="circle"
        source={sourceId}
        // minzoom={12}
        paint={{
          "circle-radius": 4,
          "circle-color": [
            "interpolate", ["linear"], ["get", "score"],
            0, "#00aa00",
            1, "#ff0000"
          ],
          "circle-stroke-width": 1,
          "circle-stroke-color": "#fff"
        }}
      />
    </>
  );
}
