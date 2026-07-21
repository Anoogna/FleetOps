import React, { useEffect, useState } from 'react';
import { shipmentAPI } from '../services/api';
import { useAuthStore } from '../services/authStore';
import { TrackingMap } from '../components/TrackingMap';
import { NotificationCenter } from '../components/NotificationCenter';
import { TrackingSocket } from '../services/socket';

export const WarehouseDashboard: React.FC = () => {
  const [shipments, setShipments] = useState<any[]>([]);
  const [selectedShipmentId, setSelectedShipmentId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [drivers, setDrivers] = useState<any[]>([]);
  const [selectedDrivers, setSelectedDrivers] = useState<Record<string, string>>({}); // shipmentId -> driverId

  // Create/Edit states
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [formData, setFormData] = useState<any>({
    originWarehouseId: '',
    customerName: '',
    customerEmail: '',
    customerPhone: '',
    address: '',
    city: '',
    latitude: '',
    longitude: '',
    priority: 'MEDIUM'
  });
  const [warehouses, setWarehouses] = useState<any[]>([]);
  
  // Nearby Drivers states
  const [nearbyDrivers, setNearbyDrivers] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);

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

  const fetchDrivers = async () => {
    try {
      const res = await shipmentAPI.getDrivers();
      setDrivers(res.data);
    } catch (err) {
      console.error('[Warehouse] Failed to load couriers:', err);
    }
  };

  const fetchWarehouses = async () => {
    try {
      const res = await shipmentAPI.getWarehouses();
      setWarehouses(res.data);
      if (res.data.length > 0) {
        setFormData((prev: any) => ({ ...prev, originWarehouseId: res.data[0].id }));
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchShipments();
    fetchDrivers();
    fetchWarehouses();

    // Subscribe to real-time updates via Socket.IO
    const socket = TrackingSocket.connect();

    const handleUpdate = () => {
      console.log('[Warehouse] Socket list update received, fetching latest data');
      fetchShipments();
      fetchDrivers();
    };

    socket.on('shipment:list:update', handleUpdate);
    window.addEventListener('fleetops:shipment-updated', handleUpdate);

    return () => {
      socket.off('shipment:list:update', handleUpdate);
      window.removeEventListener('fleetops:shipment-updated', handleUpdate);
    };
  }, []);

  useEffect(() => {
    if (!selectedShipmentId) return;

    TrackingSocket.subscribeShipment(selectedShipmentId);
    const socket = TrackingSocket.connect();

    const handleShipmentUpdate = (data: any) => {
      console.log('[Warehouse] Socket shipment update:', data);
      setShipments((prevShipments) =>
        prevShipments.map((s) =>
          s.id === data.id ? { ...s, ...data } : s
        )
      );
    };

    const handleETAUpdate = (data: any) => {
      console.log('[Warehouse] Socket ETA update:', data);
      setShipments((prevShipments) =>
        prevShipments.map((s) =>
          s.id === data.shipmentId ? { ...s, eta: data.eta } : s
        )
      );
    };

    socket.on('shipment:updated', handleShipmentUpdate);
    socket.on('eta:updated', handleETAUpdate);

    return () => {
      socket.off('shipment:updated', handleShipmentUpdate);
      socket.off('eta:updated', handleETAUpdate);
    };
  }, [selectedShipmentId]);

  // Removed unused handleDispatch

  const handleSearchNearbyDrivers = async (shipmentId: string) => {
    setIsSearching(true);
    try {
      const res = await shipmentAPI.getNearbyDrivers(shipmentId);
      setNearbyDrivers(res.data);
    } catch (err: any) {
      alert(err.response?.data?.error || 'Search failed');
    } finally {
      setIsSearching(false);
    }
  };

  const handleAutoMatchNearest = async (shipmentId: string) => {
    setIsSearching(true);
    try {
      // simulate retry logic
      let attempt = 0;
      let matched = false;
      while (attempt < 3 && !matched) {
        attempt++;
        console.log(`[Auto-Match] Attempt ${attempt}...`);
        const res = await shipmentAPI.getNearbyDrivers(shipmentId);
        if (res.data.length > 0) {
          const nearest = res.data[0];
          await shipmentAPI.assignDriver(shipmentId, nearest.id);
          alert(`Success! Auto-matched nearest courier: ${nearest.name} (${Math.round(nearest.distance)}km)`);
          matched = true;
          fetchShipments();
          fetchDrivers();
        } else {
          // wait 1.5 seconds before retry
          await new Promise(resolve => setTimeout(resolve, 1500));
        }
      }
      if (!matched) {
        alert('No nearby drivers found after 3 attempts.');
      }
    } catch (err: any) {
      alert(err.response?.data?.error || 'Auto match failed');
    } finally {
      setIsSearching(false);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await shipmentAPI.create({
        originWarehouseId: formData.originWarehouseId,
        customerDetails: {
          name: formData.customerName,
          email: formData.customerEmail,
          phone: formData.customerPhone,
          address: formData.address,
          city: formData.city,
          latitude: parseFloat(formData.latitude),
          longitude: parseFloat(formData.longitude)
        },
        priority: formData.priority
      });
      alert('Shipment created successfully!');
      setIsCreateModalOpen(false);
      window.dispatchEvent(new CustomEvent('fleetops:shipment-updated'));
      fetchShipments();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to create shipment');
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedShipmentId) return;
    try {
      await shipmentAPI.update(selectedShipmentId, {
        priority: formData.priority,
        customerDetails: {
          name: formData.customerName,
          email: formData.customerEmail,
          address: formData.address,
          city: formData.city,
          latitude: parseFloat(formData.latitude),
          longitude: parseFloat(formData.longitude)
        }
      });
      alert('Shipment updated successfully!');
      setIsEditModalOpen(false);
      fetchShipments();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to update shipment');
    }
  };

  const openEditModal = () => {
    const s = shipments.find(s => s.id === selectedShipmentId);
    if (!s) return;
    setFormData({
      originWarehouseId: s.originWarehouseId,
      customerName: s.destinationCustomer?.user?.fullName || '',
      customerEmail: s.destinationCustomer?.user?.email || '',
      customerPhone: s.destinationCustomer?.user?.phone || '',
      address: s.destinationCustomer?.address || '',
      city: s.destinationCustomer?.city || '',
      latitude: s.destinationCustomer?.latitude || '',
      longitude: s.destinationCustomer?.longitude || '',
      priority: s.priority
    });
    setIsEditModalOpen(true);
  };

  const handleDeleteShipment = async (shipmentId: string, shipmentNumber: string) => {
    if (!window.confirm(`Are you sure you want to delete shipment ${shipmentNumber}?`)) return;
    try {
      await shipmentAPI.delete(shipmentId);
      alert(`Shipment ${shipmentNumber} deleted successfully.`);
      window.dispatchEvent(new CustomEvent('fleetops:shipment-updated'));
      if (selectedShipmentId === shipmentId) {
        setSelectedShipmentId(null);
      }
      fetchShipments();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to delete shipment');
    }
  };

  const handleAssignDriver = async (shipmentId: string, driverId: string) => {
    if (!driverId) return;
    try {
      await shipmentAPI.assignDriver(shipmentId, driverId);
      alert('Driver assigned manually successfully!');
      fetchShipments();
      fetchDrivers();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Manual courier assignment failed');
    }
  };

  const handleGenerateMockDrivers = async () => {
    try {
      const res = await shipmentAPI.createDummyDrivers();
      alert(`Verified/created mock drivers: ${res.data.count || 0} active.`);
      fetchDrivers();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to generate mock drivers');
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
          <button className="btn btn-primary btn-sm" style={{ marginRight: '8px' }} onClick={() => setIsCreateModalOpen(true)}>+ Create Shipment</button>
          <span>Manager: <strong>{user?.fullName}</strong></span>
          <NotificationCenter />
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

          {/* Dev Sandbox Toolkit */}
          <div className="card" style={{ padding: '12px', border: '1px dashed var(--warning)' }}>
            <h2 style={{ fontSize: '13px', marginBottom: '8px', color: 'var(--warning)', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span>🛠️</span> Dev Sandbox Toolkit
            </h2>
            <button
              className="btn btn-secondary btn-sm"
              style={{ width: '100%', fontSize: '11px', padding: '6px' }}
              onClick={handleGenerateMockDrivers}
            >
              Generate Mock Couriers Near Hubs
            </button>
            <div style={{ fontSize: '10px', color: 'var(--text-secondary)', marginTop: '6px', textAlign: 'center' }}>
              Couriers: {drivers.length} registered ({drivers.filter(d => d.status === 'AVAILABLE').length} available)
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
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontWeight: '700', fontSize: '13px' }}>{s.shipmentNumber}</span>
                      <button
                        title="Delete shipment"
                        style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '12px', opacity: 0.7 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteShipment(s.id, s.shipmentNumber);
                        }}
                      >
                        🗑️
                      </button>
                    </div>
                    <span className={getStatusBadgeClass(s.status)}>{s.status}</span>
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                    Destination: {s.destinationCustomer?.user?.fullName || 'Loading...'}
                  </div>
                  {s.status === 'PENDING' && (
                    <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }} onClick={(e) => e.stopPropagation()}>
                      <div style={{ display: 'flex', gap: '4px' }}>
                        <button
                          className="btn btn-primary btn-sm"
                          style={{ padding: '4px 8px', fontSize: '11px', flex: 1 }}
                          onClick={() => handleSearchNearbyDrivers(s.id)}
                          disabled={isSearching}
                        >
                          Search Nearby
                        </button>
                        <button
                          className="btn btn-primary btn-sm"
                          style={{ padding: '4px 8px', fontSize: '11px', flex: 1, backgroundColor: 'var(--success)' }}
                          onClick={() => handleAutoMatchNearest(s.id)}
                          disabled={isSearching}
                        >
                          Auto Match Nearest
                        </button>
                      </div>
                      
                      <div style={{ display: 'flex', gap: '4px', marginTop: '4px' }}>
                        <select
                          className="form-select"
                          style={{ padding: '4px', fontSize: '11px', flex: 1, backgroundColor: 'var(--bg-primary)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', borderRadius: '4px' }}
                          value={selectedDrivers[s.id] || ''}
                          onChange={(e) => setSelectedDrivers({ ...selectedDrivers, [s.id]: e.target.value })}
                        >
                          <option value="">-- Manual Assign --</option>
                          {nearbyDrivers.length > 0
                            ? nearbyDrivers.filter(d => d.status === 'AVAILABLE').map(d => (
                                <option key={d.id} value={d.id}>{d.name} ({Math.round(d.distance)}km)</option>
                              ))
                            : drivers.filter(d => d.status === 'AVAILABLE').map(d => (
                                <option key={d.id} value={d.id}>{d.name}</option>
                              ))}
                        </select>
                        <button
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '2px 8px', fontSize: '11px' }}
                          onClick={() => handleAssignDriver(s.id, selectedDrivers[s.id])}
                          disabled={!selectedDrivers[s.id]}
                        >
                          Assign
                        </button>
                      </div>
                    </div>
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
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <h3>Customer endpoint details</h3>
                        <div style={{ display: 'flex', gap: '4px' }}>
                          {s.status === 'PENDING' && (
                            <button className="btn btn-secondary btn-sm" style={{ padding: '2px 8px', fontSize: '10px' }} onClick={openEditModal}>Edit</button>
                          )}
                          <button
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '2px 8px', fontSize: '10px', backgroundColor: 'var(--danger-light)', color: 'var(--danger)', border: '1px solid rgba(239,68,68,0.3)' }}
                            onClick={() => handleDeleteShipment(s.id, s.shipmentNumber)}
                          >
                            Delete 🗑️
                          </button>
                        </div>
                      </div>
                      <p style={{ marginTop: '8px' }}><strong>{s.destinationCustomer?.user?.fullName || 'Loading...'}</strong></p>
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
                      <p style={{ marginTop: '8px' }}>
                        Status: <span className={getStatusBadgeClass(s.status)}>{s.status}</span>
                      </p>
                      <p style={{ marginTop: '4px' }}>Priority: <strong>{s.priority}</strong></p>
                      <p style={{ fontSize: '13px', marginTop: '4px' }}>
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
      {/* Modals for Create and Edit */}
      {isCreateModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content">
            <h2>Create New Shipment</h2>
            <form onSubmit={handleCreateSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '16px' }}>
              <select className="form-select" required value={formData.originWarehouseId} onChange={e => setFormData({...formData, originWarehouseId: e.target.value})}>
                <option value="">Select Origin Warehouse...</option>
                {warehouses.map(w => <option key={w.id} value={w.id}>{w.name} ({w.city})</option>)}
              </select>
              <input type="text" className="form-input" placeholder="Customer Name" required value={formData.customerName} onChange={e => setFormData({...formData, customerName: e.target.value})} />
              <input type="email" className="form-input" placeholder="Customer Email" required value={formData.customerEmail} onChange={e => setFormData({...formData, customerEmail: e.target.value})} />
              <input type="text" className="form-input" placeholder="Customer Phone" value={formData.customerPhone} onChange={e => setFormData({...formData, customerPhone: e.target.value})} />
              <input type="text" className="form-input" placeholder="Address" required value={formData.address} onChange={e => setFormData({...formData, address: e.target.value})} />
              <input type="text" className="form-input" placeholder="City" required value={formData.city} onChange={e => setFormData({...formData, city: e.target.value})} />
              <div style={{ display: 'flex', gap: '8px' }}>
                <input type="number" step="any" className="form-input" placeholder="Latitude" required value={formData.latitude} onChange={e => setFormData({...formData, latitude: e.target.value})} />
                <input type="number" step="any" className="form-input" placeholder="Longitude" required value={formData.longitude} onChange={e => setFormData({...formData, longitude: e.target.value})} />
              </div>
              <select className="form-select" value={formData.priority} onChange={e => setFormData({...formData, priority: e.target.value})}>
                <option value="LOW">LOW</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HIGH">HIGH</option>
              </select>
              <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>Create</button>
                <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={() => setIsCreateModalOpen(false)}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isEditModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content">
            <h2>Edit Shipment Endpoint</h2>
            <form onSubmit={handleEditSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '16px' }}>
              <input type="text" className="form-input" placeholder="Customer Name" required value={formData.customerName} onChange={e => setFormData({...formData, customerName: e.target.value})} />
              <input type="email" className="form-input" placeholder="Customer Email" required value={formData.customerEmail} onChange={e => setFormData({...formData, customerEmail: e.target.value})} />
              <input type="text" className="form-input" placeholder="Address" required value={formData.address} onChange={e => setFormData({...formData, address: e.target.value})} />
              <input type="text" className="form-input" placeholder="City" required value={formData.city} onChange={e => setFormData({...formData, city: e.target.value})} />
              <div style={{ display: 'flex', gap: '8px' }}>
                <input type="number" step="any" className="form-input" placeholder="Latitude" required value={formData.latitude} onChange={e => setFormData({...formData, latitude: e.target.value})} />
                <input type="number" step="any" className="form-input" placeholder="Longitude" required value={formData.longitude} onChange={e => setFormData({...formData, longitude: e.target.value})} />
              </div>
              <select className="form-select" value={formData.priority} onChange={e => setFormData({...formData, priority: e.target.value})}>
                <option value="LOW">LOW</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HIGH">HIGH</option>
              </select>
              <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>Save Changes</button>
                <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={() => setIsEditModalOpen(false)}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
export default WarehouseDashboard;
