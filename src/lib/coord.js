import proj4 from "proj4";
import { fromLatLon, toLatLon } from "utm"; // ← named imports

// WGS84
export const EPSG4326 = "+proj=longlat +datum=WGS84 +no_defs";
// WebMercator meters
export const EPSG3857 =
  "+proj=merc +lon_0=0 +k=1 +x_0=0 +y_0=0 +a=6378137 +b=6378137 +units=m +no_defs";

// export function toUTM(lat, lon) {
//   return fromLatLon(lat, lon); // { zoneNumber, zoneLetter, easting, northing }
// }

// 🔧 normalize longitude to [-180, 180]
function normalizeLon(lon) {
  return ((lon + 180) % 360 + 360) % 360 - 180;
}


// export function toUTM(lat, lon) {
//   const u = fromLatLon(lat, lon);
//   // Normalize property names for consistency
//   return {
//     zoneNumber: u.zoneNumber ?? u.zoneNum,
//     zoneLetter: u.zoneLetter ?? "",
//     easting: u.easting,
//     northing: u.northing
//   };
// }
export function toUTM(lat, lon) {
  const L = normalizeLon(lon);
  const u = fromLatLon(lat, L);
  return {
    zoneNumber: u.zoneNumber ?? u.zoneNum,
    zoneLetter: u.zoneLetter ?? "",
    easting: u.easting,
    northing: u.northing
  };
}

export function fromUTM(zoneNumber, zoneLetter, easting, northing) {
  const { latitude, longitude } = toLatLon(easting, northing, zoneNumber, zoneLetter);
  return { lat: latitude, lon: longitude };
}

export function project(lon, lat, from = EPSG4326, to = EPSG3857) {
  return proj4(from, to, [lon, lat]); // [x,y] meters when to=3857
}

export function unproject(x, y, from = EPSG3857, to = EPSG4326) {
  const [lon, lat] = proj4(from, to, [x, y]);
  return { lon, lat };
}
