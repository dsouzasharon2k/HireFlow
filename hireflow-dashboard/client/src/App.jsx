/**
 * App.jsx
 * Root layout: sidebar nav + React Router outlet.
 * Routes: Dashboard, Jobs, Tracker (Applications), Profile, Settings.
 */

import React from 'react';
import { BrowserRouter, Routes, Route, NavLink, Outlet } from 'react-router-dom';
import Dashboard from './pages/Dashboard';
import Jobs from './pages/Jobs';
import Applications from './pages/Applications';
import Profile from './pages/Profile';
import Settings from './pages/Settings';

function Layout() {
  const nav = [
    { to: '/', label: 'Dashboard', end: true },
    { to: '/jobs', label: 'Jobs', end: false },
    { to: '/applications', label: 'Tracker', end: false },
    { to: '/profile', label: 'Profile', end: false },
    { to: '/settings', label: 'Settings', end: false },
  ];

  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <aside
        style={{
          width: 200,
          minWidth: 200,
          background: 'var(--card-bg)',
          borderRight: '1px solid var(--border)',
          padding: '20px 12px',
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
        }}
      >
        <div style={{ fontWeight: 700, fontSize: 18, marginBottom: 16, paddingLeft: 8 }}>
          HireFlow
        </div>
        {nav.map(({ to, label, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              isActive ? 'nav-link active' : 'nav-link'
            }
            style={({ isActive }) => ({
              display: 'block',
              padding: '10px 12px',
              borderRadius: 8,
              textDecoration: 'none',
              color: isActive ? 'var(--accent)' : 'var(--muted)',
              fontWeight: isActive ? 600 : 400,
              background: isActive ? 'var(--accent-10)' : 'transparent',
            })}
          >
            {label}
          </NavLink>
        ))}
        <div
          style={{
            marginTop: 'auto',
            paddingTop: 20,
            fontSize: 11,
            color: 'var(--muted)',
          }}
        >
          MIT Open Source | 100% Local
        </div>
      </aside>
      <main style={{ flex: 1, padding: 24, overflow: 'auto' }}>
        <Outlet />
      </main>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="jobs" element={<Jobs />} />
          <Route path="applications" element={<Applications />} />
          <Route path="profile" element={<Profile />} />
          <Route path="settings" element={<Settings />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
