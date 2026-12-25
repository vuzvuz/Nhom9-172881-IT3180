import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import AppLayout from './components/AppLayout.jsx';
import RequireAccess from './components/RequireAccess.jsx';
import Account from './pages/Account.jsx';
import Accounts from './pages/Accounts.jsx';
import Forbidden from './pages/Forbidden.jsx';
import { useAuth } from './hooks/useAuth.js';
import { useEffect, useState } from 'react';
import { UNAUTHORIZED_EVENT } from './services/http.js';
import { homeFor, loginDestination } from './services/permissions.js';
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

export default function App() {
  const user = useAuth();
  const [restoring, setRestoring] = useState(true);
  useEffect(() => {
    let active = true;
    authApi.restore().finally(() => { if (active) setRestoring(false); });
    const expired = () => authApi.invalidate?.();
    window.addEventListener(UNAUTHORIZED_EVENT, expired);
    return () => { active = false; window.removeEventListener(UNAUTHORIZED_EVENT, expired); };
  }, []);
  const { pathname, search, state } = useLocation();

  function logout() {
    authApi.logout();
  }

  if (restoring) return <main className="login" aria-busy="true" />;
  return (
    <Routes>
      <Route path="/dang-nhap" element={user ? <Navigate to={loginDestination(user, state?.from)} replace /> : <Login />} />
      <Route
        element={user ? <AppLayout key={user.sessionId} user={user} onLogout={logout} /> : <Navigate to="/dang-nhap" state={{ from: pathname + search }} replace />}
      >
        <Route index element={<RequireAccess user={user}><Dashboard user={user} /></RequireAccess>} />
        {[
          ['/ho-gia-dinh', <Households />], ['/nhan-khau', <Residents />],
          ['/tam-tru-tam-vang', <Residency />], ['/bao-cao', <Reports />],
          ['/khoan-thu', <FeeCatalog />], ['/bang-phi', <MonthlyFees />],
          ['/thu-phi', <Collections user={user} />], ['/tai-khoan', <Account user={user} />],
          ['/quan-ly-tai-khoan', <Accounts user={user} />],
          ['/doi-mat-khau', <ChangePassword />],
        ].map(([path, page]) => <Route key={path} path={path} element={<RequireAccess user={user}>{page}</RequireAccess>} />)}
        <Route path="/403" element={<Forbidden user={user} />} />
        <Route path="*" element={<Navigate to={homeFor(user)} replace />} />
      </Route>
    </Routes>
  );
}
