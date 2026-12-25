import { useCallback, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { EmptyState, Feedback, ResourceState } from '../components/Feedback.jsx';
import { dateLabel, money, PeriodField, periodLabel, SearchField, Status } from '../components/FeeControls.jsx';
import { SelectField } from '../components/Fields.jsx';
import { DataTable, FormActions, PageHeading } from '../components/Management.jsx';
import Modal from '../components/Modal.jsx';
import { useDebouncedValue } from '../hooks/useDebouncedValue.js';
import { useResources } from '../hooks/useResources.js';
import { useForm } from '../hooks/useForm.js';
import { chargeApi, defaultPeriod } from '../services/index.js';
import { can } from '../services/permissions.js';

export default function Collections({ user }) {
  const { search } = useLocation();
  return <CollectionList key={search} user={user} />;
}

function CollectionList({ user }) {
  const showHead = can(user, 'population');
  const [params] = useSearchParams();
  const [period, setPeriod] = useState(() => params.get('ky') || defaultPeriod());
  const [query, setQuery] = useState(params.get('canHo') || '');
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState(null);
  const [notice, setNotice] = useState('');
  const q = useDebouncedValue(query.trim());
  const load = useCallback(() => period ? chargeApi.list({ period, q, status }) : [], [period, q, status]);
  const resource = useResources(load);
  const items = resource.data ?? [];

  function collected() {
    setNotice(`Đã thu ${money(selected.amount)} cho ${selected.feeName} của căn hộ ${selected.apartmentNumber}.`);
    setSelected(null);
    resource.retry();
  }
  return <div className="page fee-page">
    <PageHeading title="Xác nhận thu phí" description="Tra cứu khoản phải nộp và ghi nhận tiền mặt theo từng căn hộ." />
    <Feedback type="success">{notice}</Feedback>
    <section className="panel">
      <div className="panel-heading fee-toolbar">
        <SearchField value={query} onChange={setQuery} placeholder={showHead ? 'Tìm căn hộ hoặc chủ hộ' : 'Tìm số căn hộ'} />
        <PeriodField value={period} onChange={(value) => { setPeriod(value); setNotice(''); }} />
        <SelectField id="payment-filter" label="Trạng thái" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">Tất cả trạng thái</option><option value="unpaid">Chưa nộp</option><option value="paid">Đã nộp</option>
        </SelectField>
      </div>
      <ResourceState {...resource}>
        {items.length ? <DataTable columns={[showHead ? 'Căn hộ / Chủ hộ' : 'Căn hộ', 'Khoản thu', 'Phải nộp', 'Đã thu', 'Còn nợ', 'Trạng thái', 'Thông tin thu', 'Thao tác']} label="Các khoản phí của căn hộ">
          {items.map((item) => {
            const { id, householdId, apartmentNumber, headName, feeId, feeName, amount, receipt } = item;
            const paid = item.status === 'paid';
            return <tr key={id ?? householdId + '/' + feeId}>
              <th scope="row"><span className="apartment-tag">{apartmentNumber}</span>{showHead && <small>{headName}</small>}</th>
              <td>{feeName}<small>{periodLabel(item.period)}</small></td><td>{money(amount)}</td>
              <td>{money(paid ? amount : 0)}</td><td>{money(paid ? 0 : amount)}</td><td><Status paid={paid} /></td>
              <td>{receipt ? <>{dateLabel(receipt.date)} · {receipt.method}<small>{receipt.collector}</small></> : '—'}</td>
              <td><button className="button button--secondary" disabled={paid} onClick={() => { setSelected(item); setNotice(''); }}>{paid ? 'Đã xác nhận' : 'Xác nhận đã thu'}</button></td>
            </tr>;
          })}
        </DataTable> : <EmptyState title={period ? 'Không có khoản phải thu phù hợp' : 'Chọn kỳ thu'}
          description={q || status ? 'Thử đổi từ khóa hoặc trạng thái thanh toán.' : 'Kiểm tra kỳ thu tại mục Bảng phí tháng.'} />}
      </ResourceState>
    </section>
    {selected && <ReceiptForm charge={selected} user={user} showHead={showHead} onSaved={collected}
      onClose={() => setSelected(null)} onConflict={resource.retry} />}
  </div>;
}

function ReceiptForm({ charge, user, showHead, onClose, onSaved, onConflict }) {
  const form = useForm({}, () => ({}), async () => {
    try {
      return await chargeApi.collect(charge);
    } catch (error) {
      if (error.status === 409) onConflict();
      throw error;
    }
  }, onSaved);
  return <Modal title="Xác nhận đã thu" description="Đối chiếu thông tin với số tiền mặt đã nhận." busy={form.busy} onClose={onClose}>
      <form className="modal-form" onSubmit={form.submit}>
        <dl className="fee-detail">
          {Object.entries({ 'Căn hộ': charge.apartmentNumber, ...(showHead ? { 'Chủ hộ': charge.headName } : {}), 'Khoản thu': charge.feeName,
            'Kỳ thu': periodLabel(charge.period), 'Số tiền': money(charge.amount), 'Trạng thái': 'Chưa nộp',
            'Ngày thu': dateLabel(new Date()), 'Người thu': user.name, 'Phương thức': 'Tiền mặt' }).map(([label, value]) =>
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
        <Feedback>{form.error}</Feedback>
        <FormActions busy={form.busy} label="Xác nhận đã thu" onCancel={onClose} />
      </form>
    </Modal>;
}
