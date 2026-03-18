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
    <div className="app-layout">
      <aside className="sidebar">
        <div className="sidebar-logo">
          <div className="logo-icon" aria-hidden="true">⬡</div>
          <div className="logo-text">HireFlow</div>
        </div>

        <nav className="sidebar-nav" aria-label="Primary">
          {nav.map(({ to, label, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
            >
              <span className="nav-icon" aria-hidden="true">
                {label === 'Dashboard'
                  ? '⌂'
                  : label === 'Jobs'
                  ? '▦'
                  : label === 'Tracker'
                  ? '✓'
                  : label === 'Profile'
                  ? '👤'
                  : '⚙'}
              </span>
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div style={{ fontSize: 11, color: 'var(--muted)' }}>MIT Open Source</div>
          <div style={{ fontSize: 11, color: 'var(--muted)' }}>100% Local</div>
        </div>
      </aside>

      <main className="main-content">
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
