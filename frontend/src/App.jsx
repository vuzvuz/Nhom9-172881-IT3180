import { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import AppLayout from './components/AppLayout.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Households from './pages/Households.jsx';
import Residents from './pages/Residents.jsx';
import Login from './pages/Login.jsx';
import ChangePassword from './pages/ChangePassword.jsx';
import FeeCatalog from './pages/FeeCatalog.jsx';
import MonthlyFees from './pages/MonthlyFees.jsx';
import Collections from './pages/Collections.jsx';
import Residency from './pages/Residency.jsx';
import Reports from './pages/Reports.jsx';
import './styles/fees.css';
import './styles/sprint3.css';
import { authApi } from './services/index.js';
import { UNAUTHORIZED_EVENT } from './services/http.js';

export default function App() {
  // undefined = đang kiểm tra phiên đăng nhập với backend; null = chưa đăng nhập.
  const [user, setUser] = useState(undefined);
  const { pathname, state } = useLocation();

  useEffect(() => {
    let active = true;
    authApi.restore().then((current) => { if (active) setUser(current); });
    const expired = () => setUser(null);
    window.addEventListener(UNAUTHORIZED_EVENT, expired);
    return () => { active = false; window.removeEventListener(UNAUTHORIZED_EVENT, expired); };
  }, []);

  function logout() {
    authApi.logout();
    setUser(null);
  }

  if (user === undefined) return <main className="login" aria-busy="true" />;

  return (
    <Routes>
      <Route path="/dang-nhap" element={user ? <Navigate to={state?.from || '/'} replace /> : <Login onLogin={setUser} />} />
      <Route
        element={user ? <AppLayout user={user} onLogout={logout} /> : <Navigate to="/dang-nhap" state={{ from: pathname }} replace />}
      >
        <Route index element={<Dashboard />} />
        <Route path="/ho-gia-dinh" element={<Households />} />
        <Route path="/nhan-khau" element={<Residents />} />
        <Route path="/tam-tru-tam-vang" element={<Residency />} />
        <Route path="/bao-cao" element={<Reports />} />
        <Route path="/khoan-thu" element={<FeeCatalog />} />
        <Route path="/bang-phi" element={<MonthlyFees />} />
        <Route path="/thu-phi" element={<Collections user={user} />} />
        <Route path="/doi-mat-khau" element={<ChangePassword />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
