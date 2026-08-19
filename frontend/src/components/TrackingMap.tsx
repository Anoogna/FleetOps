// src/components/TrackingMap.tsx
import React, { useEffect, useState } from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  useMapEvents,
} from 'react-leaflet';
import L from 'leaflet';
import { TrackingSocket } from '@/services/socket';
import { shipmentAPI } from '@/services/api';
import 'leaflet/dist/leaflet.css';

interface TrackingMapProps {
  shipmentId?: string;
  center?: [number, number];
  zoom?: number;
  interactiveMode?: boolean;
  onMapClick?: (lat: number, lng: number) => void;
  driverLocation?: [number, number];
}

// Fix default leaflet icons
const blueIcon = L.icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-blue.png',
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

const redIcon = L.icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-red.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/0.7.7/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

export const TrackingMap: React.FC<TrackingMapProps> = ({
  shipmentId,
  center = [19.076, 72.8479], // Mumbai center default
  zoom = 6,
  interactiveMode = false,
  onMapClick,
  driverLocation,
}) => {
  const [shipment, setShipment] = useState<any>(null);
  const [vehicleLatLon, setVehicleLatLon] = useState<[number, number] | null>(null);

  // Sync prop-provided driverLocation if available (used for unassigned interactive driver dashboard)
  useEffect(() => {
    if (driverLocation) {
      setVehicleLatLon(driverLocation);
    }
  }, [driverLocation]);

  // Click Handler component
  const MapClickHandler = () => {
    useMapEvents({
      click(e) {
        if (interactiveMode && onMapClick) {
          onMapClick(e.latlng.lat, e.latlng.lng);
        }
      },
    });
    return null;
  };
  const [routeLine, setRouteLine] = useState<[number, number][]>([]);
  const [historyTrail, setHistoryTrail] = useState<[number, number][]>([]);

  // Fetch initial shipment details (origin, destination, routes)
  useEffect(() => {
    if (!shipmentId) {
      setShipment(null);
      setVehicleLatLon(null);
      setRouteLine([]);
      setHistoryTrail([]);
      return;
    }

    // Reset states for the new shipment before fetching
    setShipment(null);
    setVehicleLatLon(null);
    setRouteLine([]);
    setHistoryTrail([]);

    const fetchDetails = async () => {
      try {
        const res = await shipmentAPI.getById(shipmentId);
        setShipment(res.data);
        
        // Setup initial vehicle position if assigned and has coordinates
        if (res.data.assignedDriver?.currentLatitude && res.data.assignedDriver?.currentLongitude) {
          setVehicleLatLon([res.data.assignedDriver.currentLatitude, res.data.assignedDriver.currentLongitude]);
        } else if (res.data.originWarehouse) {
          setVehicleLatLon([res.data.originWarehouse.latitude, res.data.originWarehouse.longitude]);
        }

        // Setup route line
        if (res.data.shipmentRoute) {
          const route = res.data.shipmentRoute;
          if (route.routeGeometry && route.routeGeometry.coordinates) {
            // GeoJSON coordinates are [lng, lat] -> convert to [lat, lng] for leaflet
            const coords = route.routeGeometry.coordinates.map((pt: number[]) => [pt[1], pt[0]] as [number, number]);
            setRouteLine(coords);
          }
        }

        // Setup history trail from existing vehicle locations
        if (res.data.vehicleLocations && Array.isArray(res.data.vehicleLocations)) {
          const trailCoords = res.data.vehicleLocations.map((loc: any) => [loc.latitude, loc.longitude] as [number, number]);
          setHistoryTrail(trailCoords);
        }
      } catch (err) {
        console.error('[Map] Failed to fetch shipment details:', err);
      }
    };

    fetchDetails();

    // Subscribe to Socket.io real-time events
    TrackingSocket.subscribeShipment(shipmentId);
    
    const socket = TrackingSocket.connect();
    
    // Listen for live vehicle location updates
    const handleLocationUpdate = (data: any) => {
      console.log('[Map] Socket location update received:', data);
      if (data.latitude && data.longitude) {
        setVehicleLatLon([data.latitude, data.longitude]);
        setHistoryTrail((prev) => [...prev, [data.latitude, data.longitude]]);
      }
    };

    // Listen for shipment state modifications
    const handleShipmentState = (data: any) => {
      console.log('[Map] Socket shipment state update:', data);
      setShipment((prev: any) => {
        if (!prev) return data;
        return { ...prev, ...data };
      });
      if (data.assignedDriver?.currentLatitude) {
        setVehicleLatLon([data.assignedDriver.currentLatitude, data.assignedDriver.currentLongitude]);
      }
    };

    socket.on('vehicle:location', handleLocationUpdate);
    socket.on('shipment:state', handleShipmentState);
    socket.on('shipment:updated', handleShipmentState);

    return () => {
      socket.off('vehicle:location', handleLocationUpdate);
      socket.off('shipment:state', handleShipmentState);
      socket.off('shipment:updated', handleShipmentState);
    };
  }, [shipmentId]);

  // Adjust center based on loaded shipment origin
  const mapCenter: [number, number] = shipment?.originWarehouse 
    ? [shipment.originWarehouse.latitude, shipment.originWarehouse.longitude] 
    : center;

  return (
    <div style={{ width: '100%', height: '100%', minHeight: '350px' }}>
      <MapContainer
        center={mapCenter}
        zoom={zoom}
        style={{ width: '100%', height: '100%' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapClickHandler />

        {/* Planned Route path line */}
        {routeLine.length > 0 && (
          <Polyline positions={routeLine} color="#64748b" dashArray="5, 10" weight={3} />
        )}

        {/* Trail path line (where driver has moved) */}
        {historyTrail.length > 0 && (
          <Polyline positions={historyTrail} color="#3b82f6" weight={4} />
        )}

        {/* Warehouse Origin marker */}
        {shipment?.originWarehouse && (
          <Marker position={[shipment.originWarehouse.latitude, shipment.originWarehouse.longitude]} icon={blueIcon}>
            <Popup>
              <strong>Origin Warehouse</strong>
              <br />
              {shipment.originWarehouse.name}
              <br />
              {shipment.originWarehouse.city}
            </Popup>
          </Marker>
        )}

        {/* Customer Destination marker */}
        {shipment?.destinationCustomer && (
          <Marker position={[shipment.destinationCustomer.latitude, shipment.destinationCustomer.longitude]} icon={greenIcon}>
            <Popup>
              <strong>Customer Endpoint</strong>
              <br />
              {shipment.destinationCustomer.user?.fullName || 'Customer'}
              <br />
              {shipment.destinationCustomer.address}
            </Popup>
          </Marker>
        )}

        {/* Real-time Vehicle Current Marker */}
        {vehicleLatLon && (
          <Marker position={vehicleLatLon} icon={redIcon}>
            <Popup>
              <strong>Active Delivery Courier</strong>
              <br />
              Status: {shipment?.status || 'Active'}
              <br />
              ETA: {shipment?.eta ? new Date(shipment.eta).toLocaleTimeString() : 'N/A'}
              {shipment?.progress !== undefined && (
                <>
                  <br />
                  Progress: {shipment.progress}%
                </>
              )}
            </Popup>
          </Marker>
        )}
      </MapContainer>
    </div>
  );
};
export default TrackingMap;
