// src/components/ShipmentList.tsx
import React from 'react';
import { useShipments } from '@/hooks/useShipments';
import type { Shipment } from '@/types';

export const ShipmentList: React.FC = () => {
  const { shipments, loading, error, dispatch } = useShipments();

  const handleDispatch = async (shipmentId: string) => {
    try {
      await dispatch(shipmentId);
      alert('Shipment dispatched!');
    } catch (err) {
      alert(`Dispatch failed: ${err}`);
    }
  };

  if (loading) return <div>Loading shipments...</div>;
  if (error) return <div>Error: {error}</div>;

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'DELIVERED':
        return '#4CAF50';
      case 'IN_TRANSIT':
        return '#2196F3';
      case 'AT_WAREHOUSE':
        return '#FF9800';
      case 'ASSIGNED':
        return '#FFC107';
      case 'PENDING':
        return '#9E9E9E';
      case 'DELAYED':
        return '#F44336';
      default:
        return '#757575';
    }
  };

  return (
    <div style={{ padding: '20px' }}>
      <h2>Shipments</h2>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ backgroundColor: '#f5f5f5' }}>
            <th style={{ padding: '10px', textAlign: 'left', borderBottom: '1px solid #ddd' }}>
              Shipment #
            </th>
            <th style={{ padding: '10px', textAlign: 'left', borderBottom: '1px solid #ddd' }}>
              Status
            </th>
            <th style={{ padding: '10px', textAlign: 'left', borderBottom: '1px solid #ddd' }}>
              Driver
            </th>
            <th style={{ padding: '10px', textAlign: 'left', borderBottom: '1px solid #ddd' }}>
              ETA
            </th>
            <th style={{ padding: '10px', textAlign: 'left', borderBottom: '1px solid #ddd' }}>
              Action
            </th>
          </tr>
        </thead>
        <tbody>
          {shipments.map((shipment: Shipment) => (
            <tr key={shipment.id} style={{ borderBottom: '1px solid #ddd' }}>
              <td style={{ padding: '10px' }}>{shipment.shipmentNumber}</td>
              <td style={{ padding: '10px' }}>
                <span
                  style={{
                    backgroundColor: getStatusColor(shipment.status),
                    color: 'white',
                    padding: '5px 10px',
                    borderRadius: '4px',
                  }}
                >
                  {shipment.status}
                </span>
              </td>
              <td style={{ padding: '10px' }}>
                {shipment.assignedDriver?.user?.fullName || '-'}
              </td>
              <td style={{ padding: '10px' }}>
                {shipment.eta
                  ? new Date(shipment.eta).toLocaleString()
                  : '-'}
              </td>
              <td style={{ padding: '10px' }}>
                {shipment.status === 'PENDING' && (
                  <button
                    onClick={() => handleDispatch(shipment.id)}
                    style={{
                      padding: '5px 10px',
                      backgroundColor: '#2196F3',
                      color: 'white',
                      border: 'none',
                      borderRadius: '4px',
                      cursor: 'pointer',
                    }}
                  >
                    Dispatch
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
