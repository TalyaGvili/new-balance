import * as turf from "@turf/turf";
import { project, unproject, EPSG3857 } from "./coord";

/** Build a meter-fixed square grid over current viewport bounds */
export function buildGridGeoJSON(bounds, cellSizeMeters) {
  const [minLon, minLat, maxLon, maxLat] = normalizeBounds(bounds);

  const [minX, minY] = project(minLon, minLat);
  const [maxX, maxY] = project(maxLon, maxLat);

  const features = [];

  const startX = Math.floor(minX / cellSizeMeters) * cellSizeMeters;
  const startY = Math.floor(minY / cellSizeMeters) * cellSizeMeters;

  for (let x = startX; x < maxX; x += cellSizeMeters) {
    for (let y = startY; y < maxY; y += cellSizeMeters) {
      const ringMeters = [
        [x, y],
        [x + cellSizeMeters, y],
        [x + cellSizeMeters, y + cellSizeMeters],
        [x, y + cellSizeMeters],
        [x, y]
      ];
      const ringLonLat = ringMeters.map(([mx, my]) => {
        const { lon, lat } = unproject(mx, my, EPSG3857);
        return [lon, lat];
      });

      const id = `${Math.round(x)}_${Math.round(y)}`;

      features.push({
        type: "Feature",
        properties: { id },
        geometry: { type: "Polygon", coordinates: [ringLonLat] }
      });
    }
  }

  return { type: "FeatureCollection", features };
}


// export function buildGridGeoJSON(bounds, cellSizeMeters) {
//   const [minLon, minLat, maxLon, maxLat] = normalizeBounds(bounds);

//   const [minX, minY] = project(minLon, minLat);
//   const [maxX, maxY] = project(maxLon, maxLat);

//   const features = [];
//   const EPS = 1e-6;

//   const startX = Math.floor(minX / cellSizeMeters) * cellSizeMeters;
//   const startY = Math.floor(minY / cellSizeMeters) * cellSizeMeters;

//   for (let x = startX; x <= maxX - EPS; x += cellSizeMeters) {
//     for (let y = startY; y <= maxY - EPS; y += cellSizeMeters) {
//       const ringMeters = [
//         [x, y],
//         [x + cellSizeMeters, y],
//         [x + cellSizeMeters, y + cellSizeMeters],
//         [x, y + cellSizeMeters],
//         [x, y]
//       ];
//       const ringLonLat = ringMeters.map(([mx, my]) => {
//         const { lon, lat } = unproject(mx, my, EPSG3857);
//         // clamp to valid lon range to avoid tiny wrap artifacts
//         const clampedLon = ((lon + 540) % 360) - 180; // [-180, 180]
//         return [clampedLon, lat];
//       });

//       const id = `${Math.round(x)}_${Math.round(y)}`;

//       features.push({
//         type: "Feature",
//         properties: { id },
//         geometry: { type: "Polygon", coordinates: [ringLonLat] }
//       });
//     }
//   }

//   return { type: "FeatureCollection", features };
// }


export function cellContainsPoint(cell, pt) {
  return turf.booleanPointInPolygon(pt, cell);
}

function normalizeBounds(bounds) {
  // MapLibre bounds object: {_sw:{lng,lat}, _ne:{lng,lat}}
  if (Array.isArray(bounds)) {
    const [[minLon, minLat], [maxLon, maxLat]] = bounds;
    return [minLon, minLat, maxLon, maxLat];
  }
  return [bounds._sw.lng, bounds._sw.lat, bounds._ne.lng, bounds._ne.lat];
}




// // something that could fix the map problems 

// function shiftLonCoord(coord, deltaLon) {
//   // coord: [lon, lat]
//   return [coord[0] + deltaLon, coord[1]];
// }

// function shiftFeatureLon(feat, deltaLon) {
//   if (feat.geometry.type === "Polygon") {
//     const coords = feat.geometry.coordinates.map(ring =>
//       ring.map(c => shiftLonCoord(c, deltaLon))
//     );
//     return { ...feat, geometry: { ...feat.geometry, coordinates: coords } };
//   }
//   if (feat.geometry.type === "MultiPolygon") {
//     const coords = feat.geometry.coordinates.map(poly =>
//       poly.map(ring => ring.map(c => shiftLonCoord(c, deltaLon)))
//     );
//     return { ...feat, geometry: { ...feat.geometry, coordinates: coords } };
//   }
//   return feat;
// }

// function wrapGridForWorldCopies(fc) {
//   // draw the grid in the current world, and the worlds at ±360°
//   const plus  = fc.features.map(f => shiftFeatureLon(f, 360));
//   const minus = fc.features.map(f => shiftFeatureLon(f, -360));
//   return {
//     type: "FeatureCollection",
//     features: [...fc.features, ...plus, ...minus]
//   };
// }
