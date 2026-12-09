import React, { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { Layout } from './components/Layout';
import { useThemeStore } from './store/themeStore';
import { useAuthStore } from './store/authStore';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { Vehicles } from './pages/Vehicles';
import { Expenses } from './pages/Expenses';

import { Fuel } from './pages/Fuel';
import { Documents } from './pages/Documents';
import { Accidents } from './pages/Accidents';
import { Equipment } from './pages/Equipment';
import { Tracking } from './pages/Tracking';

function App() {
  const initTheme = useThemeStore((state) => state.initTheme);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  useEffect(() => {
    initTheme();
  }, [initTheme]);

  if (!isAuthenticated) {
    return <Login />;
  }

  return (
    <Router>
      <Layout>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/vehicles" element={<Vehicles />} />
          <Route path="/expenses" element={<Expenses />} />
          <Route path="/fuel" element={<Fuel />} />
          <Route path="/documents" element={<Documents />} />
          <Route path="/accidents" element={<Accidents />} />
          <Route path="/equipment" element={<Equipment />} />
          <Route path="/tracking" element={<Tracking />} />
        </Routes>
      </Layout>
    </Router>
  );
}

export default App;
