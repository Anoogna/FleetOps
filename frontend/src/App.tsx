// src/App.tsx
import React from 'react';
import { ShipmentList } from '@/components/ShipmentList';
import { TrackingMap } from '@/components/TrackingMap';
import './App.css';

function App() {
  return (
    <div className="app">
      <header style={{
        backgroundColor: '#1976D2',
        color: 'white',
        padding: '20px',
        textAlign: 'center',
      }}>
        <h1>🚚 FleetOps - Logistics Platform</h1>
        <p>Real-time fleet tracking and delivery coordination</p>
      </header>

      <main style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', padding: '20px' }}>
        <div>
          <ShipmentList />
        </div>
        <div>
          <h2>Live Tracking</h2>
          <TrackingMap />
        </div>
      </main>

      <footer style={{
        backgroundColor: '#f5f5f5',
        padding: '20px',
        textAlign: 'center',
        marginTop: '40px',
        borderTop: '1px solid #ddd',
      }}>
        <p>&copy; 2026 FleetOps. All rights reserved.</p>
      </footer>
    </div>
  );
}

export default App;
