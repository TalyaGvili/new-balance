"use client";
import dynamic from "next/dynamic";

// Prevent SSR issues with react-leaflet
const MapView = dynamic(() => import("@/components/Map"), { ssr: false });

export default function MapPage() {
  return <MapView />;
}
