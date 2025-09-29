import { Polygon, Popup } from "react-leaflet";
import { getColorByDate, getColorByAccuracy } from "../../utils/mapUtils";

export default function GeometriesLayer({
  geometries,
  show,
  colorByDate,
  showGrid,
}) {
  if (!show || showGrid) return null;

  return (
    <>
      {geometries.map((geom) => (
        <Polygon
          key={geom.id}
          positions={geom.coordinates}
          pathOptions={{
            color: colorByDate
              ? getColorByDate(geom.date)
              : getColorByAccuracy(geom.accuracy),
          }}
        >
          <Popup>
            <div>
              <strong>{geom.name}</strong>
              <br />
              Date: {geom.date}
              <br />
              Accuracy: {geom.accuracy}
            </div>
          </Popup>
        </Polygon>
      ))}
    </>
  );
}
