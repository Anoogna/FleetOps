import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../services/authStore';
import './HomePage.css';

export const HomePage: React.FC = () => {
  const { isAuthenticated, user, loading } = useAuthStore();
  const navigate = useNavigate();

  // Simulated live telemetry stats
  const [telemetry, setTelemetry] = useState({
    activeShipments: 142,
    avgEta: 24,
    deliveredToday: 918,
  });

  useEffect(() => {
    const interval = setInterval(() => {
      setTelemetry((prev) => {
        const deltaShipments = Math.random() > 0.5 ? 1 : -1;
        const newShipments = Math.max(120, prev.activeShipments + deltaShipments);
        const deltaDelivered = Math.random() > 0.3 ? 1 : 0;
        return {
          activeShipments: newShipments,
          avgEta: Math.max(15, Math.min(35, prev.avgEta + (Math.random() > 0.5 ? 0.2 : -0.2))),
          deliveredToday: prev.deliveredToday + deltaDelivered,
        };
      });
    }, 3000);

    return () => clearInterval(interval);
  }, []);

  const handleDashboardRedirect = () => {
    if (!user) return;
    if (user.role === 'WAREHOUSE_MANAGER') {
      navigate('/warehouse');
    } else if (user.role === 'DRIVER') {
      navigate('/driver');
    } else if (user.role === 'CUSTOMER') {
      navigate('/customer');
    } else {
      navigate('/login');
    }
  };

  const getDashboardLabel = () => {
    if (!user) return 'Dashboard';
    switch (user.role) {
      case 'WAREHOUSE_MANAGER':
        return 'Warehouse Hub';
      case 'DRIVER':
        return 'Driver Console';
      case 'CUSTOMER':
        return 'Customer Portal';
      default:
        return 'Dashboard';
    }
  };

  const scrollToSection = (id: string) => {
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="homepage-container">
      {/* Navigation Bar */}
      <nav className="home-navbar">
        <Link to="/" className="home-logo">
          <span>📦</span> FleetOps
        </Link>
        <ul className="nav-links">
          <li>
            <button
              onClick={() => scrollToSection('features')}
              style={{ background: 'none', border: 'none', cursor: 'pointer' }}
              className="nav-link"
            >
              Features
            </button>
          </li>
          <li>
            <button
              onClick={() => scrollToSection('roles')}
              style={{ background: 'none', border: 'none', cursor: 'pointer' }}
              className="nav-link"
            >
              System Roles
            </button>
          </li>
          <li>
            <button
              onClick={() => scrollToSection('workflow')}
              style={{ background: 'none', border: 'none', cursor: 'pointer' }}
              className="nav-link"
            >
              How It Works
            </button>
          </li>
          <li>
            <button
              onClick={() => scrollToSection('tech-stack')}
              style={{ background: 'none', border: 'none', cursor: 'pointer' }}
              className="nav-link"
            >
              Tech Stack
            </button>
          </li>
        </ul>
        <div className="nav-actions">
          {loading ? (
            <span style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>Checking session...</span>
          ) : isAuthenticated ? (
            <button onClick={handleDashboardRedirect} className="btn btn-primary btn-sm">
              🚀 {getDashboardLabel()}
            </button>
          ) : (
            <>
              <Link to="/login" className="btn btn-secondary btn-sm" style={{ textDecoration: 'none' }}>
                Sign In
              </Link>
              <Link to="/register" className="btn btn-primary btn-sm" style={{ textDecoration: 'none' }}>
                Register
              </Link>
            </>
          )}
        </div>
      </nav>

      {/* Hero Section */}
      <header className="hero-section">
        <div className="hero-content">
          <div className="hero-tag">Real-Time Telemetry & Dispatch</div>
          <h1 className="hero-title">
            Next-Gen Logistics & Live Routing Orchestration
          </h1>
          <p className="hero-subtitle">
            FleetOps integrates warehouses, couriers, and clients into a singular, highly responsive web-socket environment. Watch shipments route dynamically, auto-assign couriers, and track deliveries down to the second.
          </p>
          <div className="hero-buttons">
            {isAuthenticated ? (
              <button onClick={handleDashboardRedirect} className="btn btn-primary">
                Enter Your Dashboard
              </button>
            ) : (
              <>
                <Link to="/register" className="btn btn-primary" style={{ textDecoration: 'none' }}>
                  Get Started Free
                </Link>
                <button onClick={() => scrollToSection('features')} className="btn btn-secondary">
                  Explore Features
                </button>
              </>
            )}
          </div>
        </div>

        {/* Live Visual Telemetry Simulation */}
        <div className="hero-visual">
          <div className="visual-container">
            <div className="visual-title">
              <span style={{ fontWeight: 700, fontSize: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                📡 Live Dispatch Simulation
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span className="visual-status-dot"></span>
                <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>ONLINE</span>
              </div>
            </div>

            <div className="simulated-map">
              <div className="simulated-grid"></div>
              {/* Warehouse Node */}
              <div className="node node-warehouse">
                🏢
              </div>
              <div className="route-path"></div>
              {/* Courier Dot moving along path */}
              <div className="courier-dot"></div>
              {/* Customer Node */}
              <div className="node node-customer">
                🏠
              </div>
              
              {/* Decorative Labels */}
              <div style={{ position: 'absolute', top: '15%', left: '12%', fontSize: '9px', color: 'var(--primary)', fontWeight: 'bold' }}>
                WH-EAST-01
              </div>
              <div style={{ position: 'absolute', bottom: '15%', right: '12%', fontSize: '9px', color: 'var(--info)', fontWeight: 'bold' }}>
                CUSTOMER-REC
              </div>
            </div>

            <div className="visual-stats">
              <div className="v-stat">
                <div className="v-stat-val">{telemetry.activeShipments}</div>
                <div className="v-stat-lbl">Active Ships</div>
              </div>
              <div className="v-stat">
                <div className="v-stat-val">{telemetry.avgEta.toFixed(1)}m</div>
                <div className="v-stat-lbl">Avg Transit</div>
              </div>
              <div className="v-stat">
                <div className="v-stat-val">{telemetry.deliveredToday}</div>
                <div className="v-stat-lbl">Delivered</div>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Stats Section */}
      <section className="stats-section">
        <div className="stats-grid">
          <div className="stat-card">
            <h3>&lt; 50ms</h3>
            <p>WebSocket Broadcast Latency</p>
          </div>
          <div className="stat-card">
            <h3>100%</h3>
            <p>Automated Distance Auto-Matching</p>
          </div>
          <div className="stat-card">
            <h3>Live</h3>
            <p>Interactive Map Tracking (Leaflet)</p>
          </div>
        </div>
      </section>

      {/* Features List Section */}
      <section id="features" className="roles-section" style={{ paddingBottom: '40px' }}>
        <div className="section-header">
          <span className="section-subtitle">Core Platform Capabilities</span>
          <h2 className="section-title">High-Performance Logistics Tools</h2>
        </div>
        <div className="roles-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
          <div className="card">
            <div className="role-icon-box">⚡</div>
            <div className="role-card-content" style={{ minHeight: 'unset' }}>
              <h3 style={{ fontSize: '18px', marginBottom: '8px' }}>WebSockets-Powered ETAs</h3>
              <p style={{ minHeight: 'unset', fontSize: '13.5px', marginBottom: '0px' }}>
                Instant notifications and immediate page re-renders as couriers report check-ins, delayed ETAs, or completed deliveries.
              </p>
            </div>
          </div>
          <div className="card">
            <div className="role-icon-box">🗺️</div>
            <div className="role-card-content" style={{ minHeight: 'unset' }}>
              <h3 style={{ fontSize: '18px', marginBottom: '8px' }}>Interactive Mapping</h3>
              <p style={{ minHeight: 'unset', fontSize: '13.5px', marginBottom: '0px' }}>
                Leaflet.js client integration overlays real-time driver coordinates on actual roads for transparent dispatch auditing.
              </p>
            </div>
          </div>
          <div className="card">
            <div className="role-icon-box">🧠</div>
            <div className="role-card-content" style={{ minHeight: 'unset' }}>
              <h3 style={{ fontSize: '18px', marginBottom: '8px' }}>Smart Route Matching</h3>
              <p style={{ minHeight: 'unset', fontSize: '13.5px', marginBottom: '0px' }}>
                Calculate spatial coordinate offsets using spherical law of cosines distance bounds to match nearest available couriers.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Roles & System Actors Section */}
      <section id="roles" className="roles-section" style={{ paddingTop: '40px' }}>
        <div className="section-header">
          <span className="section-subtitle">Modular Workspaces</span>
          <h2 className="section-title">Designed for Three Essential Operators</h2>
        </div>

        <div className="roles-grid">
          {/* Warehouse Manager */}
          <div className="card role-card">
            <div className="role-card-content">
              <div className="role-icon-box">🏭</div>
              <h3>Warehouse Managers</h3>
              <p>
                Control supply dispatch, auto-match available couriers, generate dummy mock couriers, and trace routing.
              </p>
              <ul className="role-features-list">
                <li>Create & Edit Shipments</li>
                <li>Search & Auto-Assign Nearest Driver</li>
                <li>Live Telemetry Map Dashboard</li>
              </ul>
            </div>
            <Link to="/login" className="btn btn-secondary btn-block" style={{ textDecoration: 'none' }}>
              Explore Manager Workspace
            </Link>
          </div>

          {/* Drivers */}
          <div className="card role-card">
            <div className="role-card-content">
              <div className="role-icon-box">🚚</div>
              <h3>Drivers & Couriers</h3>
              <p>
                A mobile-responsive interface showing current cargo list, map routes, and location telemetry broadcast controls.
              </p>
              <ul className="role-features-list">
                <li>Broadcast Live Location Coordinates</li>
                <li>Simulate Transit and Checkpoints</li>
                <li>Update Shipment Status on the go</li>
              </ul>
            </div>
            <Link to="/login" className="btn btn-secondary btn-block" style={{ textDecoration: 'none' }}>
              Explore Driver Interface
            </Link>
          </div>

          {/* Customers */}
          <div className="card role-card">
            <div className="role-card-content">
              <div className="role-icon-box">👤</div>
              <h3>Customers & Clients</h3>
              <p>
                A clean status hub where end clients receive instant updates and trace their deliveries on standard maps.
              </p>
              <ul className="role-features-list">
                <li>Real-Time Live Map Tracking</li>
                <li>Check Detailed Event Timeline</li>
                <li>Receive Live Delivery Status Pushes</li>
              </ul>
            </div>
            <Link to="/login" className="btn btn-secondary btn-block" style={{ textDecoration: 'none' }}>
              Explore Customer Portal
            </Link>
          </div>
        </div>
      </section>

      {/* How it Works / Workflow Section */}
      <section id="workflow" className="workflow-section">
        <div className="workflow-container">
          <div className="section-header" style={{ marginBottom: '80px' }}>
            <span className="section-subtitle">System Workflow</span>
            <h2 className="section-title">The Lifecycle of a Shipment</h2>
          </div>

          <div className="workflow-grid">
            <div className="workflow-step">
              <div className="step-num">1</div>
              <h3>Orchestrate Dispatch</h3>
              <p>
                A warehouse manager creates a shipment, inputting customer details and coordinates. FleetOps queries active nearby couriers.
              </p>
            </div>
            <div className="workflow-step">
              <div className="step-num">2</div>
              <h3>Dynamic Telemetry</h3>
              <p>
                The driver accepts and begins transit. The driver's device streams coordinate frames to Node.js, broadcasting to tracking sessions.
              </p>
            </div>
            <div className="workflow-step">
              <div className="step-num">3</div>
              <h3>Real-Time Completion</h3>
              <p>
                As the driver reaches coordinates, they sign off. Customers view the final status immediately without page reloads.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Tech Stack section */}
      <section id="tech-stack" className="tech-section">
        <div className="section-header">
          <span className="section-subtitle">Architecture System</span>
          <h2 className="section-title">Powered by Modern Standards</h2>
        </div>

        <div className="tech-grid">
          <div className="tech-card">
            <span className="tech-icon">⚛️</span>
            <span className="tech-name">React 18</span>
            <span className="tech-desc">Component Driven SPA</span>
          </div>
          <div className="tech-card">
            <span className="tech-icon">⚡</span>
            <span className="tech-name">Vite</span>
            <span className="tech-desc">Ultra-fast bundling</span>
          </div>
          <div className="tech-card">
            <span className="tech-icon">🔌</span>
            <span className="tech-name">Socket.IO</span>
            <span className="tech-desc">Bi-directional WebSockets</span>
          </div>
          <div className="tech-card">
            <span className="tech-icon">🗺️</span>
            <span className="tech-name">Leaflet.js</span>
            <span className="tech-desc">Vector Tile Maps</span>
          </div>
          <div className="tech-card">
            <span className="tech-icon">🛡️</span>
            <span className="tech-name">TypeScript</span>
            <span className="tech-desc">Safe Type System</span>
          </div>
        </div>
      </section>

      {/* Bottom CTA section */}
      <section className="cta-section">
        <div className="cta-box">
          <h2 className="cta-title">Streamline Your Supply Operations Today</h2>
          <p className="cta-desc">
            Experience real-time logistics orchestration. Sign up now or check out our manager and client dashboard systems.
          </p>
          <div style={{ display: 'flex', gap: '16px' }}>
            {isAuthenticated ? (
              <button onClick={handleDashboardRedirect} className="btn btn-primary">
                Go to Dashboard
              </button>
            ) : (
              <>
                <Link to="/register" className="btn btn-primary" style={{ textDecoration: 'none' }}>
                  Create Free Account
                </Link>
                <Link to="/login" className="btn btn-secondary" style={{ textDecoration: 'none' }}>
                  Sign In
                </Link>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="home-footer">
        <div className="footer-content">
          <div className="footer-brand">
            <span>📦</span> FleetOps — Intelligent Logistics System
          </div>
          <div className="footer-links">
            <span>© {new Date().getFullYear()} FleetOps Inc. All rights reserved.</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
