import { Plus } from 'lucide-react';
import { useCallback, useState } from 'react';
import { EmptyState, Feedback, ResourceState } from '../components/Feedback.jsx';
import { InputField, SelectField } from '../components/Fields.jsx';
import { SearchField } from '../components/FeeControls.jsx';
import HouseholdTable from '../components/HouseholdTable.jsx';
import { ConfirmAction, FormActions, PageHeading } from '../components/Management.jsx';
import Modal from '../components/Modal.jsx';
import { useForm } from '../hooks/useForm.js';
import { useDebouncedValue } from '../hooks/useDebouncedValue.js';
import { useResources } from '../hooks/useResources.js';
import { householdApi } from '../services/index.js';
import { validateHousehold } from '../services/validation.js';

const initialValues = { apartmentNumber: '', headName: '', area: '' };

function HouseholdForm({ household, households, onClose, onSaved }) {
  const title = household.id ? 'Sửa hộ gia đình' : 'Thêm hộ gia đình';
  const form = useForm(household, (values) => validateHousehold(values, households, household.id),
    (values) => household.id ? householdApi.update(household.id, values) : householdApi.create(values), onSaved);

  return (
    <Modal title={title} description="Nhập thông tin căn hộ và chủ hộ." onClose={onClose} busy={form.busy}>
      <form className="modal-form" onSubmit={form.submit} noValidate>
        <Feedback>{form.error}</Feedback>
        <InputField label="Số căn hộ" placeholder="Ví dụ A-101" required {...form.field('apartmentNumber')} />
        <InputField label="Diện tích (m²)" placeholder="Ví dụ 72,5" type="number" step="any" required {...form.field('area')} />
        <InputField label="Họ tên chủ hộ" placeholder="Nhập họ tên" required {...form.field('headName')} />
        <FormActions busy={form.busy} onCancel={onClose} label={household.id ? 'Lưu thay đổi' : title} />
      </form>
    </Modal>
  );
}

export default function Households() {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('active');
  const [editing, setEditing] = useState(null);
  const [changing, setChanging] = useState(null);
  const [notice, setNotice] = useState('');
  const term = useDebouncedValue(query.trim());
  const includeInactive = status !== 'active';
  const load = useCallback(() => householdApi.list({ q: term, includeInactive }), [term, includeInactive]);
  const resources = useResources(load);
  const households = resources.data ?? [];
  const filtered = status === 'inactive' ? households.filter((item) => item.isActive === false) : households;
  const statusLabel = changing?.isActive === false ? 'Kích hoạt hộ gia đình' : 'Vô hiệu hóa hộ gia đình';

  function handleSaved(household) {
    if (!editing.id) { setQuery(''); setStatus('active'); }
    setNotice(`${editing.id ? 'Đã cập nhật' : 'Đã thêm'} hộ gia đình cho căn hộ ${household.apartmentNumber}.`);
    setEditing(null);
    resources.retry();
  }

  return (
    <div className="page fee-page">
      <PageHeading title="Quản lý hộ gia đình" description="Tra cứu và ghi nhận thông tin căn hộ, diện tích và chủ hộ.">
        <button className="button button--primary" disabled={!resources.data} onClick={() => { setNotice(''); setEditing(initialValues); }}>
          <Plus size={19} /> Thêm hộ gia đình
        </button>
      </PageHeading>
      <Feedback type="success">{notice}</Feedback>
      <section className="panel">
        <div className="panel-heading fee-toolbar">
          <h2>Danh sách hộ gia đình</h2>
          <SearchField value={query} onChange={setQuery} placeholder="Tìm theo số căn hộ hoặc chủ hộ" />
          <SelectField id="household-status" label="Trạng thái" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="active">Đang hoạt động</option><option value="inactive">Đã vô hiệu hóa</option><option value="">Tất cả</option>
          </SelectField>
        </div>
        <ResourceState {...resources}>
          {filtered.length ? <HouseholdTable households={filtered} onEdit={setEditing} onStatus={setChanging} /> : (
            <EmptyState title="Không tìm thấy hộ gia đình" description="Thử đổi từ khóa hoặc trạng thái." />
          )}
        </ResourceState>
        {resources.data && <div className="table-footer">{filtered.length} hộ gia đình</div>}
      </section>
      {editing && <HouseholdForm household={editing} households={households} onClose={() => setEditing(null)} onSaved={handleSaved} />}
      {changing && <ConfirmAction label={statusLabel} description={`Căn hộ ${changing.apartmentNumber}.`}
        onClose={() => setChanging(null)} onConfirm={() => householdApi.setActive(changing.id, changing.isActive === false)}
        onSaved={() => { setNotice(`Đã cập nhật trạng thái căn hộ ${changing.apartmentNumber}.`); setChanging(null); resources.retry(); }} />}
    </div>
  );
}
