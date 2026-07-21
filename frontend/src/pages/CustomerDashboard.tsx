import React, { useEffect, useState } from 'react';
import { shipmentAPI } from '../services/api';
import { useAuthStore } from '../services/authStore';
import { TrackingMap } from '../components/TrackingMap';
import { NotificationCenter } from '../components/NotificationCenter';
import { TrackingSocket } from '../services/socket';

export const CustomerDashboard: React.FC = () => {
  const { logout, user } = useAuthStore();
  const [shipments, setShipments] = useState<any[]>([]);
  const [selectedShipmentId, setSelectedShipmentId] = useState<string | null>(null);
  const [shipmentDetails, setShipmentDetails] = useState<any>(null);
  const [events, setEvents] = useState<any[]>([]);
  
  // Form states for shipment request
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [originWarehouseId, setOriginWarehouseId] = useState('');
  const [priority, setPriority] = useState('MEDIUM');
  const [formSuccess, setFormSuccess] = useState('');
  const [formError, setFormError] = useState('');

  const fetchCustomerShipments = async () => {
    try {
      const res = await shipmentAPI.list();
      const customerId = user?.customer?.id;
      if (!customerId) return;
      const filtered = res.data.filter((s: any) => s.destinationCustomerId === customerId);
      setShipments(filtered);
      
      if (filtered.length > 0 && !selectedShipmentId) {
        setSelectedShipmentId(filtered[0].id);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchWarehouses = async () => {
    try {
      const res = await shipmentAPI.getWarehouses();
      setWarehouses(res.data);
      if (res.data.length > 0) {
        setOriginWarehouseId(res.data[0].id);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchShipmentDetails = async () => {
    if (!selectedShipmentId) return;
    try {
      const res = await shipmentAPI.getById(selectedShipmentId);
      setShipmentDetails(res.data);
      setEvents(res.data.shipmentEvents || []);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchCustomerShipments();
    fetchWarehouses();

    const socket = TrackingSocket.connect();
    const handleListUpdate = () => {
      console.log('[Customer] Socket list update received, fetching shipments');
      fetchCustomerShipments();
    };

    socket.on('shipment:list:update', handleListUpdate);
    window.addEventListener('fleetops:shipment-updated', handleListUpdate);

    return () => {
      socket.off('shipment:list:update', handleListUpdate);
      window.removeEventListener('fleetops:shipment-updated', handleListUpdate);
    };
  }, [user]);

  useEffect(() => {
    fetchShipmentDetails();

    if (!selectedShipmentId) return;

    TrackingSocket.subscribeShipment(selectedShipmentId);
    const socket = TrackingSocket.connect();

    const handleUpdate = (data: any) => {
      if (data.id === selectedShipmentId || data.shipmentId === selectedShipmentId) {
        console.log('[Customer] Shipment update received, refetching details');
        fetchShipmentDetails();
        fetchCustomerShipments();
      }
    };

    socket.on('shipment:updated', handleUpdate);
    socket.on('eta:updated', handleUpdate);

    return () => {
      socket.off('shipment:updated', handleUpdate);
      socket.off('eta:updated', handleUpdate);
    };
  }, [selectedShipmentId]);

  const handleRequestShipment = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');
    try {
      const res = await shipmentAPI.create({
        originWarehouseId,
        priority,
      });
      setFormSuccess(`Order created: ${res.data.shipmentNumber}`);
      window.dispatchEvent(new CustomEvent('fleetops:shipment-updated'));
      await fetchCustomerShipments();
      setSelectedShipmentId(res.data.id);
    } catch (err: any) {
      setFormError(err.response?.data?.error || 'Failed to create shipment request');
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

  const getStepStatus = (stepName: string, currentStatus: string) => {
    const statuses = ['PENDING', 'ASSIGNED', 'AT_WAREHOUSE', 'IN_TRANSIT', 'ARRIVING', 'DELIVERED'];
    const stepIndex = statuses.indexOf(stepName);
    const currentIndex = statuses.indexOf(currentStatus);
    
    if (currentStatus === 'DELAYED' && stepName === 'IN_TRANSIT') {
      return 'active';
    }

    if (stepIndex < currentIndex) return 'completed';
    if (stepIndex === currentIndex) return 'active';
    return 'pending';
  };

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo">
          <span>📦</span>
          <span>FleetOps - Customer Portal</span>
        </div>
        <div className="user-badge">
          <span>Recipient: <strong>{user?.fullName}</strong></span>
          <NotificationCenter />
          <button className="btn btn-secondary btn-sm" onClick={logout}>Sign Out</button>
        </div>
      </header>

      <div className="dashboard-layout" style={{ gridTemplateColumns: '380px 1fr' }}>
        {/* Left column: Create Form, select dropdown, and milestones stepper */}
        <div className="sidebar" style={{ gap: '16px', overflowY: 'auto', maxHeight: 'calc(100vh - 64px)' }}>
          
          {/* Request Shipment Form */}
          <div className="card" style={{ padding: '16px' }}>
            <h2 style={{ fontSize: '15px', marginBottom: '12px' }}>Request New Delivery</h2>
            
            {formSuccess && <div style={{ color: 'var(--success)', fontSize: '12px', marginBottom: '8px' }}>{formSuccess}</div>}
            {formError && <div style={{ color: 'var(--danger)', fontSize: '12px', marginBottom: '8px' }}>{formError}</div>}

            <form onSubmit={handleRequestShipment}>
              <div className="form-group" style={{ marginBottom: '8px' }}>
                <label className="form-label">Warehouse Source</label>
                <select className="form-select" value={originWarehouseId} onChange={(e) => setOriginWarehouseId(e.target.value)}>
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>{w.name} ({w.city})</option>
                  ))}
                </select>
              </div>

              <div className="form-group" style={{ marginBottom: '12px' }}>
                <label className="form-label">Delivery Priority</label>
                <select className="form-select" value={priority} onChange={(e) => setPriority(e.target.value)}>
                  <option value="LOW">Low (Standard)</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High (Express)</option>
                </select>
              </div>

              <button type="submit" className="btn btn-primary btn-block btn-sm">Place Delivery Order</button>
            </form>
          </div>

          {/* Select shipment card */}
          <div className="card" style={{ padding: '16px' }}>
            <label className="form-label" style={{ marginBottom: '8px', display: 'block' }}>Select Order to Track</label>
            <select
              className="form-select"
              style={{ width: '100%' }}
              value={selectedShipmentId || ''}
              onChange={(e) => setSelectedShipmentId(e.target.value)}
            >
              {shipments.length === 0 && <option value="">No shipments found</option>}
              {shipments.map((s) => (
                <option key={s.id} value={s.id}>{s.shipmentNumber} ({s.status})</option>
              ))}
            </select>
          </div>

          {/* Stepper Milestones tracker */}
          {shipmentDetails ? (
            <div className="card" style={{ padding: '16px' }}>
              <h2 style={{ fontSize: '15px', marginBottom: '12px' }}>Milestone Tracker</h2>
              <div className="stepper">
                <div className="step-item">
                  <div className={`step-circle ${getStepStatus('PENDING', shipmentDetails.status)}`} />
                  <div className="step-content">
                    <span className="step-title">Order Placed</span>
                    <span className="step-desc">Warehouse received order</span>
                  </div>
                </div>

                <div className="step-item">
                  <div className={`step-circle ${getStepStatus('ASSIGNED', shipmentDetails.status)}`} />
                  <div className="step-content">
                    <span className="step-title">Courier Booked</span>
                    <span className="step-desc">Driver matched to vehicle</span>
                  </div>
                </div>

                <div className="step-item">
                  <div className={`step-circle ${getStepStatus('AT_WAREHOUSE', shipmentDetails.status)}`} />
                  <div className="step-content">
                    <span className="step-title">At Warehouse</span>
                    <span className="step-desc">Courier loading cargo</span>
                  </div>
                </div>

                <div className="step-item">
                  <div className={`step-circle ${getStepStatus('IN_TRANSIT', shipmentDetails.status)}`} />
                  <div className="step-content">
                    <span className="step-title">In Transit</span>
                    <span className="step-desc">Out for delivery</span>
                  </div>
                </div>

                <div className="step-item">
                  <div className={`step-circle ${getStepStatus('ARRIVING', shipmentDetails.status)}`} />
                  <div className="step-content">
                    <span className="step-title">Arriving Soon</span>
                    <span className="step-desc">Vehicle in nearby geofence</span>
                  </div>
                </div>

                <div className="step-item">
                  <div className={`step-circle ${getStepStatus('DELIVERED', shipmentDetails.status)}`} />
                  <div className="step-content">
                    <span className="step-title">Delivered</span>
                    <span className="step-desc">Shipment signed & verified</span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="card" style={{ padding: '24px', textAlign: 'center', color: 'var(--text-secondary)' }}>
              Select an order to view milestone updates.
            </div>
          )}
        </div>

        {/* Right main area: Live map and Audit Event Logs */}
        <div className="main-content">
          {shipmentDetails ? (
            <div style={{ display: 'grid', gridTemplateRows: '1fr auto', gap: '24px', height: '100%' }}>
              
              {/* Map Card */}
              <div className="card" style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: 0, overflow: 'hidden', height: '480px' }}>
                <div style={{ padding: '16px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h2>Live Package Tracker Map</h2>
                  <div>
                    Status: <span className={getStatusBadgeClass(shipmentDetails.status)} style={{ marginRight: '12px' }}>{shipmentDetails.status}</span>
                    ETA: <strong style={{ color: 'var(--primary)' }}>{shipmentDetails.eta ? new Date(shipmentDetails.eta).toLocaleTimeString() : 'N/A'}</strong>
                  </div>
                </div>
                <div style={{ flex: 1, position: 'relative' }}>
                  <TrackingMap shipmentId={shipmentDetails.id} />
                </div>
              </div>

              {/* Event Logs Card */}
              <div className="card" style={{ padding: '16px' }}>
                <h2 style={{ fontSize: '16px', marginBottom: '12px' }}>Shipment History & Audits</h2>
                <div className="table-container" style={{ maxHeight: '200px', overflowY: 'auto' }}>
                  <table className="custom-table">
                    <thead>
                      <tr>
                        <th>Milestone Event</th>
                        <th>Source</th>
                        <th>Coordinates Logged</th>
                        <th>Time occurred</th>
                      </tr>
                    </thead>
                    <tbody>
                      {events.length === 0 && (
                        <tr>
                          <td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>
                            No events logged yet.
                          </td>
                        </tr>
                      )}
                      {events.map((e: any) => (
                        <tr key={e.id}>
                          <td><strong>{e.eventType.replace(/_/g, ' ')}</strong></td>
                          <td><span className="badge badge-pending">{e.eventSource}</span></td>
                          <td>
                            {e.latitude ? `${e.latitude.toFixed(4)}, ${e.longitude.toFixed(4)}` : 'N/A'}
                          </td>
                          <td>{new Date(e.occurredAt).toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text-secondary)' }}>
              No active shipment selected for live tracking visualizer.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
export default CustomerDashboard;
