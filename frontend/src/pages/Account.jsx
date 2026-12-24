import { Link } from 'react-router-dom';
import { PageHeading } from '../components/Management.jsx';
import { roleLabels } from '../services/permissions.js';

export default function Account({ user }) {
  return <div className="page">
    <PageHeading title="Thông tin tài khoản" description="Thông tin tài khoản đang đăng nhập vào BlueMoon." />
    <section className="panel password-panel">
      <div className="modal-form">
        <dl className="fee-detail">
          <div><dt>Họ và tên</dt><dd>{user.name}</dd></div>
          <div><dt>Tài khoản</dt><dd>{user.username}</dd></div>
          <div><dt>Vai trò</dt><dd>{roleLabels[user.role] || 'Chưa xác định'}</dd></div>
        </dl>
        <Link className="button button--secondary" to="/doi-mat-khau">Đổi mật khẩu</Link>
      </div>
    </section>
  </div>;
}
