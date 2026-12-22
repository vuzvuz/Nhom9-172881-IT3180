import { Info } from 'lucide-react';
import Brand from '../components/Brand.jsx';
import { Feedback } from '../components/Feedback.jsx';
import { InputField, PasswordField } from '../components/Fields.jsx';
import Skyline from '../components/Skyline.jsx';
import { useForm } from '../hooks/useForm.js';
import { authApi, useMock } from '../services/index.js';
import { demoAccounts, demoAuthEnabled } from '../services/authApi.js';
const showDemo = useMock && demoAuthEnabled;
import { roleLabels } from '../services/permissions.js';
import { validateLogin } from '../services/validation.js';

const initialValues = { username: '', password: '' };

export default function Login() {
  const form = useForm(initialValues, validateLogin, authApi.login, () => {});

  return (
    <main className="login">
      <section className="login-brand-panel">
        <Brand />
        <div className="login-intro">
          <h2>Cổng quản trị<br />chung cư BlueMoon</h2>
          <p>Quản lý dân cư và thu phí theo vai trò được cấp cho từng tài khoản.</p>
        </div>
        <Skyline />
      </section>
      <section className="login-main">
        <div className="login-form-wrap">
          <div className="mobile-brand"><Brand /></div>
          <h1>Đăng nhập</h1>
          <p className="page-description">Đăng nhập bằng tài khoản được cấp để truy cập hệ thống.</p>
          {useMock && !demoAuthEnabled && <Feedback>Xác thực demo đang tắt. Dịch vụ xác thực chưa được tích hợp cho bản production.</Feedback>}
          <form className="login-form" onSubmit={form.submit} noValidate>
            <Feedback>{form.error}</Feedback>
            <InputField label="Tên đăng nhập" placeholder="Nhập tên đăng nhập" autoComplete="username" required {...form.field('username')} />
            <PasswordField label="Mật khẩu" placeholder="Nhập mật khẩu" autoComplete="current-password" required {...form.field('password')} />
            <button className="button button--primary" disabled={form.busy || useMock && !demoAuthEnabled} type="submit">
              {form.busy ? 'Đang đăng nhập…' : 'Đăng nhập'}
            </button>
          </form>
          {showDemo && <div className="demo-note">
            <Info size={20} />
            <div><strong>Tài khoản demo</strong>{demoAccounts.map((account) => <p key={account.username}>
              {roleLabels[account.role]}: <code>{account.username}</code> / <code>{account.password}</code>
            </p>)}</div>
          </div>}
        </div>
      </section>
    </main>
  );
}
