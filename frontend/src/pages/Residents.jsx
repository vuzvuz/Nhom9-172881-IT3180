import { Pencil, Plus, UserRound } from 'lucide-react';
import { useCallback, useState } from 'react';
import { EmptyState, Feedback, ResourceState } from '../components/Feedback.jsx';
import { InputField, SelectField } from '../components/Fields.jsx';
import { SearchField } from '../components/FeeControls.jsx';
import { ConfirmAction, DataTable, FormActions, PageHeading } from '../components/Management.jsx';
import Modal from '../components/Modal.jsx';
import { relationships } from '../data/mockData.js';
import { useForm } from '../hooks/useForm.js';
import { useResources } from '../hooks/useResources.js';
import { householdApi, residentApi } from '../services/index.js';
import { dateInputValue, validateResident } from '../services/validation.js';
import { formatBirthDate, searchText } from '../utils/format.js';

const initialValues = { fullName: '', birthDate: '', nationalId: '', relationship: '', householdId: '' };

const loadHouseholds = () => householdApi.list({ includeInactive: true });

function ApartmentOptions({ households }) {
  return households.map((item) => <option key={item.id} value={item.id}>{item.apartmentNumber}</option>);
}

function ResidentForm({ resident, households, onClose, onSaved }) {
  const title = resident.id ? 'Sửa nhân khẩu' : 'Thêm nhân khẩu';
  const form = useForm(resident, (values) => validateResident(values, households), (values) => residentApi.save(values, resident.id), onSaved);

  return (
    <Modal title={title} description="Cập nhật thông tin cá nhân và căn hộ đang cư trú." onClose={onClose} busy={form.busy}>
      <form className="modal-form" onSubmit={form.submit} noValidate>
        <Feedback>{form.error}</Feedback>
        <InputField label="Họ và tên" placeholder="Nhập họ tên" required {...form.field('fullName')} />
        <div className="form-grid">
          <InputField label="Ngày sinh" type="date" max={dateInputValue()} required {...form.field('birthDate')} />
          <SelectField label="Căn hộ" required {...form.field('householdId')}>
            <option value="">Chọn căn hộ</option>
            <ApartmentOptions households={households} />
          </SelectField>
        </div>
        <InputField label="CCCD" hint="Người dưới 14 tuổi có thể để trống." placeholder="Nhập 12 chữ số" inputMode="numeric" {...form.field('nationalId')} />
        <SelectField label="Quan hệ với chủ hộ" required {...form.field('relationship')}>
          <option value="">Chọn quan hệ</option>
          {relationships.map((item) => <option key={item} value={item}>{item}</option>)}
        </SelectField>
        <FormActions busy={form.busy} onCancel={onClose} label={resident.id ? 'Lưu thay đổi' : title} />
      </form>
    </Modal>
  );
}

export default function Residents() {
  const householdOptions = useResources(loadHouseholds);
  const households = householdOptions.data ?? [];
  const activeHomes = households.filter((home) => home.isActive !== false);
  const [apartment, setApartment] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [editing, setEditing] = useState(null);
  const [changing, setChanging] = useState(null);
  const [notice, setNotice] = useState('');
  const includeMovedOut = status !== 'residing';
  const load = useCallback(() => residentApi.list({ householdId: apartment, includeMovedOut }), [apartment, includeMovedOut]);
  const resources = useResources(load);
  const residents = resources.data ?? [];
  const apartmentNumbers = new Map(households.map((item) => [item.id, item.apartmentNumber]));
  const term = searchText(query.trim());
  const filtered = residents.filter((item) => (status !== 'moved-out' || item.isResiding === false)
    && [item.fullName, item.nationalId, apartmentNumbers.get(item.householdId)].some((value) => searchText(value ?? '').includes(term)));
  const returning = changing?.isResiding === false;
  const statusLabel = returning ? 'Cho cư trú trở lại' : 'Đánh dấu đã chuyển đi';

  function openForm(resident) {
    setNotice('');
    setEditing(resident);
  }

  function handleSaved(resident) {
    const isUpdate = Boolean(editing.id);
    resources.retry();
    if (apartment && apartment !== resident.householdId) setApartment(resident.householdId);
    setEditing(null);
    setNotice(isUpdate ? `Đã cập nhật hồ sơ ${resident.fullName}.` : `Đã thêm nhân khẩu ${resident.fullName}.`);
  }

  return (
    <div className="page fee-page">
      <PageHeading title="Quản lý nhân khẩu" description="Xem và cập nhật hồ sơ cư dân theo từng căn hộ.">
        <button className="button button--primary" disabled={!activeHomes.length} onClick={() => openForm({
          ...initialValues, householdId: activeHomes.some((home) => home.id === apartment) ? apartment : '',
        })}>
          <Plus size={19} /> Thêm nhân khẩu
        </button>
      </PageHeading>
      <Feedback type="success">{notice}</Feedback>
      <section className="panel">
        <div className="panel-heading fee-toolbar">
          <h2>Danh sách nhân khẩu</h2>
          <SearchField value={query} onChange={setQuery} placeholder="Tìm họ tên, CCCD hoặc căn hộ" />
          <SelectField id="resident-apartment" label="Lọc theo căn hộ" value={apartment} onChange={(event) => setApartment(event.target.value)}>
            <option value="">Tất cả căn hộ</option><ApartmentOptions households={households} />
          </SelectField>
          <SelectField id="resident-status" label="Tình trạng cư trú" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">Tất cả</option><option value="residing">Chưa chuyển đi</option><option value="moved-out">Đã chuyển đi</option>
          </SelectField>
        </div>
        {householdOptions.error && <ResourceState {...householdOptions} />}
        <ResourceState {...resources}>
          {filtered.length ? (
            <DataTable label="Danh sách nhân khẩu" columns={['Họ và tên', 'Ngày sinh', 'CCCD', 'Quan hệ với chủ hộ', 'Căn hộ', 'Cư trú', 'Thao tác']}>
              {filtered.map((resident) => (
                <tr key={resident.id}>
                  <th scope="row"><div className="cell-leading"><span className="table-icon"><UserRound size={17} /></span>{resident.fullName}</div></th>
                  <td>{formatBirthDate(resident.birthDate)}</td>
                  <td>{resident.nationalId || '—'}</td>
                  <td>{resident.relationship}</td>
                  <td><span className="apartment-tag">{apartmentNumbers.get(resident.householdId) ?? '—'}</span></td>
                  <td><span className="residency-status">{resident.isResiding === false ? 'Đã chuyển đi' : resident.residencyStatus || 'Thường trú'}</span></td>
                  <td>
                    <div className="fee-buttons">
                      <button className="icon-button edit-button" disabled={!activeHomes.length} onClick={() => openForm({
                        ...resident, householdId: activeHomes.some((home) => home.id === resident.householdId) ? resident.householdId : '',
                      })} aria-label={`Sửa ${resident.fullName}`}><Pencil size={17} /></button>
                      <button className="button button--secondary" onClick={() => setChanging(resident)}>
                        {resident.isResiding === false ? 'Cho cư trú trở lại' : 'Đánh dấu đã chuyển đi'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </DataTable>
          ) : (
            <EmptyState title="Không tìm thấy nhân khẩu" description="Thử đổi từ khóa hoặc bộ lọc." />
          )}
        </ResourceState>
        {resources.data && <div className="table-footer">{filtered.length} nhân khẩu</div>}
      </section>
      {editing && <ResidentForm resident={editing} households={activeHomes} onClose={() => setEditing(null)} onSaved={handleSaved} />}
      {changing && <ConfirmAction label={statusLabel} description={`Cập nhật trạng thái cư trú của ${changing.fullName}.`}
        onClose={() => setChanging(null)}
        onConfirm={() => returning ? residentApi.returnToResidence(changing.id) : residentApi.moveOut(changing.id)}
        onSaved={(resident) => { setNotice(`Đã cập nhật trạng thái cư trú của ${resident.fullName}.`); setChanging(null); resources.retry(); }} />}
    </div>
  );
}
