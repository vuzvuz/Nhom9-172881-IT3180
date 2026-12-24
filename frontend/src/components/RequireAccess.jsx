import { Navigate, useLocation } from 'react-router-dom';
import { routeAccess } from '../services/permissions.js';
import Forbidden from '../pages/Forbidden.jsx';

export default function RequireAccess({ user, children }) {
  const { pathname, search } = useLocation();
  const access = routeAccess(user, pathname.replace(/\/$/, '') || '/');
  if (access === 'login') return <Navigate to="/dang-nhap" state={{ from: pathname + search }} replace />;
  if (access === 'forbidden') return <Forbidden user={user} />;
  return children;
}
