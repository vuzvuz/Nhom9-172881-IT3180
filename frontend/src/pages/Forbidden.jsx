import { ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { can, homeFor } from '../services/permissions.js';

export default function Forbidden({ user }) {
  return <section className="panel list-state access-denied" role="alert">
    <span className="empty-icon"><ShieldAlert size={26} /></span>
    <h1>403 · Không có quyền truy cập</h1>
    <p>Tài khoản của bạn không được sử dụng chức năng này.</p>
    {can(user, 'dashboard') && <Link className="button button--primary" to={homeFor(user)}>Về trang của tôi</Link>}
  </section>;
}
