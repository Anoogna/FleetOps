// src/components/TrackingMap.tsx
import React, { useEffect, useState } from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
} from 'react-leaflet';
import L from 'leaflet';
import { useVehicleTracking } from '@/hooks/useTracking';
import type { VehicleLocation } from '@/types';

interface TrackingMapProps {
  vehicleId?: string;
  shipmentId?: string;
  center?: [number, number];
  zoom?: number;
}

const redIcon = L.icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-red.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/0.7.7/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

const greenIcon = L.icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-green.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/0.7.7/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

export const TrackingMap: React.FC<TrackingMapProps> = ({
  vehicleId,
  center = [20.5937, 78.9629], // India center
  zoom = 7,
}) => {
  const { location, locations } = useVehicleTracking(vehicleId || '');
  const [route, setRoute] = useState<[number, number][]>([]);
  console.log('Tracking vehicle:', vehicleId);
  useEffect(() => {
    if (locations.length > 0) {
      setRoute(locations.map((loc) => [loc.latitude, loc.longitude]));
    }
  }, [locations]);

  return (
    <div style={{ width: '100%', height: '500px' }}>
      <MapContainer
        center={center}
        zoom={zoom}
        scrollWheelZoom={false}
        style={{ width: '100%', height: '100%' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {route.length > 0 && <Polyline positions={route} color="blue" />}

        {location && (
          <Marker position={[location.latitude, location.longitude]} icon={redIcon}>
            <Popup>
              Vehicle Location
              <br />
              Speed: {location.speedKmph} km/h
              <br />
              Updated: {new Date(location.recordedAt).toLocaleTimeString()}
            </Popup>
          </Marker>
        )}
      </MapContainer>
    </div>
  );
};
