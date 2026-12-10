import React, { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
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
import { UsersPage } from './pages/Users';

function App() {
  const initTheme = useThemeStore((state) => state.initTheme);
  const { isAuthenticated, isCheckingAuth, user, initAuth } = useAuthStore();

  useEffect(() => {
    initTheme();
    initAuth();
  }, [initTheme, initAuth]);

  if (isCheckingAuth) {
    return (
      <div className="h-[100dvh] bg-background flex items-center justify-center text-sm font-bold text-foreground/60">
        Oturum doğrulanıyor...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Login />;
  }

  const isAdmin = user?.role === 'admin';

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
          <Route path="/users" element={isAdmin ? <UsersPage /> : <Navigate to="/" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </Router>
  );
}

export default App;
