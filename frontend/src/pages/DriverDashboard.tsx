import React, { useEffect, useState } from 'react';
import { shipmentAPI, simulationAPI, driverAPI, trackingAPI } from '../services/api';
import { useAuthStore } from '../services/authStore';
import { TrackingMap } from '../components/TrackingMap';
import { TrackingSocket } from '../services/socket';
import { NotificationCenter } from '../components/NotificationCenter';

export const DriverDashboard: React.FC = () => {
  const { logout, user } = useAuthStore();
  const [assignedShipment, setAssignedShipment] = useState<any>(null);
  const [simState, setSimState] = useState<any>({ progress: 0, delayMinutes: 0, auto: true });
  const [loading, setLoading] = useState(true);
  const [driverStatus, setDriverStatus] = useState<string>(user?.driver?.status || 'AVAILABLE');
  const [driverLocation, setDriverLocation] = useState<[number, number] | undefined>(
    user?.driver?.currentLatitude ? [user?.driver?.currentLatitude, user?.driver?.currentLongitude] : undefined
  );

  const fetchAssignedShipment = async () => {
    try {
      if (!user?.driver?.id) {
        setLoading(false);
        return;
      }
      
      const res = await shipmentAPI.list({ driverId: user.driver.id });
      // Find the first active shipment (not delivered or cancelled)
      const active = res.data.find((s: any) => s.status !== 'DELIVERED' && s.status !== 'CANCELLED');
      setAssignedShipment(active || null);
      
      if (active) {
        // Fetch simulation status
        const simRes = await simulationAPI.getState(active.id);
        setSimState(simRes.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAssignedShipment();

    // Subscribe to real-time updates via Socket.IO
    const socket = TrackingSocket.connect();

    const handleUpdate = () => {
      console.log('[Driver] Socket update received, refetching assigned shipment');
      fetchAssignedShipment();
    };

    socket.on('shipment:list:update', handleUpdate);
    socket.on('notification', handleUpdate);
    window.addEventListener('fleetops:shipment-updated', handleUpdate);

    if (assignedShipment) {
      TrackingSocket.subscribeShipment(assignedShipment.id);
      socket.on('shipment:updated', handleUpdate);
      socket.on('eta:updated', handleUpdate);
    }

    return () => {
      socket.off('shipment:list:update', handleUpdate);
      socket.off('notification', handleUpdate);
      window.removeEventListener('fleetops:shipment-updated', handleUpdate);
      if (assignedShipment) {
        socket.off('shipment:updated', handleUpdate);
        socket.off('eta:updated', handleUpdate);
      }
    };
  }, [user, assignedShipment?.id]);

  // Publish live location tracking via Socket.IO
  useEffect(() => {
    if (!user || user.role !== 'DRIVER' || !user.driver) return;

    const socket = TrackingSocket.connect();
    let watchId: number;

    const reportLocation = (lat: number, lon: number) => {
      console.log(`[Socket] Sending driver location: [${lat}, ${lon}]`);
      socket.emit('driver:location', {
        driverId: user.driver.id,
        latitude: lat,
        longitude: lon,
        shipmentId: assignedShipment?.id
      });
    };

    if (navigator.geolocation) {
      watchId = navigator.geolocation.watchPosition(
        (position) => {
          const { latitude, longitude } = position.coords;
          reportLocation(latitude, longitude);
        },
        (error) => {
          console.warn('[GPS] Geolocation warning or permission denied:', error);
          // Fallback to sending driver's last known database coordinates
          const defaultLat = user.driver?.currentLatitude || assignedShipment?.originWarehouse?.latitude || 19.076;
          const defaultLon = user.driver?.currentLongitude || assignedShipment?.originWarehouse?.longitude || 72.8479;
          reportLocation(defaultLat, defaultLon);
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
      );
    } else {
      // Periodic updates fallback
      const mockInterval = setInterval(() => {
        const defaultLat = user.driver?.currentLatitude || assignedShipment?.originWarehouse?.latitude || 19.076;
        const defaultLon = user.driver?.currentLongitude || assignedShipment?.originWarehouse?.longitude || 72.8479;
        reportLocation(defaultLat, defaultLon);
      }, 10000);
      return () => clearInterval(mockInterval);
    }

    return () => {
      if (watchId) {
        navigator.geolocation.clearWatch(watchId);
      }
    };
  }, [user, assignedShipment?.id]);

  const handleToggleAuto = async () => {
    if (!assignedShipment) return;
    try {
      const nextAuto = !simState.auto;
      const res = await simulationAPI.toggleAuto(assignedShipment.id, nextAuto);
      setSimState(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const handleToggleStatus = async () => {
    const nextStatus = driverStatus === 'AVAILABLE' ? 'UNAVAILABLE' : 'AVAILABLE';
    try {
      await driverAPI.updateStatus(nextStatus);
      setDriverStatus(nextStatus);
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to update status');
    }
  };

  const handleMapClick = async (lat: number, lng: number) => {
    if (assignedShipment) return; // Only mock location if not actively driving route
    try {
      setDriverLocation([lat, lng]);
      await trackingAPI.publishLocation({
        driverId: user?.driver?.id,
        shipmentId: 'SIMULATION',
        latitude: lat,
        longitude: lng
      });
      // also emit socket 
      const socket = TrackingSocket.connect();
      socket.emit('driver:location', {
        driverId: user?.driver?.id,
        latitude: lat,
        longitude: lng,
        shipmentId: 'SIMULATION'
      });
    } catch (err) {
      console.error(err);
    }
  };

  const handleStep = async () => {
    if (!assignedShipment) return;
    try {
      const res = await simulationAPI.step(assignedShipment.id, 10);
      setSimState(res.data);
      fetchAssignedShipment();
    } catch (err) {
      console.error(err);
    }
  };

  const handleDelay = async () => {
    if (!assignedShipment) return;
    try {
      const res = await simulationAPI.delay(assignedShipment.id, 10);
      setSimState(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const handleReset = async () => {
    if (!assignedShipment) return;
    if (window.confirm('Are you sure you want to reset simulation progress back to 0%?')) {
      try {
        await simulationAPI.reset(assignedShipment.id);
        alert('Simulation progress reset!');
        fetchAssignedShipment();
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleUpdateStatus = async (nextStatus: string) => {
    if (!assignedShipment) return;
    try {
      await shipmentAPI.updateStatus(assignedShipment.id, nextStatus);
      alert(`Shipment status updated to ${nextStatus}!`);
      fetchAssignedShipment();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to update status');
    }
  };

  const handleAccept = async () => {
    if (!assignedShipment) return;
    try {
      await shipmentAPI.accept(assignedShipment.id);
      alert('Shipment assignment accepted! Proceed to warehouse origin.');
      fetchAssignedShipment();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to accept shipment');
    }
  };

  const handleReject = async () => {
    if (!assignedShipment) return;
    if (window.confirm('Are you sure you want to decline/reject this shipment assignment?')) {
      try {
        await shipmentAPI.reject(assignedShipment.id);
        alert('Shipment assignment declined.');
        setAssignedShipment(null);
        fetchAssignedShipment();
      } catch (err: any) {
        alert(err.response?.data?.error || 'Failed to decline shipment');
      }
    }
  };

  if (loading) {
    return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', color: '#fff' }}>Loading driver profile...</div>;
  }

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo">
          <span>🚚</span>
          <span>FleetOps - Driver Console</span>
        </div>
        <div className="user-badge">
          <span>Courier: <strong>{user?.fullName}</strong></span>
          <span style={{ fontSize: '12px', padding: '2px 8px', borderRadius: '4px', backgroundColor: '#0f172a' }}>
            ID: {user?.driver?.licenseNumber}
          </span>
          <NotificationCenter />
          <button className="btn btn-secondary btn-sm" onClick={logout}>Sign Out</button>
        </div>
      </header>

      <div className="dashboard-layout" style={{ gridTemplateColumns: '400px 1fr' }}>
        {/* Left Sidebar controls */}
        <div className="sidebar" style={{ gap: '24px', overflowY: 'auto' }}>
          {assignedShipment ? (
            <>
              {/* Delivery Details Card */}
              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                  <h2 style={{ fontSize: '18px' }}>Active Delivery</h2>
                  <span className="badge badge-transit">{assignedShipment.status}</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '14px' }}>
                  <div>
                    <span style={{ color: 'var(--text-secondary)' }}>Shipment Number:</span>
                    <p style={{ fontWeight: '700' }}>{assignedShipment.shipmentNumber}</p>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-secondary)' }}>Warehouse Origin:</span>
                    <p style={{ fontWeight: '600' }}>{assignedShipment.originWarehouse?.name}</p>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-secondary)' }}>Customer Endpoint:</span>
                    <p style={{ fontWeight: '600' }}>{assignedShipment.destinationCustomer?.user?.fullName || 'Loading...'}</p>
                    <p style={{ fontSize: '12px' }}>{assignedShipment.destinationCustomer?.address}</p>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-secondary)' }}>Priority:</span>
                    <p style={{ fontWeight: '700', color: assignedShipment.priority === 'HIGH' ? 'var(--danger)' : 'var(--text-primary)' }}>
                      {assignedShipment.priority}
                    </p>
                  </div>
                </div>
              </div>

              {/* Status Actions */}
              <div className="card">
                <h2 style={{ fontSize: '16px', marginBottom: '16px' }}>Workflow Triggers</h2>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {assignedShipment.status === 'ASSIGNED' && (
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button className="btn btn-primary" style={{ flex: 1, backgroundColor: 'var(--success)' }} onClick={handleAccept}>
                        Accept Route
                      </button>
                      <button className="btn btn-danger" style={{ flex: 1 }} onClick={handleReject}>
                        Decline
                      </button>
                    </div>
                  )}
                  {assignedShipment.status === 'ACCEPTED' && (
                    <button className="btn btn-primary btn-block" onClick={() => handleUpdateStatus('AT_WAREHOUSE')}>
                      Arrived at Warehouse
                    </button>
                  )}
                  {assignedShipment.status === 'AT_WAREHOUSE' && (
                    <button className="btn btn-primary btn-block" onClick={() => handleUpdateStatus('IN_TRANSIT')}>
                      Start Cargo Loading & Transit
                    </button>
                  )}
                  {assignedShipment.status === 'IN_TRANSIT' && (
                    <button className="btn btn-primary btn-block" onClick={() => handleUpdateStatus('ARRIVING')}>
                      Arrived In Nearby Zone
                    </button>
                  )}
                  {assignedShipment.status === 'ARRIVING' && (
                    <button className="btn btn-primary btn-block" style={{ backgroundColor: 'var(--success)' }} onClick={() => handleUpdateStatus('DELIVERED')}>
                      Confirm Cargo Delivery
                    </button>
                  )}
                </div>
              </div>

              {/* Driver Simulator Controls */}
              {assignedShipment.status !== 'ASSIGNED' && (
                <div className="card" style={{ border: '1px solid var(--warning)' }}>
                  <div style={{ display: 'align-items', gap: '8px', marginBottom: '16px' }}>
                    <span style={{ fontSize: '20px' }}>⚙️</span>
                    <h2 style={{ fontSize: '16px', color: 'var(--warning)', display: 'inline', marginLeft: '6px' }}>Digital Twin Simulator</h2>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '13px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>Route Progress:</span>
                      <strong>{simState.progress}%</strong>
                    </div>
                    <div className="form-group" style={{ height: '8px', backgroundColor: 'var(--bg-primary)', borderRadius: '4px', overflow: 'hidden', marginBottom: 0 }}>
                      <div style={{ height: '100%', width: `${simState.progress}%`, backgroundColor: 'var(--warning)' }} />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>Traffic Delay:</span>
                      <strong>{simState.delayMinutes} mins</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>Mode:</span>
                      <strong>{simState.auto ? '🤖 Auto Drive (5s intervals)' : '👤 Manual controls'}</strong>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '8px' }}>
                      <button className="btn btn-secondary btn-sm" onClick={handleToggleAuto}>
                        {simState.auto ? 'Pause Auto' : 'Resume Auto'}
                      </button>
                      <button className="btn btn-secondary btn-sm" onClick={handleStep} disabled={simState.progress >= 100}>
                        Step Drive (+10%)
                      </button>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                      <button className="btn btn-secondary btn-sm" onClick={handleDelay}>
                        Add Traffic (+10m)
                      </button>
                      <button className="btn btn-secondary btn-sm" onClick={handleReset}>
                        Reset Progress
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="card" style={{ textAlign: 'center', padding: '40px 20px' }}>
              <span style={{ fontSize: '48px', display: 'block', marginBottom: '16px' }}>🟢</span>
              <h2>Dispatch Queue</h2>
              <p style={{ marginTop: '8px', fontSize: '14px', marginBottom: '24px' }}>
                You are currently in queue. You will receive a notification when a warehouse manager matches you to a shipment route.
              </p>
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '16px' }}>
                <span>Current Status: <strong>{driverStatus}</strong></span>
                <button 
                  className={`btn ${driverStatus === 'AVAILABLE' ? 'btn-danger' : 'btn-primary'}`} 
                  onClick={handleToggleStatus}
                >
                  {driverStatus === 'AVAILABLE' ? 'Go Offline' : 'Go Online'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right main area: Live map */}
        <div className="main-content">
          {assignedShipment ? (
            <div className="card" style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: 0, overflow: 'hidden', height: '100%' }}>
              <div style={{ padding: '16px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2>Live Route Navigation Map</h2>
                <span style={{ fontSize: '14px' }}>Destination: <strong>{assignedShipment.destinationCustomer?.city}</strong></span>
              </div>
              <div style={{ flex: 1, position: 'relative' }}>
                <TrackingMap shipmentId={assignedShipment.id} />
              </div>
            </div>
          ) : (
            <div className="card" style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: 0, overflow: 'hidden', height: '100%' }}>
              <div style={{ padding: '16px', borderBottom: '1px solid var(--border-color)' }}>
                <h2>Interactive Location Sandbox</h2>
                <p style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Click anywhere on the map to spoof your current GPS location for the dispatcher to see.</p>
              </div>
              <div style={{ flex: 1, position: 'relative' }}>
                <TrackingMap 
                  interactiveMode={true} 
                  onMapClick={handleMapClick} 
                  driverLocation={driverLocation}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
export default DriverDashboard;
