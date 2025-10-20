// import * as turf from "@turf/turf";

// /** Adds properties.count to each grid cell */
// export function computeCellStats(grid, pointsFC) {
//   const features = grid.features.map((cell) => {
//     const count = pointsFC.features.reduce(
//       (acc, pt) => (turf.booleanPointInPolygon(pt, cell) ? acc + 1 : acc),
//       0
//     );
//     return { ...cell, properties: { ...(cell.properties || {}), count } };
//   });
//   return { type: "FeatureCollection", features };
// }
import * as turf from "@turf/turf";

export function computeCellStats(grid, pointsFC) {
  const features = grid.features.map((cell) => {
    const [minX, minY, maxX, maxY] = turf.bbox(cell);
    let count = 0;
    for (const pt of pointsFC.features) {
      const [x, y] = pt.geometry.coordinates;
      if (x < minX || x > maxX || y < minY || y > maxY) continue; // fast reject
      if (turf.booleanPointInPolygon(pt, cell)) count++;
    }
    return { ...cell, properties: { ...(cell.properties || {}), count } };
  });
  return { type: "FeatureCollection", features };
}
