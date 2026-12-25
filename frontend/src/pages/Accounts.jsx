import { Plus } from 'lucide-react';
import { useCallback, useState } from 'react';
import { EmptyState, Feedback, ResourceState } from '../components/Feedback.jsx';
import { InputField, SelectField } from '../components/Fields.jsx';
import { SearchField } from '../components/FeeControls.jsx';
import { ConfirmAction, DataTable, FormActions, PageHeading } from '../components/Management.jsx';
import Modal from '../components/Modal.jsx';
import { useDebouncedValue } from '../hooks/useDebouncedValue.js';
import { useForm } from '../hooks/useForm.js';
import { useResources } from '../hooks/useResources.js';
import { accountApi, validateAccountReset, validateNewAccount } from '../services/accountApi.js';
import { useMock } from '../services/index.js';
import { roleLabels } from '../services/permissions.js';

function RoleOptions() {
  return Object.entries(roleLabels).map(([role, label]) => <option key={role} value={role}>{label}</option>);
}

function AccountForm({ account, onClose, onSaved }) {
  const resetting = Boolean(account);
  const title = resetting ? 'Đặt lại mật khẩu' : 'Tạo tài khoản';
  const form = useForm(
    resetting ? { newPassword: '', confirmPassword: '' } : { username: '', name: '', password: '', role: '' },
    resetting ? validateAccountReset : validateNewAccount,
    resetting ? (values) => accountApi.resetPassword(account.id, values) : accountApi.create,
    onSaved,
  );
  return <Modal title={title} description={resetting ? `Tên đăng nhập ${account.username}.` : 'Nhập thông tin đăng nhập và chọn vai trò.'} onClose={onClose} busy={form.busy}>
    <form className="modal-form" onSubmit={form.submit} noValidate>
      <Feedback>{form.error}</Feedback>
      {resetting ? <>
        <InputField label="Mật khẩu mới" type="password" autoComplete="new-password" required {...form.field('newPassword')} />
        <InputField label="Xác nhận mật khẩu mới" type="password" autoComplete="new-password" required {...form.field('confirmPassword')} />
      </> : <>
        <InputField label="Tên đăng nhập" autoComplete="off" required {...form.field('username')} />
        <InputField label="Họ và tên" required {...form.field('name')} />
        <SelectField label="Vai trò" required {...form.field('role')}><option value="">Chọn vai trò</option><RoleOptions /></SelectField>
        <InputField label="Mật khẩu" type="password" autoComplete="new-password" required {...form.field('password')} />
      </>}
      <FormActions busy={form.busy} onCancel={onClose} label={title} />
    </form>
  </Modal>;
}

function AccountManagement({ user }) {
  const [query, setQuery] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [action, setAction] = useState(null);
  const [notice, setNotice] = useState('');
  const q = useDebouncedValue(query.trim());
  const load = useCallback(() => accountApi.list({ q, role, status }), [q, role, status]);
  const resource = useResources(load);
  const accounts = resource.data ?? [];
  const statusLabel = action?.account?.isActive ? 'Vô hiệu hóa tài khoản' : 'Kích hoạt tài khoản';
  const close = () => setAction(null);
  function saved(message, reload = true) {
    close();
    setNotice(message);
    if (reload) resource.retry();
  }

  return <div className="page fee-page">
    <PageHeading title="Quản lý tài khoản" description="Quản lý tài khoản đăng nhập và vai trò trong hệ thống.">
      <button className="button button--primary" onClick={() => setAction({ type: 'create', account: null })}><Plus size={18} /> Tạo tài khoản</button>
    </PageHeading>
    <Feedback type="success">{notice}</Feedback>
    <section className="panel">
      <div className="panel-heading fee-toolbar">
        <SearchField value={query} onChange={setQuery} placeholder="Tìm tên đăng nhập hoặc họ tên" />
        <SelectField id="account-role" label="Vai trò" value={role} onChange={(event) => setRole(event.target.value)}>
          <option value="">Tất cả vai trò</option><RoleOptions />
        </SelectField>
        <SelectField id="account-status" label="Trạng thái" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">Tất cả trạng thái</option><option value="active">Đang hoạt động</option><option value="inactive">Đã vô hiệu hóa</option>
        </SelectField>
      </div>
      <ResourceState {...resource}>
        {accounts.length ? <DataTable label="Danh sách tài khoản" columns={['Tên đăng nhập', 'Họ tên', 'Vai trò', 'Trạng thái', 'Thao tác']}>
          {accounts.map((account) => <tr key={account.id}>
            <th scope="row">{account.username}</th><td>{account.name}</td><td>{roleLabels[account.role?.toUpperCase()] ?? 'Chưa xác định'}</td>
            <td><span className="residency-status">{account.isActive ? 'Đang hoạt động' : 'Đã vô hiệu hóa'}</span></td>
            <td><div className="fee-buttons">
              <button className="button button--secondary" onClick={() => setAction({ type: 'reset', account })}>Đặt lại mật khẩu</button>
              <button className="button button--secondary" disabled={account.isActive && (user.id ? user.id === account.id : user.username === account.username)}
                onClick={() => setAction({ type: 'status', account })}>{account.isActive ? 'Vô hiệu hóa' : 'Kích hoạt'}</button>
            </div></td>
          </tr>)}
        </DataTable> : <EmptyState title="Không tìm thấy tài khoản" description="Thử đổi từ khóa hoặc bộ lọc." />}
        <div className="table-footer">{accounts.length} tài khoản</div>
      </ResourceState>
    </section>
    {action?.type === 'status' && <ConfirmAction label={statusLabel} description={`Tên đăng nhập ${action.account.username}.`}
      onClose={close} onConfirm={() => accountApi.setActive(action.account.id, !action.account.isActive)}
      onSaved={(account) => saved(`Đã cập nhật trạng thái tài khoản ${account.username}.`)} />}
    {action && action.type !== 'status' && <AccountForm account={action.account} onClose={close}
      onSaved={(account) => action.type === 'create' ? saved(`Đã tạo tài khoản ${account.username}.`)
        : saved(`Đã đặt lại mật khẩu cho ${action.account.username}.`, false)} />}
  </div>;
}

export default function Accounts({ user }) {
  if (useMock) return <div className="page"><PageHeading title="Quản lý tài khoản" description="Chức năng này dành cho chế độ kết nối Backend." /></div>;
  return <AccountManagement user={user} />;
}
