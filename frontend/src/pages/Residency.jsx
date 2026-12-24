import { useRef, useState } from 'react';
import { Download, Eye, UserRoundMinus, UserRoundPlus } from 'lucide-react';
import { EmptyState, Feedback, ResourceState } from '../components/Feedback.jsx';
import { SearchField } from '../components/FeeControls.jsx';
import { InputField, SelectField } from '../components/Fields.jsx';
import { DataTable, FormActions, PageHeading } from '../components/Management.jsx';
import Modal from '../components/Modal.jsx';
import { relationships } from '../data/mockData.js';
import { useForm } from '../hooks/useForm.js';
import { useResources } from '../hooks/useResources.js';
import { residencyApi } from '../services/index.js';
import { filterResidency, residencyText, residencyTypes, termLabels, validateResidency } from '../services/residencyLogic.js';
import { dateInputValue } from '../services/validation.js';
import { formatBirthDate } from '../utils/format.js';

function RegistrationForm({ type, households, residents, onClose, onSaved }) {
  const requestId = useRef(crypto.randomUUID());
  const form = useForm({ type, householdId: '', residentId: '', fullName: '', birthDate: '', nationalId: '',
    relationship: '', startDate: dateInputValue(), endDate: '', reason: '', requestId: requestId.current },
  (values) => validateResidency(values, households, residents), residencyApi.create, onSaved);
  const householdField = form.field('householdId');
  const residentField = form.field('residentId');
  const options = residents.filter((resident) => resident.householdId === householdField.value && resident.isResiding !== false);
  return <Modal title={`Đăng ký ${residencyTypes[type].toLowerCase()}`} description="Ghi nhận hồ sơ và đồng bộ trạng thái nhân khẩu khi xác nhận." onClose={onClose} busy={form.busy}>
    <form className="modal-form" onSubmit={form.submit} noValidate>
      <Feedback>{form.error}</Feedback>
      <SelectField label="Căn hộ" required {...householdField} onChange={(event) => {
        householdField.onChange(event); residentField.onChange({ target: { value: '' } });
      }}>
        <option value="">Chọn căn hộ</option>
        {households.map((home) => <option key={home.id} value={home.id}>{home.apartmentNumber} · {home.headName}</option>)}
      </SelectField>
      {type === 'absent' ? <>
        <SelectField label="Nhân khẩu" required {...residentField} disabled={form.busy || !householdField.value}>
          <option value="">Chọn nhân khẩu</option>
          {options.map((resident) => <option key={resident.id} value={resident.id}>{resident.fullName} · {resident.nationalId || formatBirthDate(resident.birthDate)}</option>)}
        </SelectField>
        {householdField.value && !options.length && <p className="page-description">Căn hộ chưa có nhân khẩu đang cư trú. Hãy thêm hồ sơ ở mục Nhân khẩu trước.</p>}
      </> : <>
        <InputField label="Họ và tên" required {...form.field('fullName')} />
        <InputField label="Ngày sinh" type="date" max={dateInputValue()} required {...form.field('birthDate')} />
        <InputField label="CCCD" hint="Đúng 12 chữ số; người dưới 14 tuổi có thể để trống. Hồ sơ trùng thông tin sẽ được dùng lại." inputMode="numeric" {...form.field('nationalId')} />
        <SelectField label="Quan hệ với chủ hộ" required {...form.field('relationship')}>
          <option value="">Chọn quan hệ</option>{relationships.map((value) => <option key={value}>{value}</option>)}
        </SelectField>
      </>}
      <div className="form-grid">
        <InputField label="Ngày bắt đầu" type="date" required {...form.field('startDate')} />
        <InputField label="Ngày kết thúc" type="date" required {...form.field('endDate')} />
      </div>
      <InputField label="Lý do / Ghi chú" required maxLength={1000} {...form.field('reason')} />
      <p className="page-description">Trạng thái nhân khẩu đổi ngay khi xác nhận; thời hạn được theo dõi riêng và không tự kết thúc hồ sơ.</p>
      <FormActions busy={form.busy} onCancel={onClose} label="Xác nhận" />
    </form>
  </Modal>;
}

const initialFilters = { q: '', type: '', term: '', from: '', to: '' };

export default function Residency() {
  const resource = useResources(residencyApi.list);
  const { households, residents, records } = resource.data ?? { households: [], residents: [], records: [] };
  const [filters, setFilters] = useState(initialFilters);
  const [registering, setRegistering] = useState('');
  const [detail, setDetail] = useState(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const invalidRange = filters.from && filters.to && filters.from > filters.to;
  const rows = invalidRange ? [] : filterResidency(records, filters);
  const change = (key, value) => { setFilters((current) => ({ ...current, [key]: value })); setNotice(''); };

  function exportList() {
    try {
      const url = URL.createObjectURL(new Blob([residencyText(rows)], { type: 'text/plain;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url; link.download = `bluemoon-cu-tru-${dateInputValue()}.txt`;
      document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(`Đã xuất ${rows.length} hồ sơ theo bộ lọc hiện tại.`); setError('');
    } catch { setError('Không thể xuất danh sách. Vui lòng thử lại.'); }
  }

  return <div className="page fee-page sprint3-page">
    <PageHeading title="Quản lý tạm trú/tạm vắng" description="Ghi nhận biến động cư trú, theo dõi thời hạn và tra cứu hồ sơ.">
      <div className="fee-buttons">
        <button className="button button--primary" disabled={resource.loading || !!resource.error || !households.length} onClick={() => { setRegistering('temporary'); setNotice(''); }}><UserRoundPlus size={18} /> Đăng ký tạm trú</button>
        <button className="button button--secondary" disabled={resource.loading || !!resource.error || !residents.length} onClick={() => { setRegistering('absent'); setNotice(''); }}><UserRoundMinus size={18} /> Đăng ký tạm vắng</button>
      </div>
    </PageHeading>
    <Feedback type="success">{notice}</Feedback><Feedback>{error}</Feedback>
    <section className="panel">
      <div className="panel-heading"><div><h2>Danh sách biến động cư trú</h2><p>Khoảng ngày lọc các hồ sơ có thời hạn giao với khoảng được chọn.</p></div>
        <button className="button button--secondary" disabled={resource.loading || !!resource.error || !rows.length || !!invalidRange} onClick={exportList}><Download size={17} /> Xuất danh sách</button>
      </div>
      <div className="panel-heading fee-toolbar">
        <SearchField value={filters.q} onChange={(value) => change('q', value)} placeholder="Tìm họ tên, CCCD hoặc căn hộ" />
        <SelectField id="residency-type" label="Loại đăng ký" value={filters.type} onChange={(event) => change('type', event.target.value)}>
          <option value="">Tất cả</option>{Object.entries(residencyTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </SelectField>
        <SelectField id="residency-term" label="Thời hạn" value={filters.term} onChange={(event) => change('term', event.target.value)}>
          <option value="">Tất cả thời hạn</option>{Object.entries(termLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </SelectField>
        <InputField id="residency-from" label="Từ ngày" type="date" value={filters.from} onChange={(event) => change('from', event.target.value)} />
        <InputField id="residency-to" label="Đến ngày" type="date" value={filters.to} onChange={(event) => change('to', event.target.value)} />
        <button className="button button--secondary" onClick={() => setFilters(initialFilters)}>Đặt lại</button>
      </div>
      {invalidRange && <div className="sprint3-message"><Feedback>Ngày cuối không được trước ngày đầu.</Feedback></div>}
      <ResourceState {...resource}>
        {rows.length ? <DataTable label="Danh sách cư trú" columns={['STT', 'Họ và tên', 'CCCD', 'Căn hộ', 'Loại đăng ký', 'Ngày bắt đầu', 'Ngày kết thúc', 'Lý do', 'Thời hạn', 'Thao tác']}>
          {rows.map((row, index) => <tr key={row.id}>
            <td>{index + 1}</td><th scope="row">{row.fullName}</th><td>{row.nationalId || '—'}</td><td><span className="apartment-tag">{row.apartmentNumber}</span></td>
            <td>{residencyTypes[row.type]}</td><td>{formatBirthDate(row.startDate)}</td><td>{formatBirthDate(row.endDate)}</td><td className="reason-cell">{row.reason}</td>
            <td><span className={`residency-status ${row.term}`}>{termLabels[row.term]}</span></td>
            <td><button className="icon-button" aria-label={`Xem hồ sơ ${row.fullName}`} onClick={() => setDetail(row)}><Eye size={18} /></button></td>
          </tr>)}
        </DataTable> : <EmptyState title={records.length ? 'Không tìm thấy hồ sơ' : 'Chưa có hồ sơ cư trú'} description={records.length ? 'Thử thay đổi từ khóa hoặc bộ lọc.' : 'Chọn đăng ký tạm trú hoặc tạm vắng để bắt đầu.'} />}
      </ResourceState>
      {resource.data && <div className="table-footer">Hiển thị {rows.length} / {records.length} hồ sơ</div>}
    </section>
    {registering && <RegistrationForm type={registering} households={households} residents={residents} onClose={() => setRegistering('')} onSaved={() => {
      setRegistering(''); setNotice('Đã lưu đăng ký và cập nhật trạng thái nhân khẩu.'); resource.retry();
    }} />}
    {detail && <Modal title="Chi tiết hồ sơ cư trú" description="Thông tin nhân khẩu và thời hạn đăng ký." onClose={() => setDetail(null)}>
      <div className="modal-form"><dl className="fee-detail">
        {Object.entries({ 'Họ và tên': detail.fullName, 'CCCD': detail.nationalId || '—', 'Căn hộ': detail.apartmentNumber,
          'Loại đăng ký': residencyTypes[detail.type], 'Ngày bắt đầu': formatBirthDate(detail.startDate), 'Ngày kết thúc': formatBirthDate(detail.endDate),
          'Lý do': detail.reason, 'Thời hạn': termLabels[detail.term], 'Người tạo': detail.createdBy,
          'Ngày tạo': new Date(detail.createdAt).toLocaleString('vi-VN') }).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl><button className="button button--secondary" onClick={() => setDetail(null)}>Đóng</button></div>
    </Modal>}
  </div>;
}
