import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuthStore } from '../services/authStore';

const LOCATION_PRESETS = [
  { name: 'Bangalore Office', address: '456 Tech Park, MG Road', city: 'Bangalore', state: 'Karnataka', country: 'India', lat: 12.9716, lng: 77.5946 },
  { name: 'Hyderabad Center', address: '789 Jubilee Hills Drive', city: 'Hyderabad', state: 'Telangana', country: 'India', lat: 17.3850, lng: 78.4867 },
  { name: 'Chennai Port', address: '12 Marine Lines', city: 'Chennai', state: 'Tamil Nadu', country: 'India', lat: 13.0827, lng: 80.2707 }
];

export const RegisterPage: React.FC = () => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'WAREHOUSE_MANAGER' | 'DRIVER' | 'CUSTOMER'>('WAREHOUSE_MANAGER');
  
  // Driver specific
  const [licenseNumber, setLicenseNumber] = useState('');
  
  // Customer specific
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [country, setCountry] = useState('India');
  const [latitude, setLatitude] = useState(12.9716);
  const [longitude, setLongitude] = useState(77.5946);

  const { register, error, clearError, loading } = useAuthStore();
  const navigate = useNavigate();

  const handlePresetChange = (index: number) => {
    const preset = LOCATION_PRESETS[index];
    if (preset) {
      setAddress(preset.address);
      setCity(preset.city);
      setState(preset.state);
      setCountry(preset.country);
      setLatitude(preset.lat);
      setLongitude(preset.lng);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();

    const registrationData: any = {
      fullName,
      email,
      password,
      role,
    };

    if (role === 'DRIVER') {
      registrationData.licenseNumber = licenseNumber;
    } else if (role === 'CUSTOMER') {
      registrationData.address = address;
      registrationData.city = city;
      registrationData.state = state;
      registrationData.country = country;
      registrationData.latitude = latitude;
      registrationData.longitude = longitude;
    }

    try {
      const user = await register(registrationData);
      if (user.role === 'WAREHOUSE_MANAGER') {
        navigate('/warehouse');
      } else if (user.role === 'DRIVER') {
        navigate('/driver');
      } else if (user.role === 'CUSTOMER') {
        navigate('/customer');
      } else {
        navigate('/');
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 'calc(100vh - 64px)', padding: '40px 20px' }}>
      <div className="card-glass" style={{ width: '100%', maxWidth: '480px' }}>
        <div style={{ textAlign: 'center', marginBottom: '24px' }}>
          <h1 style={{ fontSize: '24px', marginBottom: '8px' }}>Create Account</h1>
          <p>Register a new FleetOps profile</p>
        </div>

        {error && (
          <div style={{ backgroundColor: 'var(--danger-light)', color: 'var(--danger)', padding: '12px', borderRadius: 'var(--radius-sm)', marginBottom: '16px', fontSize: '14px', border: '1px solid var(--danger)' }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Full Name</label>
            <input
              type="text"
              className="form-input"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="John Doe"
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Email Address</label>
            <input
              type="email"
              className="form-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="john@example.com"
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Password</label>
            <input
              type="password"
              className="form-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Select Profile Role</label>
            <select
              className="form-select"
              value={role}
              onChange={(e) => setRole(e.target.value as any)}
            >
              <option value="WAREHOUSE_MANAGER">Warehouse / Inventory Manager</option>
              <option value="DRIVER">Delivery Fleet Driver</option>
              <option value="CUSTOMER">Customer Endpoint Recipient</option>
            </select>
          </div>

          {/* Driver specific */}
          {role === 'DRIVER' && (
            <div className="form-group" style={{ padding: '12px', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)', backgroundColor: 'rgba(0,0,0,0.1)' }}>
              <h3 style={{ marginBottom: '12px', fontSize: '14px', color: '#fff' }}>Driver Credentials</h3>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Driver License Number</label>
                <input
                  type="text"
                  className="form-input"
                  value={licenseNumber}
                  onChange={(e) => setLicenseNumber(e.target.value)}
                  placeholder="DL-MH01-12345"
                  required
                />
              </div>
            </div>
          )}

          {/* Customer specific */}
          {role === 'CUSTOMER' && (
            <div className="form-group" style={{ padding: '16px', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)', backgroundColor: 'rgba(0,0,0,0.1)' }}>
              <h3 style={{ marginBottom: '12px', fontSize: '14px', color: '#fff' }}>Delivery Endpoint Address</h3>
              
              <div className="form-group">
                <label className="form-label">Quick Location Presets (Click to Auto-fill)</label>
                <select className="form-select" onChange={(e) => handlePresetChange(parseInt(e.target.value))}>
                  <option value="">-- Choose Preset or type manually --</option>
                  {LOCATION_PRESETS.map((preset, index) => (
                    <option key={index} value={index}>{preset.name} ({preset.city})</option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Address Line</label>
                <input
                  type="text"
                  className="form-input"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="123 Tech Drive"
                  required
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div className="form-group">
                  <label className="form-label">City</label>
                  <input
                    type="text"
                    className="form-input"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Bangalore"
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">State</label>
                  <input
                    type="text"
                    className="form-input"
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    placeholder="Karnataka"
                    required
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Latitude</label>
                  <input
                    type="number"
                    step="0.0001"
                    className="form-input"
                    value={latitude}
                    onChange={(e) => setLatitude(parseFloat(e.target.value))}
                    required
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Longitude</label>
                  <input
                    type="number"
                    step="0.0001"
                    className="form-input"
                    value={longitude}
                    onChange={(e) => setLongitude(parseFloat(e.target.value))}
                    required
                  />
                </div>
              </div>
            </div>
          )}

          <button type="submit" className="btn btn-primary btn-block" style={{ marginTop: '16px' }} disabled={loading}>
            {loading ? 'Creating Account...' : 'Register Profile'}
          </button>
        </form>

        <div style={{ textAlign: 'center', marginTop: '20px', fontSize: '14px' }}>
          <span style={{ color: 'var(--text-secondary)' }}>Already have an account? </span>
          <Link to="/login" style={{ color: 'var(--primary)', fontWeight: '600', textDecoration: 'none' }}>
            Sign In here
          </Link>
        </div>
      </div>
    </div>
  );
};
