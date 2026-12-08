import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Scanner } from '@yudiel/react-qr-scanner';
import { supabase } from '../supabaseClient';
import { Sun, Moon } from 'lucide-react';
import './GuardDashboard.css';

// Icons
const VipIcon = () => (
  <span className="menu-badge">VIP</span>
);
const QrIcon = () => (
  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" />
    <path d="M14 14h2v2h-2zM16 16h2v2h-2zM18 18h3v3h-3zM14 18h2v2h-2zM18 14h3v2h-3z" />
  </svg>
);
const LogsIcon = () => (
  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="5" y="2" width="14" height="20" rx="2" />
    <line x1="9" y1="7" x2="15" y2="7" />
    <line x1="9" y1="11" x2="15" y2="11" />
    <line x1="9" y1="15" x2="13" y2="15" />
  </svg>
);
const QueueIcon = () => (
  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
    <circle cx="9" cy="7" r="4"></circle>
    <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
    <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
  </svg>
);
const ActiveIcon = () => (
  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <circle cx="12" cy="10" r="3" />
    <path d="M7 20.662V19a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1.662" />
  </svg>
);
const PowerIcon = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M18.36 6.64a9 9 0 1 1-12.73 0" />
    <line x1="12" y1="2" x2="12" y2="12" />
  </svg>
);
const ArrowRight = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ width: '100%', height: '100%' }}>
    <line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline>
  </svg>
);

const formatDateDisplay = (dateStr) => {
  if (!dateStr) return '';
  if (dateStr.match(/^\d{4}-\d{2}-\d{2}$/)) {
    const [y, m, d] = dateStr.split('-');
    return `${m}/${d}/${y}`;
  }
  const d = new Date(dateStr);
  if (!isNaN(d.getTime())) {
    const mn = String(d.getMonth() + 1).padStart(2, '0');
    const dy = String(d.getDate()).padStart(2, '0');
    const yr = d.getFullYear();
    return `${mn}/${dy}/${yr}`;
  }
  return dateStr;
};


const formatTime = (t) => {
  if (!t) return null;
  if (/am|pm/i.test(t)) return t;
  const parts = t.split(':');
  if (parts.length < 2) return t;
  let h = parseInt(parts[0], 10);
  const m = parts[1].padStart(2, '0');
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m} ${ampm}`;
};
const GATE_OPTIONS = ['Main Gate', 'South Gate', 'Elementary Gate', 'Gate 6 Admin'];

const getLocalISO = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const buildVipPurpose = ({ passengers = '1', carModel = '', carColor = '', plate = '', contact = '' }) => {
  const cleanModel = (carModel || '').trim();
  const cleanColor = (carColor || '').trim();
  const cleanPlate = (plate || '').trim();
  const cleanContact = (contact || '').trim();

  let vehicleStr = '—';
  if (cleanModel && cleanColor) {
    vehicleStr = `${cleanModel} (${cleanColor})`;
  } else if (cleanModel) {
    vehicleStr = cleanModel;
  } else if (cleanColor) {
    vehicleStr = `— (${cleanColor})`;
  }

  return `VIP | Passengers: ${passengers || 1} | Vehicle: ${vehicleStr} | Plate: ${cleanPlate || '—'} | Contact: ${cleanContact || '—'}`;
};

function VipArrivalDetailsModal({ vip, onCancel, onConfirm }) {
  const [form, setForm] = useState({
    plate: vip?.plate || '',
    carModel: vip?.car_model || '',
    carColor: vip?.car_color || '',
    contactPerson: vip?.contact_person || '',
    personToVisit: vip?.person_to_visit || vip?.destination || '',
    gateIn: ''
  });
  const [saving, setSaving] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (
      !form.plate.trim() ||
      !form.carModel.trim() ||
      !form.carColor.trim() ||
      !form.contactPerson.trim() ||
      !form.personToVisit.trim()
    ) {
      return;
    }

    setSaving(true);
    try {
      await onConfirm({
        plate: form.plate.trim(),
        carModel: form.carModel.trim(),
        carColor: form.carColor.trim(),
        contactPerson: form.contactPerson.trim(),
        personToVisit: form.personToVisit.trim(),
        gateIn: form.gateIn || null
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      id="vip-arrival-modal"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.58)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '18px',
        zIndex: 10000
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '480px',
          maxHeight: '92vh',
          overflowY: 'auto',
          background: '#ffffff',
          borderRadius: '20px',
          padding: '26px 24px',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.25)',
          color: '#1a2820',
          borderTop: '5px solid #eab308'
        }}
      >
        <h3 style={{ margin: '0 0 4px', fontSize: '1.3rem', fontWeight: '800', color: '#1a2820' }}>
          Complete VIP Arrival Details
        </h3>
        <p style={{ margin: '0 0 16px', fontSize: '0.92rem', color: '#4b5563' }}>
          <strong>{vip?.name}</strong> has arrived. Fill out the remaining details to log arrival.
        </p>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: '700', marginBottom: '4px', color: '#374151' }}>
              Plate No. <span style={{ color: '#dc2626' }}>*</span>
            </label>
            <input
              type="text"
              value={form.plate}
              onChange={set('plate')}
              placeholder="Vehicle plate number"
              required
              style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #d1d5db', fontSize: '0.92rem', boxSizing: 'border-box' }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: '700', marginBottom: '4px', color: '#374151' }}>
                Make & Model <span style={{ color: '#dc2626' }}>*</span>
              </label>
              <input
                id="arrival-car-model"
                type="text"
                value={form.carModel}
                onChange={set('carModel')}
                placeholder="e.g. Toyota Vios"
                required
                style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #d1d5db', fontSize: '0.92rem', boxSizing: 'border-box' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: '700', marginBottom: '4px', color: '#374151' }}>
                Color <span style={{ color: '#dc2626' }}>*</span>
              </label>
              <input
                id="arrival-car-color"
                type="text"
                value={form.carColor}
                onChange={set('carColor')}
                placeholder="e.g. Black"
                required
                style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #d1d5db', fontSize: '0.92rem', boxSizing: 'border-box' }}
              />
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: '700', marginBottom: '4px', color: '#374151' }}>
              Contact Number <span style={{ color: '#dc2626' }}>*</span>
            </label>
            <input
              id="arrival-contact"
              type="text"
              value={form.contactPerson}
              onChange={set('contactPerson')}
              placeholder="e.g. 09123456789"
              required
              style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #d1d5db', fontSize: '0.92rem', boxSizing: 'border-box' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: '700', marginBottom: '4px', color: '#374151' }}>
              Person to Visit <span style={{ color: '#dc2626' }}>*</span>
            </label>
            <input
              id="arrival-person"
              type="text"
              value={form.personToVisit}
              onChange={set('personToVisit')}
              placeholder="Whom they are visiting"
              required
              style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #d1d5db', fontSize: '0.92rem', boxSizing: 'border-box' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: '700', marginBottom: '4px', color: '#374151' }}>
              Entry Gate
            </label>
            <select
              value={form.gateIn}
              onChange={set('gateIn')}
              style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #d1d5db', fontSize: '0.92rem', backgroundColor: '#fff', boxSizing: 'border-box' }}
            >
              <option value="">Select gate (Optional)</option>
              {GATE_OPTIONS.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', gap: '10px', marginTop: '8px' }}>
            <button
              type="button"
              onClick={onCancel}
              disabled={saving}
              style={{
                flex: 1,
                padding: '12px',
                borderRadius: '10px',
                border: '1px solid #d1d5db',
                background: '#f9fafb',
                color: '#4b5563',
                fontWeight: '700',
                fontSize: '0.92rem',
                cursor: 'pointer'
              }}
            >
              Cancel
            </button>
            <button
              id="arrival-confirm-btn"
              type="submit"
              disabled={saving}
              style={{
                flex: 1.4,
                padding: '12px',
                borderRadius: '10px',
                border: 'none',
                background: '#1b6348',
                color: '#ffffff',
                fontWeight: '700',
                fontSize: '0.92rem',
                cursor: saving ? 'not-allowed' : 'pointer',
                opacity: saving ? 0.7 : 1
              }}
            >
              {saving ? 'Saving...' : 'Confirm Arrival'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function GuardDashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [activeSection, setActiveSection] = useState(null); // null=menu , 'vip'=VIP form, 'logs'=logs

  // Dark mode state
  const [darkMode, setDarkMode] = useState(() => {
    return localStorage.getItem('theme') === 'dark';
  });

  const todayStr = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

  // Sync theme to document body
  useEffect(() => {
    if (darkMode) {
      document.body.classList.add('dark-mode');
      localStorage.setItem('theme', 'dark');
    } else {
      document.body.classList.remove('dark-mode');
      localStorage.setItem('theme', 'light');
    }
  }, [darkMode]);

  const handleLogout = () => {
    logout();
    navigate('/guard/login');
  };

  const toggleDarkMode = () => {
    setDarkMode(!darkMode);
  };

  if (activeSection === 'vip') return <VipForm onBack={() => setActiveSection(null)} />;
  if (activeSection === 'logs') return <GuardLogs onBack={() => setActiveSection(null)} />;
  if (activeSection === 'qr') return <QrScanner onBack={() => setActiveSection(null)} />;
  if (activeSection === 'vip_queue') return <VipQueueList onBack={() => setActiveSection(null)} />;
  if (activeSection === 'active') return <ActiveVisitorsScreen onBack={() => setActiveSection(null)} />;

  return (
    <div className="gd-page">
      {/* ── Header ── */}
      <header className="gd-header">
        <div className="gd-brand-container">
          <img src="/wuplogo.png" alt="WUP Logo" className="gd-header-logo gd-header-logo--wup" />
          <span className="gd-header-brand">VisiTrack</span>
          <img src="/visitrak-badge.png" alt="VisiTrack Badge" className="gd-header-logo gd-header-logo--badge" />
        </div>

        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            className="gd-header-theme-toggle"
            onClick={toggleDarkMode}
            title={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
            aria-label="Toggle theme"
          >
            {darkMode ? <Sun size={18} /> : <Moon size={18} />}
          </button>

          <button id="guard-logout-btn" className="gd-header-logout" onClick={handleLogout}>
            <PowerIcon />
            <span>Log out</span>
          </button>
        </div>
      </header>

      <div className="gd-body">
        {/* Dashboard title */}
        <h1 className="gd-title">Dashboard</h1>

        {/* Guard profile card */}
        <div className="gd-profile-card">
          <div className="gd-avatar">
            {user?.photo ? (
              <img
                src={user.photo}
                alt={user.name}
                style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }}
              />
            ) : (
              <svg viewBox="0 0 24 24" fill="currentColor" width="44" height="44">
                <path d="M12 12c2.7 0 5-2.3 5-5s-2.3-5-5-5-5 2.3-5 5 2.3 5 5 5zm0 2c-3.3 0-10 1.7-10 5v1h20v-1c0-3.3-6.7-5-10-5z" />
              </svg>
            )}
          </div>
          <div className="gd-profile-info">
            <p className="gd-profile-row"><span className="gd-label">Guard ID:</span> {user?.guardId || '—'}</p>
            <p className="gd-profile-row"><span className="gd-label">Name:</span> {user?.name || 'Guard'}</p>
            <p className="gd-profile-row"><span className="gd-label">Date:</span> {todayStr}</p>
          </div>
        </div>

        {/* Menu buttons */}
        <div className="gd-menu">
          <button className="gd-menu-btn" id="gd-vip-btn" onClick={() => setActiveSection('vip')}>
            <div className="gd-btn-icon-container"><VipIcon /></div>
            <span className="gd-btn-label">VIP / Car</span>
            <div className="gd-btn-arrow"><ArrowRight /></div>
          </button>
          <button className="gd-menu-btn" id="gd-qr-btn" onClick={() => setActiveSection('qr')}>
            <div className="gd-btn-icon-container"><QrIcon /></div>
            <span className="gd-btn-label">Scan QR</span>
            <div className="gd-btn-arrow"><ArrowRight /></div>
          </button>
          <button className="gd-menu-btn" id="gd-logs-btn" onClick={() => setActiveSection('logs')}>
            <div className="gd-btn-icon-container"><LogsIcon /></div>
            <span className="gd-btn-label">View Logs</span>
            <div className="gd-btn-arrow"><ArrowRight /></div>
          </button>
          <button className="gd-menu-btn" id="gd-queue-btn" onClick={() => setActiveSection('vip_queue')}>
            <div className="gd-btn-icon-container"><QueueIcon /></div>
            <span className="gd-btn-label">VIP Queues</span>
            <div className="gd-btn-arrow"><ArrowRight /></div>
          </button>
          <button className="gd-menu-btn" id="gd-active-btn" onClick={() => setActiveSection('active')}>
            <div className="gd-btn-icon-container"><ActiveIcon /></div>
            <span className="gd-btn-label">Active Visitors</span>
            <div className="gd-btn-arrow"><ArrowRight /></div>
          </button>
        </div>

      </div>
    </div>
  );
}

/* ─────────────────────────────────────
   VIP / CAR Entry Form sub-screen
───────────────────────────────────── */
function VipForm({ onBack }) {
  const { user } = useAuth();
  const [form, setForm] = useState({ name: '', plate: '', personToVisit: '', date: '', carModel: '', carColor: '', contactPerson: '' });
  const [submitted, setSubmitted] = useState(false);

  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.plate.trim()) return;

    const { error } = await supabase.from('vip_queue').insert([{
      name: form.name.trim(),
      plate: form.plate.trim(),
      person_to_visit: form.personToVisit.trim(),
      date: form.date || getLocalISO(),
      car_model: form.carModel.trim(),
      car_color: form.carColor.trim(),
      contact_person: form.contactPerson.trim(),
      added_by: user?.name,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })
    }]);

    if (!error) {
      setSubmitted(true);
      setTimeout(() => { setSubmitted(false); setForm({ name: '', plate: '', personToVisit: '', date: '', carModel: '', carColor: '', contactPerson: '' }); }, 2000);
    } else {
      console.error(error);
      alert("Error adding VIP");
    }
  };

  return (
    <div className="vp-page-override">
      <header className="gd-header vip-header-centered">
        <img src="/wuplogo.png" alt="VisiTrack Logo" className="gd-header-logo" />
      </header>
      <div className="vp-wrapper">
        <form className="vp-form-card" onSubmit={handleAdd}>
          <div className="vp-brand">
            <img src="/wuplogo.png" alt="VisiTrack Logo" className="vp-logo" />
            <span className="vp-brand-name">VisiTrack</span>
          </div>
          <p className="vp-tagline">Handle visitors without worries</p>

          <div className="vp-form-heading">
            <h1 className="vp-form-title">VIP Details</h1>
            <p className="vp-form-sub">Only Name &amp; Plate No. are required at first; remaining details must be filled out upon arrival.</p>
          </div>

          {submitted && (
            <div className="vp-success">✓ VIP entry logged successfully!</div>
          )}

          <div className="vp-form">
            <div className="vp-field">
              <label htmlFor="vip-name">Name <span className="req">*</span></label>
              <input id="vip-name" type="text" placeholder="Visitor's full name" value={form.name} onChange={set('name')} required />
            </div>
            <div className="vp-field">
              <label htmlFor="vip-plate">Plate No. <span className="req">*</span></label>
              <input id="vip-plate" type="text" placeholder="Vehicle plate number" value={form.plate} onChange={set('plate')} required />
            </div>
            <div className="vp-field">
              <label htmlFor="vip-car-model">Make & Model</label>
              <input id="vip-car-model" type="text" placeholder="e.g. Toyota Vios (Optional)" value={form.carModel} onChange={set('carModel')} />
            </div>
            <div className="vp-field">
              <label htmlFor="vip-car-color">Color</label>
              <input id="vip-car-color" type="text" placeholder="e.g. Black (Optional)" value={form.carColor} onChange={set('carColor')} />
            </div>
            <div className="vp-field">
              <label htmlFor="vip-contact">Contact Number</label>
              <input id="vip-contact" type="text" placeholder="e.g. 09123456789 (Optional)" value={form.contactPerson} onChange={set('contactPerson')} />
            </div>
            <div className="vp-field">
              <label htmlFor="vip-person">Person to Visit</label>
              <input id="vip-person" type="text" placeholder="Whom they are visiting (Optional)" value={form.personToVisit} onChange={set('personToVisit')} />
            </div>
            <div className="vp-field" style={{ marginBottom: '12px' }}>
              <label htmlFor="vip-date">Date</label>
              <input id="vip-date" type="date" value={form.date} onChange={set('date')} />
            </div>
            <button id="vip-add-btn" type="submit" className="vp-add-btn">Log Info</button>
          </div>
        </form>

        <div className="vp-back-link">
          <button className="vp-back-link-btn" onClick={onBack}>← Back to Dashboard</button>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────
   Guard Logs sub-screen
───────────────────────────────────── */
function GuardLogs({ onBack }) {
  const [showVip, setShowVip] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const today = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  // Helper to convert mockData dates like '10-11-2025' or '10-9-2025' to 'YYYY-MM-DD'
  const normalizeDate = (dateStr) => {
    if (!dateStr) return '';
    if (dateStr.match(/^\d{4}-\d{2}-\d{2}$/)) return dateStr;
    const parsedDate = new Date(dateStr);
    if (!isNaN(parsedDate.getTime())) {
      const m = String(parsedDate.getMonth() + 1).padStart(2, '0');
      const d = String(parsedDate.getDate()).padStart(2, '0');
      const y = parsedDate.getFullYear();
      return `${y}-${m}-${d}`;
    }
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      let [m, d, y] = parts;
      if (m.length === 1) m = '0' + m;
      if (d.length === 1) d = '0' + d;
      if (y.length === 2) y = '20' + y;
      return `${y}-${m}-${d}`;
    }
    return dateStr;
  };

  const getCurrentWeekMondayDate = () => {
    const d = new Date();
    const day = d.getDay(); // 0 is Sunday, 1 is Monday, ..., 6 is Saturday
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(d.setDate(diff));
    const y = monday.getFullYear();
    const m = String(monday.getMonth() + 1).padStart(2, '0');
    const dateVal = String(monday.getDate()).padStart(2, '0');
    return `${y}-${m}-${dateVal}`;
  };

  const [logs, setLogs] = useState([]);
  const [guardMap, setGuardMap] = useState({});
  const [loading, setLoading] = useState(true);

  React.useEffect(() => {
    fetchLogs();
  }, [showVip]);

  const fetchLogs = async () => {
    setLoading(true);
    const [logsRes, guardsRes] = await Promise.all([
      supabase
        .from('visitor_logs')
        .select('*')
        .eq('is_vip', showVip)
        .order('logs_id', { ascending: false }),
      supabase
        .from('guards')
        .select('guard_id, name')
    ]);

    if (!logsRes.error && logsRes.data) {
      setLogs(logsRes.data);
    }
    if (!guardsRes.error && guardsRes.data) {
      const map = {};
      guardsRes.data.forEach((g) => { map[g.guard_id] = g.name; });
      setGuardMap(map);
    }
    setLoading(false);
  };

  const filteredLogs = logs.filter(log => {
    if (!showVip && log.is_active) return false;
    const normDate = normalizeDate(log.date);
    const currentWeekMondayStr = getCurrentWeekMondayDate();
    const isArchived = normDate && normDate < currentWeekMondayStr;
    if (isArchived) return false;

    const term = searchTerm.toLowerCase();
    const searchMatch = !term || (
      log.name?.toLowerCase().includes(term) ||
      log.destination?.toLowerCase().includes(term) ||
      log.purpose?.toLowerCase().includes(term)
    );
    return searchMatch;
  });

  return (
    <div className="gd-page">
      <header className="gd-header vip-header-centered">
        <img src="/wuplogo.png" alt="VisiTrack Logo" className="gd-header-logo" />
      </header>
      <div className="gd-body">
        <div className="vip-back-row vip-back-row--responsive">
          <button className="vp-back-link-btn" onClick={onBack} style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#1a2820', fontWeight: '700', fontSize: '1rem', padding: 0, margin: 0, border: 'none', background: 'none', cursor: 'pointer' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>
            Back
          </button>
          <h2 className="gl-title">View Logs</h2>
          <span className="gl-date">{today}</span>
        </div>

        <div className="gl-toggle-container">
          <button
            className={`gl-toggle-btn ${!showVip ? 'active' : ''}`}
            onClick={() => setShowVip(false)}
          >
            Regular Logs
          </button>
          <button
            className={`gl-toggle-btn ${showVip ? 'active' : ''}`}
            onClick={() => setShowVip(true)}
          >
            VIP Logs
          </button>
        </div>

        <div className="gl-filters">
          <input
            type="text"
            className="gl-search-input"
            placeholder="Search by name, destination..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <div className="gl-list">
          {loading ? (
            <p className="gd-no-active" style={{ textAlign: 'center', marginTop: '2rem' }}>Loading logs...</p>
          ) : filteredLogs.length === 0 ? (
            <p className="gd-no-active" style={{ textAlign: 'center', marginTop: '2rem' }}>No {showVip ? 'VIP' : 'visitor'} logs found</p>
          ) : (
            filteredLogs.map(v => (
              <div key={v.logs_id} className="gl-row" style={showVip ? { borderLeftColor: '#fbc02d' } : {}}>
                <div className="gl-left">
                  <p className="gl-name">{v.name}</p>
                  <p className="gl-sub">
                    <strong>Time in:</strong> {formatTime(v.time_in)}
                    {v.gate_in ? ` (${v.gate_in})` : ''}
                    {guardMap[v.guard_in_id] ? ` • Guard: ${guardMap[v.guard_in_id]}` : ''}
                  </p>
                  <p className="gl-sub" style={{ color: '#555' }}>
                    Time Out: {v.time_out || '—'}
                    {v.time_out && v.gate_out ? ` (${v.gate_out})` : ''}
                    {v.time_out && guardMap[v.guard_out_id] ? ` • Guard: ${guardMap[v.guard_out_id]}` : ''}
                  </p>
                </div>
                <div className="gl-right">
                  <p className="gl-rdate">{formatDateDisplay(v.date)}</p>
                  <p className="gl-rdest">{v.destination} {v.purpose ? `– ${v.purpose}` : ''}</p>
                  {!v.is_vip && v.valid_id && (
                    <p className="gl-rdest" style={{ fontSize: '0.8rem', color: '#888', marginTop: '2px', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '6px' }}>
                      ID: {v.valid_id}
                      {v.id_claimed && (
                        <span style={{ backgroundColor: '#e8f5e9', color: '#2e7d32', padding: '2px 6px', borderRadius: '4px', fontSize: '0.7rem', fontWeight: 'bold' }}>
                          Claimed
                        </span>
                      )}
                    </p>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────
   QR Scanner sub-screen
───────────────────────────────────── */
function QrScanner({ onBack }) {
  const { user } = useAuth();
  const [scanResult, setScanResult] = useState(null);
  const [scanMessage, setScanMessage] = useState('');
  const [pendingScan, setPendingScan] = useState(null);
  const [isSavingGate, setIsSavingGate] = useState(false);

  const playSound = (type) => {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const playTone = (freq, startTime, duration, waveType) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.type = waveType;
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.1, ctx.currentTime + startTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + startTime + duration);
        osc.start(ctx.currentTime + startTime);
        osc.stop(ctx.currentTime + startTime + duration);
      };

      if (type === 'success') {
        playTone(523.25, 0, 0.1, 'sine');
        playTone(659.25, 0.1, 0.2, 'sine');
      } else if (type === 'error') {
        playTone(300, 0, 0.15, 'square');
        playTone(300, 0.25, 0.15, 'square');
      }
    } catch (err) { console.error(err); }
  };

  React.useEffect(() => {
    let timeoutId;
    if (scanMessage && scanResult) {
      const speakAlert = () => {
        if (!('speechSynthesis' in window)) return;
        window.speechSynthesis.cancel();

        let textToSpeak = scanMessage;
        // Strip out timestamps or clean up text for speech
        if (textToSpeak.includes('TIME IN SUCCESSFUL')) textToSpeak = 'Time in successful.';
        if (textToSpeak.includes('TIME OUT SUCCESSFUL')) textToSpeak = 'Time out successful.';
        if (textToSpeak.includes('ALREADY LOGGED TODAY')) textToSpeak = 'Warning. User already logged today. Access denied.';

        const utterance = new SpeechSynthesisUtterance(textToSpeak);
        const voices = window.speechSynthesis.getVoices();
        const femaleVoice = voices.find(v => v.name.toLowerCase().match(/(female|zira|samantha|victoria|luciana|karen)/));
        if (femaleVoice) utterance.voice = femaleVoice;
        utterance.pitch = scanMessage.includes('WARNING') ? 1.3 : 1.0;
        utterance.rate = 0.95;

        // Only loop warnings
        if (scanMessage.includes('WARNING')) {
          utterance.onend = () => {
            timeoutId = setTimeout(speakAlert, 1200);
          };
        }

        window.speechSynthesis.speak(utterance);
      };
      speakAlert();
    }
    return () => {
      clearTimeout(timeoutId);
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    };
  }, [scanMessage, scanResult]);

  const handleScan = async (detectedCodes) => {
    if (scanResult || pendingScan) return;
    if (detectedCodes && detectedCodes.length > 0) {
      const raw = detectedCodes[0].rawValue;
      try {
        const parsed = JSON.parse(raw);

        if (parsed.type !== 'visitor') {
          playSound('error');
          setScanMessage('WARNING: Invalid QR Code. Visitors only.');
          setScanResult({ rawText: raw });
          return;
        }

        const GATE_OPTIONS = ['Main Gate', 'South Gate', 'Elementary Gate', 'Gate 6 Admin'];

        const getLocalISO = () => {
          const d = new Date();
          const y = d.getFullYear();
          const m = String(d.getMonth() + 1).padStart(2, '0');
          const day = String(d.getDate()).padStart(2, '0');
          return `${y}-${m}-${day}`;
        };

        const dateToCheck = parsed.date || getLocalISO();

        // Fetch logs relevant to this user
        const { data: userLogs, error } = await supabase
          .from('visitor_logs')
          .select('*')
          .eq('name', parsed.name);

        if (error) throw error;

        const existingActive = userLogs?.find(v => v.is_active);
        const alreadyLoggedToday = userLogs?.find(v => !v.is_active && v.date === dateToCheck && v.time_in && v.time_out);

        if (alreadyLoggedToday) {
          playSound('error');
          setScanMessage('WARNING: VISITOR ALREADY LOGGED TODAY!');
          setScanResult(parsed);
          return;
        }

        if (!existingActive && parsed.generatedAt) {
          const elapsedMinutes = (Date.now() - parsed.generatedAt) / (1000 * 60);
          if (elapsedMinutes > 10) {
            playSound('error');
            setScanMessage('WARNING: QR Code Expired (exceeded 10 mins).');
            setScanResult(parsed);
            return;
          }
        }

        // Open gate selection pop-out before saving the scan
        setPendingScan({
          mode: existingActive ? 'timeout' : 'timein',
          parsed,
          existingActive: existingActive || null,
          dateToCheck
        });
      } catch (e) {
        playSound('error');
        setScanResult({ rawText: raw });
        setScanMessage(`ERROR: ${e.message || 'Invalid QR Code'}`);
      }
    }
  };

  const handleConfirmGate = async (selectedGate) => {
    if (!pendingScan || isSavingGate) return;
    setIsSavingGate(true);

    const { mode, parsed, existingActive, dateToCheck } = pendingScan;
    const now = new Date();
    const timeString = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });

    try {
      let actionMsg = '';
      if (mode === 'timeout' && existingActive) {
        const { error: updateErr } = await supabase
          .from('visitor_logs')
          .update({
            time_out: timeString,
            is_active: false,
            gate_out: selectedGate,
            id_claimed: true,
            guard_out_id: user?.dbId || null
          })
          .eq('logs_id', existingActive.logs_id);

        if (updateErr) throw updateErr;

        // Delete the image from storage on Time Out
        if (parsed.valid_id_url) {
          try {
            const filename = parsed.valid_id_url.split('/').pop();
            if (filename) {
              await supabase.storage.from('visitor_ids').remove([filename]);
            }
          } catch (err) {
            console.error("Failed to delete ID image:", err);
          }
        }

        playSound('success');
        actionMsg = `TIME OUT SUCCESSFUL at ${timeString} (${selectedGate})`;
      } else {
        const { error: insertErr } = await supabase
          .from('visitor_logs')
          .insert([{
            name: parsed.name,
            destination: parsed.destination || 'Campus',
            purpose: parsed.purpose || 'Visit',
            date: dateToCheck,
            time_in: timeString,
            time_out: null,
            is_active: true,
            address: parsed.address || '',
            is_vip: false,
            gate_in: selectedGate,
            valid_id: parsed.valid_id || '',
            guard_in_id: user?.dbId || null
          }]);

        if (insertErr) throw insertErr;
        playSound('success');
        actionMsg = `TIME IN SUCCESSFUL at ${timeString} (${selectedGate})`;
      }

      setPendingScan(null);
      setScanMessage(actionMsg);
      setScanResult({ ...parsed, scannedGate: selectedGate });
    } catch (e) {
      playSound('error');
      setPendingScan(null);
      setScanResult(parsed);
      setScanMessage(`ERROR: ${e.message || 'Failed to save scan'}`);
    } finally {
      setIsSavingGate(false);
    }
  };

  const inputRef = React.useRef(null);

  React.useEffect(() => {
    if (pendingScan || scanResult) return undefined;
    const lockFocus = () => {
      if (inputRef.current && document.activeElement !== inputRef.current) {
        inputRef.current.focus({ preventScroll: true });
      }
    };
    lockFocus();
    window.addEventListener('click', lockFocus);
    const interval = setInterval(lockFocus, 250);
    return () => {
      clearInterval(interval);
      window.removeEventListener('click', lockFocus);
    };
  }, [pendingScan, scanResult]);

  const handleHardwareScanChange = (e) => {
    let val = e.target.value.trim();
    if (val.includes('{') && val.includes('}')) {
      const jsonStr = val.substring(val.indexOf('{'), val.lastIndexOf('}') + 1);
      try {
        JSON.parse(jsonStr);
        handleScan([{ rawValue: jsonStr }]);
        e.target.value = '';
      } catch (err) { }
    }
  };

  const handleHardwareScanKey = (e) => {
    if (e.key === 'Enter') {
      let val = e.target.value.trim();
      if (val.includes('{')) {
        val = val.substring(val.indexOf('{'));
      }
      if (val.length > 5) handleScan([{ rawValue: val }]);
      e.target.value = '';
    }
  };

  const handleError = (error) => {
    console.error(error);
  };

  return (
    <div className="gd-page vip-page-override">
      <input
        ref={inputRef}
        type="text"
        onChange={handleHardwareScanChange}
        onKeyDown={handleHardwareScanKey}
        style={{ position: 'absolute', top: -9999, left: -9999, opacity: 0 }}
      />
      <header className="gd-header vip-header-centered">
        <img src="/wuplogo.png" alt="VisiTrack Logo" className="gd-header-logo" />
      </header>
      <div className="gd-body vip-body-override">
        <div className="vip-back-row">
          <button className="gd-back-btn-icon" onClick={onBack}>
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#333" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>
          </button>
        </div>
        <div className="vip-form-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div className="vp-brand" style={{ marginBottom: '4px' }}>
            <img src="/wuplogo.png" alt="VisiTrack Logo" className="vp-logo" />
            <span className="vp-brand-name">VisiTrack</span>
          </div>
          <p className="vp-tagline" style={{ marginBottom: '24px' }}>Handle visitors without worries</p>

          <h2 className="vip-form-title">Scan QR</h2>

          {!scanResult ? (
            <div style={{ width: '100%', maxWidth: '350px', margin: '0 auto', overflow: 'hidden', borderRadius: '12px', border: '2px solid #eaeaea' }}>
              <Scanner
                onScan={handleScan}
                onError={handleError}
                components={{
                  audio: true,
                  onOff: true,
                  torch: true,
                  zoom: true,
                  finder: true,
                }}
              />
              <p style={{ textAlign: 'center', marginTop: '1rem', color: '#666', fontSize: '14px' }}>
                Point camera at visitor's QR code
              </p>
            </div>
          ) : (
            <div style={{ textAlign: 'center', width: '100%', padding: '1rem' }}>
              <div className="vip-success" style={{ marginBottom: '1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', backgroundColor: scanMessage.includes('WARNING') ? 'rgba(244, 67, 54, 0.15)' : (scanMessage.includes('OUT') ? 'rgba(33, 150, 243, 0.15)' : 'rgba(76,175,80,0.25)'), color: scanMessage.includes('WARNING') ? '#d32f2f' : (scanMessage.includes('OUT') ? '#0d47a1' : '#c8f5ca') }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
                {scanMessage || 'Scan Successful!'}
              </div>

              <div style={{
                padding: '1.5rem',
                background: '#f8f9fa',
                borderRadius: '12px',
                border: '1px solid #e9ecef',
                overflowWrap: 'break-word',
                marginBottom: '2rem',
                fontSize: '16px',
                color: '#333'
              }}>
                <strong style={{ display: 'block', marginBottom: '8px', color: '#6c757d', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '1px' }}>Scanned Data</strong>
                {scanResult.name ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #eee', paddingBottom: '8px' }}>
                      <span style={{ fontWeight: '600', color: '#555', paddingRight: '1rem', flexShrink: 0 }}>Name:</span>
                      <span style={{ textAlign: 'right', wordBreak: 'break-word' }}>{scanResult.name}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #eee', paddingBottom: '8px' }}>
                      <span style={{ fontWeight: '600', color: '#555', paddingRight: '1rem', flexShrink: 0 }}>Address:</span>
                      <span style={{ textAlign: 'right', wordBreak: 'break-word' }}>{scanResult.address}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #eee', paddingBottom: '8px' }}>
                      <span style={{ fontWeight: '600', color: '#555', paddingRight: '1rem', flexShrink: 0 }}>Destination:</span>
                      <span style={{ textAlign: 'right', wordBreak: 'break-word' }}>{scanResult.destination}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #eee', paddingBottom: '8px' }}>
                      <span style={{ fontWeight: '600', color: '#555', paddingRight: '1rem', flexShrink: 0 }}>Purpose:</span>
                      <span style={{ textAlign: 'right', wordBreak: 'break-word' }}>{scanResult.purpose}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #eee', paddingBottom: '8px' }}>
                      <span style={{ fontWeight: '600', color: '#555', paddingRight: '1rem', flexShrink: 0 }}>Valid ID:</span>
                      <span style={{ textAlign: 'right', wordBreak: 'break-word' }}>{scanResult.valid_id || '—'}</span>
                    </div>
                    {scanResult.valid_id_url && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', borderBottom: '1px solid #eee', paddingBottom: '8px' }}>
                        <span style={{ fontWeight: '600', color: '#555' }}>ID Picture (Verify & Keep at Gate):</span>
                        <div style={{ textAlign: 'center', backgroundColor: '#fff', padding: '8px', borderRadius: '8px', border: '1px solid #ddd' }}>
                          <img src={scanResult.valid_id_url} alt="Valid ID" style={{ maxWidth: '100%', maxHeight: '300px', objectFit: 'contain', borderRadius: '4px' }} />
                        </div>
                      </div>
                    )}
                    {scanResult.scannedGate && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #eee', paddingBottom: '8px' }}>
                        <span style={{ fontWeight: '600', color: '#555', paddingRight: '1rem', flexShrink: 0 }}>Scanned Gate:</span>
                        <span style={{ textAlign: 'right', wordBreak: 'break-word', fontWeight: '600', color: '#1b6348' }}>{scanResult.scannedGate}</span>
                      </div>
                    )}
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ fontWeight: '600', color: '#555', paddingRight: '1rem', flexShrink: 0 }}>Date:</span>
                      <span style={{ textAlign: 'right', wordBreak: 'break-word' }}>{scanResult.date}</span>
                    </div>
                  </div>
                ) : (
                  <div style={{ wordBreak: 'break-all', textAlign: 'center' }}>
                    {scanResult.rawText}
                  </div>
                )}
              </div>

              <button
                className="vip-add-btn"
                onClick={() => setScanResult(null)}
                style={{ width: '100%', maxWidth: '250px' }}
              >
                Scan Another
              </button>
            </div>
          )}
        </div>
      </div>

      {pendingScan && (
        <div
          id="qr-gate-modal"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            backdropFilter: 'blur(6px)',
            WebkitBackdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
            zIndex: 9999
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '400px',
              background: '#ffffff',
              borderRadius: '22px',
              padding: '28px 24px',
              boxShadow: '0 24px 60px rgba(0, 0, 0, 0.25)',
              textAlign: 'center',
              color: '#1a2820'
            }}
          >
            <span
              style={{
                display: 'inline-block',
                padding: '4px 12px',
                borderRadius: '999px',
                fontSize: '0.75rem',
                fontWeight: '700',
                marginBottom: '10px',
                background: pendingScan.mode === 'timeout' ? '#fef3c7' : '#dcfce7',
                color: pendingScan.mode === 'timeout' ? '#b45309' : '#15803d'
              }}
            >
              {pendingScan.mode === 'timeout' ? 'Time-Out Scan' : 'Time-In Scan'}
            </span>
            <h3 style={{ margin: '0 0 6px', fontSize: '1.35rem', fontWeight: '800' }}>
              Select Gate
            </h3>
            <p style={{ margin: '0 0 18px', fontSize: '0.92rem', color: '#556358' }}>
              Which gate was <strong>{pendingScan.parsed.name}</strong> scanned at?
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '10px', marginBottom: '14px' }}>
              {GATE_OPTIONS.map((gateName) => (
                <button
                  key={gateName}
                  type="button"
                  disabled={isSavingGate}
                  onClick={() => handleConfirmGate(gateName)}
                  style={{
                    padding: '13px 16px',
                    borderRadius: '12px',
                    border: '1.5px solid #d4cfc3',
                    background: '#faf8f4',
                    color: '#1a2820',
                    fontSize: '0.98rem',
                    fontWeight: '700',
                    cursor: isSavingGate ? 'not-allowed' : 'pointer',
                    opacity: isSavingGate ? 0.6 : 1,
                    transition: 'all 0.2s ease'
                  }}
                >
                  {gateName}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={isSavingGate}
              onClick={() => setPendingScan(null)}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#6b7280',
                fontSize: '0.9rem',
                fontWeight: '600',
                cursor: 'pointer',
                padding: '6px 12px'
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────────────────
   VIP Queue List sub-screen
───────────────────────────────────── */
function VipQueueList({ onBack }) {
  const { user } = useAuth();
  const [queue, setQueue] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [arrivingVip, setArrivingVip] = React.useState(null);
  const today = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  React.useEffect(() => {
    fetchQueue();

    const channel = supabase
      .channel('vip-queue-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'vip_queue' },
        () => { fetchQueue(); }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, []);

  const fetchQueue = async () => {
    setLoading(true);
    const { data } = await supabase.from('vip_queue').select('*').order('vip_id', { ascending: false });
    if (data) setQueue(data);
    setLoading(false);
  };

  const hasQueueMissingDetails = (vip) => {
    return (
      !vip?.car_model?.trim() ||
      !vip?.car_color?.trim() ||
      !vip?.contact_person?.trim() ||
      !vip?.person_to_visit?.trim()
    );
  };

  const completeVipArrival = async (vip, details) => {
    const purposeStr = buildVipPurpose({
      passengers: vip.passengers_count || 1,
      carModel: details.carModel,
      carColor: details.carColor,
      plate: details.plate,
      contact: details.contactPerson
    });

    await supabase.from('vip_queue').delete().eq('vip_id', vip.vip_id);

    const { error: insertError } = await supabase
      .from('visitor_logs')
      .insert([{
        name: vip.name,
        destination: details.personToVisit || '—',
        purpose: purposeStr,
        date: getLocalISO(),
        time_in: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }),
        time_out: null,
        is_active: true,
        is_vip: true,
        gate_in: details.gateIn || user?.gate || null,
        guard_in_id: user?.dbId || null
      }]);

    if (insertError) {
      console.error(insertError);
      alert('Failed to mark VIP as arrived.');
    } else {
      setArrivingVip(null);
    }

    fetchQueue();
  };

  const handleArrived = async (vip) => {
    if (hasQueueMissingDetails(vip)) {
      setArrivingVip(vip);
      return;
    }

    await completeVipArrival(vip, {
      plate: vip.plate || '',
      carModel: vip.car_model || '',
      carColor: vip.car_color || '',
      contactPerson: vip.contact_person || '',
      personToVisit: vip.person_to_visit || vip.destination || '',
      gateIn: user?.gate || null
    });
  };

  const handleCancel = async (id) => {
    if (!window.confirm("Are you sure you want to remove this VIP from the queue?")) return;
    await supabase.from('vip_queue').delete().eq('vip_id', id);
    fetchQueue();
  };

  return (
    <div className="vp-page-override">
      <header className="gd-header vip-header-centered">
        <img src="/wuplogo.png" alt="VisiTrack Logo" className="gd-header-logo" />
      </header>

      <div className="vp-wrapper vip-queue-wrapper" style={{ maxWidth: '1400px', width: '95%', height: '90vh' }}>
        <div className="vp-form-card" style={{ padding: '40px', height: '100%', maxHeight: 'none', display: 'flex', flexDirection: 'column' }}>

          <div className="vip-back-row vip-back-row--responsive vip-queue-header">
            <button className="vp-back-link-btn vip-queue-back-btn" onClick={onBack}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>
              Back
            </button>
            <h2 className="vp-form-title vip-queue-title">VIP Queues</h2>
            <span className="vip-queue-date">{today}</span>
          </div>

          <div style={{ overflowY: 'auto', flex: 1, paddingRight: '16px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {loading ? (
              <p className="vp-form-sub" style={{ textAlign: 'center', margin: '40px 0' }}>Loading VIP queue...</p>
            ) : queue.length === 0 ? (
              <p className="vp-form-sub" style={{ textAlign: 'center', margin: '40px 0' }}>No VIPs queued currently</p>
            ) : (
              queue.map(v => {
                const vehicleLabel = v.car_model
                  ? `${v.car_model}${v.car_color ? ` (${v.car_color})` : ''}`
                  : (v.car_color ? `Color: ${v.car_color}` : '—');
                return (
                  <div key={v.vip_id} style={{ background: 'rgba(255, 255, 255, 0.45)', backdropFilter: 'blur(24px) saturate(1.6)', WebkitBackdropFilter: 'blur(24px) saturate(1.6)', border: '1px solid rgba(255, 255, 255, 0.65)', borderTop: '1px solid rgba(255, 255, 255, 0.85)', borderRadius: '16px', padding: '24px', borderLeft: '6px solid #dcb353', boxShadow: '0 2px 4px rgba(0,0,0,0.02), 0 4px 12px rgba(0,0,0,0.05), inset 0 1px 0 rgba(255, 255, 255, 0.7)', display: 'flex', flexDirection: 'column', width: '100%', boxSizing: 'border-box' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', flex: 1 }}>
                      <div>
                        <p style={{ fontSize: '1.4rem', fontWeight: '900', color: '#1a2820', margin: '0 0 8px' }}>{v.name}</p>
                        <p style={{ margin: '0 0 6px', fontSize: '1rem', color: '#444' }}><strong>Plate No:</strong> {v.plate}</p>
                        <p style={{ margin: '0 0 6px', fontSize: '1rem', color: '#444' }}><strong>Vehicle:</strong> {vehicleLabel}</p>
                        <p style={{ margin: '0 0 6px', fontSize: '1rem', color: '#444' }}><strong>Contact No:</strong> {v.contact_person || '—'}</p>
                        <p style={{ margin: 0, fontSize: '1rem', color: '#444' }}><strong>Logged By:</strong> {v.added_by} {v.timestamp ? `at ${v.timestamp}` : ''}</p>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <p style={{ margin: '0 0 8px', color: '#c62828', fontWeight: '800', fontSize: '1rem' }}>Expected: {formatDateDisplay(v.date) || '—'}</p>
                        <p style={{ margin: '0 0 10px', fontSize: '1rem', color: '#444' }}>
                          {v.person_to_visit ? `Visiting: ${v.person_to_visit}` : (v.destination || 'Visiting: —')}
                        </p>
                        <span style={{ backgroundColor: '#fff8e1', color: '#f57f17', border: '1px solid #ffe082', borderRadius: '20px', padding: '4px 12px', fontSize: '0.8rem', fontWeight: '800', display: 'inline-block' }}>VIP STATUS</span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '16px', marginTop: '24px', borderTop: '1px solid rgba(0,0,0,0.06)', paddingTop: '20px' }}>
                      <button
                        onClick={() => handleArrived(v)}
                        style={{ flex: 1, padding: '14px', backgroundColor: '#e8f5e9', color: '#2e7d32', border: '1px solid #c8e6c9', borderRadius: '10px', fontWeight: '800', cursor: 'pointer', transition: 'all 0.2s', fontSize: '1.05rem' }}>
                        ✓ Mark Arrived
                      </button>
                      <button
                        onClick={() => handleCancel(v.vip_id)}
                        style={{ flex: 1, padding: '14px', backgroundColor: '#ffebee', color: '#c62828', border: '1px solid #ffcdd2', borderRadius: '10px', fontWeight: '800', cursor: 'pointer', transition: 'all 0.2s', fontSize: '1.05rem' }}>
                        ✕ Cancel
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {arrivingVip && (
        <VipArrivalDetailsModal
          vip={arrivingVip}
          onCancel={() => setArrivingVip(null)}
          onConfirm={(details) => completeVipArrival(arrivingVip, details)}
        />
      )}
    </div>
  );
}

/* ─────────────────────────────────────
   Active Visitors sub-screen
───────────────────────────────────── */
function ActiveVisitorsScreen({ onBack }) {
  const { user } = useAuth();
  const [showVip, setShowVip] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDate, setSelectedDate] = useState('');
  const [activeLogs, setActiveLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const today = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  React.useEffect(() => {
    fetchActiveLogs();

    const channel = supabase
      .channel('active-visitors-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'visitor_logs' },
        () => { fetchActiveLogs(); }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [showVip]);

  const fetchActiveLogs = async () => {
    setLoading(true);
    const { data } = await supabase
      .from('visitor_logs')
      .select('*')
      .eq('is_active', true)
      .eq('is_vip', showVip)
      .order('logs_id', { ascending: false });

    if (data) setActiveLogs(data);
    setLoading(false);
  };

  const handleManualTimeOut = async (log) => {
    if (!window.confirm(`Are you sure you want to manually time out ${log.name}?`)) return;

    const timeString = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });

    const { error } = await supabase
      .from('visitor_logs')
      .update({ time_out: timeString, is_active: false, gate_out: user?.gate || null, guard_out_id: user?.dbId || null })
      .eq('logs_id', log.logs_id);

    if (!error) {
      fetchActiveLogs();
    } else {
      alert("Error timing out visitor");
    }
  };

  const handleToggleClaimId = async (log) => {
    const nextStatus = !log.id_claimed;
    const { error } = await supabase
      .from('visitor_logs')
      .update({ id_claimed: nextStatus })
      .eq('logs_id', log.logs_id);

    if (!error) {
      fetchActiveLogs();
    } else {
      alert("Error updating ID claim status");
    }
  };

  const normalizeDate = (dateStr) => {
    if (!dateStr) return '';
    if (dateStr.match(/^\d{4}-\d{2}-\d{2}$/)) return dateStr;
    const parsedDate = new Date(dateStr);
    if (!isNaN(parsedDate.getTime())) {
      const m = String(parsedDate.getMonth() + 1).padStart(2, '0');
      const d = String(parsedDate.getDate()).padStart(2, '0');
      const y = parsedDate.getFullYear();
      return `${y}-${m}-${d}`;
    }
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      let [m, d, y] = parts;
      if (m.length === 1) m = '0' + m;
      if (d.length === 1) d = '0' + d;
      if (y.length === 2) y = '20' + y;
      return `${y}-${m}-${d}`;
    }
    return dateStr;
  };

  const filteredLogs = activeLogs.filter(log => {
    const term = searchTerm.toLowerCase();
    const searchMatch = !term || (
      log.name?.toLowerCase().includes(term) ||
      log.destination?.toLowerCase().includes(term) ||
      log.purpose?.toLowerCase().includes(term)
    );
    const dateMatch = !selectedDate || normalizeDate(log.date) === selectedDate;
    return searchMatch && dateMatch;
  });

  return (
    <div className="gd-page">
      <header className="gd-header vip-header-centered">
        <img src="/wuplogo.png" alt="VisiTrack Logo" className="gd-header-logo" />
      </header>
      <div className="gd-body">
        <div className="vip-back-row" style={{ alignItems: 'center' }}>
          <button className="vp-back-link-btn" onClick={onBack} style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#1a2820', fontWeight: '700', fontSize: '1rem', padding: 0, margin: 0, border: 'none', background: 'none', cursor: 'pointer' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>
            Back
          </button>
          <h2 className="gl-title">Active Visitors</h2>
          <span className="gl-date">{today}</span>
        </div>

        <div className="gl-toggle-container">
          <button
            className={`gl-toggle-btn ${!showVip ? 'active' : ''}`}
            onClick={() => setShowVip(false)}
          >
            Regular
          </button>
          <button
            className={`gl-toggle-btn ${showVip ? 'active' : ''}`}
            onClick={() => setShowVip(true)}
          >
            VIP
          </button>
        </div>

        <div className="gl-filters">
          <input
            type="text"
            className="gl-search-input"
            placeholder="Search by name, destination..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          <input
            type="date"
            className="gl-date-input"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
          />
        </div>

        <div className="gl-list">
          {loading ? (
            <p className="gd-no-active" style={{ textAlign: 'center', marginTop: '2rem' }}>Loading active visitors...</p>
          ) : filteredLogs.length === 0 ? (
            <p className="gd-no-active" style={{ textAlign: 'center', marginTop: '2rem' }}>No active {showVip ? 'VIPs' : 'visitors'} found</p>
          ) : (
            filteredLogs.map(v => (
              <div key={v.logs_id} className="gl-row gl-row--active" style={showVip ? { borderLeftColor: '#fbc02d' } : {}}>
                <div className="gl-left">
                  <p className="gl-name">{v.name}</p>
                  <p className="gl-sub"><strong>Time in:</strong> {formatTime(v.time_in)}{v.gate_in ? ` (${v.gate_in})` : ''}</p>
                  <p className="gl-sub gl-timeout">Time Out: —</p>
                  {!v.is_vip && v.valid_id && (
                    <p className="gl-sub" style={{ marginTop: '4px' }}>
                      <strong>ID:</strong> {v.valid_id}
                    </p>
                  )}
                </div>
                <div className="gl-right" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', justifyContent: 'space-between' }}>
                  <div style={{ textAlign: 'right' }}>
                    <p className="gl-rdate">{formatDateDisplay(v.date)}</p>
                    <p className="gl-rdest">{v.destination} {v.purpose ? `– ${v.purpose}` : ''}</p>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: 'auto' }}>
                    <span className="gl-badge" style={showVip ? { backgroundColor: '#fff8e1', color: '#f57f17', border: '1px solid #ffe082' } : {}}>Active</span>
                    {!showVip && v.valid_id && (
                      <button
                        onClick={() => handleToggleClaimId(v)}
                        style={{
                          padding: '6px 14px',
                          fontSize: '0.8rem',
                          fontWeight: '800',
                          border: '1px solid',
                          borderRadius: '8px',
                          cursor: 'pointer',
                          transition: 'all 0.2s',
                          backgroundColor: v.id_claimed ? '#e8f5e9' : '#fff',
                          borderColor: v.id_claimed ? '#c8e6c9' : '#ddd',
                          color: v.id_claimed ? '#2e7d32' : '#555'
                        }}
                        onMouseEnter={(e) => {
                          if (!v.id_claimed) {
                            e.target.style.backgroundColor = '#f1f3f5';
                            e.target.style.borderColor = '#ccc';
                          }
                        }}
                        onMouseLeave={(e) => {
                          if (!v.id_claimed) {
                            e.target.style.backgroundColor = '#fff';
                            e.target.style.borderColor = '#ddd';
                          }
                        }}
                      >
                        {v.id_claimed ? '✓ ID Claimed' : 'Claim ID'}
                      </button>
                    )}
                    <button
                      onClick={() => handleManualTimeOut(v)}
                      style={{ padding: '6px 14px', fontSize: '0.8rem', fontWeight: '800', border: '1px solid #ddd', backgroundColor: '#fff', borderRadius: '8px', cursor: 'pointer', color: '#555', transition: 'all 0.2s' }}
                      onMouseEnter={(e) => { e.target.style.backgroundColor = '#f1f3f5'; e.target.style.borderColor = '#ccc'; }}
                      onMouseLeave={(e) => { e.target.style.backgroundColor = '#fff'; e.target.style.borderColor = '#ddd'; }}
                    >
                      Time Out
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
