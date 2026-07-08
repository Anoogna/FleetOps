import React, { useEffect, useState } from 'react';
import { shipmentAPI, simulationAPI } from '../services/api';
import { useAuthStore } from '../services/authStore';
import { TrackingMap } from '../components/TrackingMap';

export const DriverDashboard: React.FC = () => {
  const { logout, user } = useAuthStore();
  const [assignedShipment, setAssignedShipment] = useState<any>(null);
  const [simState, setSimState] = useState<any>({ progress: 0, delayMinutes: 0, auto: true });
  const [loading, setLoading] = useState(true);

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

    const interval = setInterval(() => {
      if (assignedShipment) {
        // Polling simulation status
        simulationAPI.getState(assignedShipment.id)
          .then((res) => setSimState(res.data))
          .catch(console.error);
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [user]);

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
                    <p style={{ fontWeight: '600' }}>{assignedShipment.destinationCustomer?.name}</p>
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
                    <button className="btn btn-primary btn-block" onClick={() => handleUpdateStatus('AT_WAREHOUSE')}>
                      Arrived at Warehouse
                    </button>
                  )}
                  {assignedShipment.status === 'AT_WAREHOUSE' && (
                    <button className="btn btn-primary btn-block" onClick={() => handleUpdateStatus('IN_TRANSIT')}>
                      Start Delivery Run
                    </button>
                  )}
                  {assignedShipment.status === 'IN_TRANSIT' && (
                    <button className="btn btn-primary btn-block" onClick={() => handleUpdateStatus('ARRIVING')}>
                      Arriving at Customer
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
              <div className="card" style={{ border: '1px solid var(--warning)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
                  <span style={{ fontSize: '20px' }}>⚙️</span>
                  <h2 style={{ fontSize: '16px', color: 'var(--warning)' }}>Digital Twin Simulator</h2>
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
            </>
          ) : (
            <div className="card" style={{ textAlign: 'center', padding: '40px 20px' }}>
              <span style={{ fontSize: '48px', display: 'block', marginBottom: '16px' }}>🟢</span>
              <h2>Available for Dispatch</h2>
              <p style={{ marginTop: '8px', fontSize: '14px' }}>
                You are currently in queue. You will receive a notification when a warehouse manager matches you to a shipment route.
              </p>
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
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text-secondary)' }}>
              No active shipment route mapped. Enable status availability in the sidebar to accept orders.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
export default DriverDashboard;
