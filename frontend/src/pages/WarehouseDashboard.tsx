import React, { useEffect, useState } from 'react';
import { shipmentAPI } from '../services/api';
import { useAuthStore } from '../services/authStore';
import { TrackingMap } from '../components/TrackingMap';

export const WarehouseDashboard: React.FC = () => {
  const [shipments, setShipments] = useState<any[]>([]);
  const [selectedShipmentId, setSelectedShipmentId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const { logout, user } = useAuthStore();

  const fetchShipments = async () => {
    try {
      const res = await shipmentAPI.list();
      setShipments(res.data);
      if (res.data.length > 0 && !selectedShipmentId) {
        setSelectedShipmentId(res.data[0].id);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchShipments();

    const interval = setInterval(fetchShipments, 8000);
    return () => clearInterval(interval);
  }, []);

  const handleDispatch = async (id: string) => {
    try {
      await shipmentAPI.dispatch(id);
      alert('Shipment dispatched! Driver matched.');
      fetchShipments();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Dispatch matching failed');
    }
  };

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case 'PENDING': return 'badge badge-pending';
      case 'ASSIGNED': return 'badge badge-assigned';
      case 'AT_WAREHOUSE': return 'badge badge-warehouse';
      case 'IN_TRANSIT': return 'badge badge-transit';
      case 'ARRIVING': return 'badge badge-arriving';
      case 'DELIVERED': return 'badge badge-delivered';
      case 'DELAYED': return 'badge badge-delayed';
      default: return 'badge';
    }
  };

  const filteredShipments = shipments.filter((s) => {
    if (statusFilter === 'ALL') return true;
    if (statusFilter === 'PENDING') return s.status === 'PENDING';
    if (statusFilter === 'ACTIVE') return ['ASSIGNED', 'AT_WAREHOUSE', 'IN_TRANSIT', 'ARRIVING', 'DELAYED'].includes(s.status);
    if (statusFilter === 'DELIVERED') return s.status === 'DELIVERED';
    return true;
  });

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo">
          <span>📦</span>
          <span>FleetOps - Warehouse Hub</span>
        </div>
        <div className="user-badge">
          <span>Manager: <strong>{user?.fullName}</strong></span>
          <button className="btn btn-secondary btn-sm" onClick={logout}>Sign Out</button>
        </div>
      </header>

      <div className="dashboard-layout" style={{ gridTemplateColumns: '360px 1fr' }}>
        {/* Left column: Operational filters and Shipment list */}
        <div className="sidebar" style={{ gap: '20px', overflowY: 'auto', maxHeight: 'calc(100vh - 64px)' }}>
          
          {/* Operational Metrics Card */}
          <div className="card" style={{ padding: '16px' }}>
            <h2 style={{ fontSize: '15px', marginBottom: '12px' }}>Operational Overview</h2>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '13px' }}>
              <div style={{ padding: '8px', backgroundColor: 'rgba(0,0,0,0.1)', borderRadius: '4px', textAlign: 'center' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Pending Requests</span>
                <p style={{ fontSize: '18px', fontWeight: '700', color: 'var(--warning)', marginTop: '4px' }}>
                  {shipments.filter(s => s.status === 'PENDING').length}
                </p>
              </div>
              <div style={{ padding: '8px', backgroundColor: 'rgba(0,0,0,0.1)', borderRadius: '4px', textAlign: 'center' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Active Shipments</span>
                <p style={{ fontSize: '18px', fontWeight: '700', color: 'var(--primary)', marginTop: '4px' }}>
                  {shipments.filter(s => ['ASSIGNED', 'AT_WAREHOUSE', 'IN_TRANSIT', 'ARRIVING', 'DELAYED'].includes(s.status)).length}
                </p>
              </div>
            </div>
          </div>

          {/* Status Filter Selector Tabs */}
          <div style={{ display: 'flex', gap: '4px', borderBottom: '1px solid var(--border-color)', paddingBottom: '8px' }}>
            {['ALL', 'PENDING', 'ACTIVE', 'DELIVERED'].map((filter) => (
              <button
                key={filter}
                onClick={() => setStatusFilter(filter)}
                style={{
                  flex: 1,
                  padding: '6px 0',
                  fontSize: '11px',
                  fontWeight: '700',
                  borderRadius: '4px',
                  backgroundColor: statusFilter === filter ? 'var(--primary)' : 'transparent',
                  color: statusFilter === filter ? '#fff' : 'var(--text-secondary)',
                  border: 'none',
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
              >
                {filter}
              </button>
            ))}
          </div>

          {/* Shipment List */}
          <div className="card" style={{ padding: '16px', flex: 1, display: 'flex', flexDirection: 'column' }}>
            <h2 style={{ fontSize: '15px', marginBottom: '12px' }}>Incoming Orders ({filteredShipments.length})</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', overflowY: 'auto', maxHeight: '420px' }}>
              {filteredShipments.length === 0 && (
                <div style={{ textAlign: 'center', padding: '20px', color: 'var(--text-secondary)', fontSize: '13px' }}>
                  No shipments matches the selected filter.
                </div>
              )}
              {filteredShipments.map((s) => (
                <div
                  key={s.id}
                  onClick={() => setSelectedShipmentId(s.id)}
                  style={{
                    padding: '12px',
                    borderRadius: 'var(--radius-sm)',
                    border: s.id === selectedShipmentId ? '1px solid var(--primary)' : '1px solid var(--border-color)',
                    backgroundColor: s.id === selectedShipmentId ? 'rgba(59, 130, 246, 0.05)' : 'rgba(0,0,0,0.1)',
                    cursor: 'pointer',
                    transition: 'all 0.2s'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <span style={{ fontWeight: '700', fontSize: '13px' }}>{s.shipmentNumber}</span>
                    <span className={getStatusBadgeClass(s.status)}>{s.status}</span>
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                    Destination: {s.destinationCustomer?.name || 'Loading...'}
                  </div>
                  {s.status === 'PENDING' && (
                    <button
                      className="btn btn-primary btn-sm"
                      style={{ marginTop: '8px', padding: '4px 8px', fontSize: '11px', width: '100%' }}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDispatch(s.id);
                      }}
                    >
                      Assign Proximity Courier (100km)
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right column: Live tracking details and map */}
        <div className="main-content">
          {selectedShipmentId ? (
            <div style={{ display: 'grid', gridTemplateRows: '1fr auto', gap: '24px', height: '100%' }}>
              <div className="card" style={{ display: 'flex', flexDirection: 'column', padding: '0', overflow: 'hidden', height: '550px' }}>
                <div style={{ padding: '16px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h2>Live Shipment Coordinates Map</h2>
                  <span>Tracking: <strong>{shipments.find(s => s.id === selectedShipmentId)?.shipmentNumber}</strong></span>
                </div>
                <div style={{ flex: 1, position: 'relative' }}>
                  <TrackingMap shipmentId={selectedShipmentId} />
                </div>
              </div>

              {/* Shipment Info details */}
              {(() => {
                const s = shipments.find(s => s.id === selectedShipmentId);
                if (!s) return null;
                return (
                  <div className="card grid grid-cols-3 gap-16">
                    <div>
                      <h3>Customer endpoint details</h3>
                      <p style={{ marginTop: '8px' }}><strong>{s.destinationCustomer?.name}</strong></p>
                      <p style={{ fontSize: '13px' }}>{s.destinationCustomer?.address}, {s.destinationCustomer?.city}</p>
                    </div>
                    <div>
                      <h3>Carrier Allocation</h3>
                      <p style={{ marginTop: '8px' }}>
                        Driver: <strong>{s.assignedDriver?.user?.fullName || 'Unassigned'}</strong>
                      </p>
                      <p style={{ fontSize: '13px' }}>
                        Vehicle: {s.assignedVehicle?.vehicleNumber ? `${s.assignedVehicle.vehicleNumber} (${s.assignedVehicle.type})` : 'Unassigned'}
                      </p>
                    </div>
                    <div>
                      <h3>Status Tracker</h3>
                      <p style={{ marginTop: '8px' }}>Priority: <strong>{s.priority}</strong></p>
                      <p style={{ fontSize: '13px' }}>
                        ETA: {s.eta ? new Date(s.eta).toLocaleString() : 'Not dispatched'}
                      </p>
                    </div>
                  </div>
                );
              })()}
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text-secondary)' }}>
              Select a shipment to track live metrics and courier route.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
export default WarehouseDashboard;
