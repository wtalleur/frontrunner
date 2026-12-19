import { useEffect } from "react";
import { APIProvider, AdvancedMarker, Map, useMap } from "@vis.gl/react-google-maps";
import type { EventFeatureCollection, Household } from "../lib/api";

const MAPS_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
// Advanced markers need a Map ID; DEMO_MAP_ID works for local development.
const MAP_ID = (import.meta.env.VITE_GOOGLE_MAPS_MAP_ID as string | undefined) || "DEMO_MAP_ID";

interface Props {
  households: Household[];
  events?: EventFeatureCollection;
}

export function SignalMap({ households, events }: Props) {
  if (!MAPS_KEY) {
    return (
      <div className="map map-placeholder">
        <p>
          Set <code>VITE_GOOGLE_MAPS_API_KEY</code> to see households and storm footprints on a map.
        </p>
      </div>
    );
  }
  const center = households[0]?.location ?? { lat: 36.06, lng: -95.85 };
  return (
    <APIProvider apiKey={MAPS_KEY}>
      <Map
        className="map"
        mapId={MAP_ID}
        defaultCenter={center}
        defaultZoom={10}
        gestureHandling="greedy"
      >
        {households.map((h) => (
          <AdvancedMarker
            key={h.parcelId}
            position={h.location}
            title={`${h.address ?? ""} · score ${h.score}`}
          >
            <span className="pin" style={{ opacity: 0.4 + h.score / 170 }}>
              {h.score}
            </span>
          </AdvancedMarker>
        ))}
        <FitBounds households={households} />
        {events && <EventLayer events={events} />}
      </Map>
    </APIProvider>
  );
}

function FitBounds({ households }: { households: Household[] }) {
  const map = useMap();
  useEffect(() => {
    if (!map || households.length === 0) return;
    const bounds = new google.maps.LatLngBounds();
    households.forEach((h) => bounds.extend(h.location));
    map.fitBounds(bounds, 48);
  }, [map, households]);
  return null;
}

function EventLayer({ events }: { events: EventFeatureCollection }) {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    const layer = new google.maps.Data({ map });
    layer.addGeoJson(events);
    layer.setStyle((f) => ({
      fillColor: f.getProperty("signal") === "hail" ? "#e8590c" : "#1971c2",
      fillOpacity: 0.12 + 0.25 * Number(f.getProperty("severity") ?? 0),
      strokeWeight: 1,
      strokeColor: "#495057",
    }));
    return () => layer.setMap(null);
  }, [map, events]);
  return null;
}
