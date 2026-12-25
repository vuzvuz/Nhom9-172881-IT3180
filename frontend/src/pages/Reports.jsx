import { useCallback, useState } from 'react';
import { Eye } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, Feedback, ResourceState } from '../components/Feedback.jsx';
import { money, periodLabel, SearchField } from '../components/FeeControls.jsx';
import { InputField, SelectField } from '../components/Fields.jsx';
import { DataTable, PageHeading } from '../components/Management.jsx';
import Modal from '../components/Modal.jsx';
import { useDebouncedValue } from '../hooks/useDebouncedValue.js';
import { useResources } from '../hooks/useResources.js';
import { paymentLabels, reportApi, validateReportFilters } from '../services/reportApi.js';
import { useAuth } from '../hooks/useAuth.js';
import { can } from '../services/permissions.js';
import { defaultPeriod } from '../services/index.js';
import { previousPeriod } from '../utils/format.js';

function initialFilters() {
  const period = defaultPeriod();
  return { mode: 'month', period, from: previousPeriod(period), to: period, feeId: '' };
}

export default function Reports() {
  const showHead = can(useAuth(), 'population');
  const [draft, setDraft] = useState(initialFilters);
  const [applied, setApplied] = useState(draft);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('debt');
  const [detail, setDetail] = useState(null);
  const q = useDebouncedValue(query.trim());
  const load = useCallback(() => reportApi.load({ ...applied, q, status }), [applied, q, status]);
  const resource = useResources(load);
  const report = resource.data;
  const rows = report?.rows ?? [];
  const change = (key, value) => { setDraft((current) => ({ ...current, [key]: value })); setError(''); };
  const filterField = (key) => ({ value: draft[key], onChange: (event) => change(key, event.target.value) });

  function viewReport(event) {
    event.preventDefault();
    try {
      validateReportFilters(draft);
      setError(''); setDetail(null); setApplied({ ...draft });
    } catch (failure) { setError(failure.message); }
  }

  return <div className="page fee-page sprint3-page">
    <PageHeading title="Báo cáo thống kê thu phí" description="Đối chiếu nghĩa vụ thanh toán, tiền đã thu và công nợ theo kỳ thu." />
    <section className="panel">
      <form className="panel-heading fee-toolbar" onSubmit={viewReport} noValidate>
        <SelectField id="report-mode" label="Phạm vi" {...filterField('mode')}>
          <option value="month">Một tháng</option><option value="range">Khoảng kỳ thu</option>
        </SelectField>
        {draft.mode === 'month' ? <InputField id="report-period" label="Tháng / Năm" type="month" {...filterField('period')} /> : <>
          <InputField id="report-from" label="Từ kỳ" type="month" {...filterField('from')} />
          <InputField id="report-to" label="Đến kỳ" type="month" {...filterField('to')} />
        </>}
        <SelectField id="report-fee" label="Khoản thu" {...filterField('feeId')}>
          <option value="">Tất cả khoản thu</option>
          {draft.feeId && !report?.fees.some((fee) => fee.id === draft.feeId) && <option value={draft.feeId}>{draft.feeId}</option>}
          {report?.fees.map((fee) => <option key={fee.id} value={fee.id}>{fee.name}</option>)}
        </SelectField>
        <button className="button button--primary" disabled={resource.loading}>Xem báo cáo</button>
        <button className="button button--secondary" type="button" disabled={resource.loading} onClick={() => {
          const defaults = initialFilters();
          setDraft(defaults); setApplied(defaults); setQuery(''); setStatus('debt'); setError(''); setDetail(null);
        }}>Đặt lại bộ lọc</button>
      </form>
      {error && <div className="sprint3-message"><Feedback>{error}</Feedback></div>}
    </section>
    {report && <>
        <div className="report-caption" role="status">Phạm vi đang xem: {applied.mode === 'month' ? periodLabel(applied.period) : `${periodLabel(applied.from)} – ${periodLabel(applied.to)}`} · {applied.feeId ? report.fees.find((fee) => fee.id === applied.feeId)?.name || applied.feeId : 'Tất cả khoản thu'}.
          {' '}Tổng tiền tính trên toàn phạm vi; tìm kiếm và trạng thái chỉ lọc bảng bên dưới.</div>
        <section className="metrics" aria-label="Tổng hợp thu phí">
          {[['Tổng tiền phải thu', report.total], ['Tổng tiền đã thu', report.paid], ['Tổng tiền còn nợ', report.debt]].map(([label, value]) =>
            <div className="panel metric report-metric" key={label}><div><p>{label}</p><strong>{money(value)}</strong></div></div>)}
        </section>
        <section className="panel report-progress">
          <div><strong>Tỷ lệ hoàn thành thu phí: {report.rate.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%</strong>
            <p>{report.paidCount} căn hộ đã nộp đủ · {report.debtCount} căn hộ còn nợ · {report.unpaidCount} căn hộ chưa nộp</p>
          </div>
          <progress aria-label="Tỷ lệ hoàn thành thu phí" max="100" value={report.rate} />
        </section>
    </>}
    <section className="panel">
          <div className="panel-heading fee-toolbar">
            <div><h2>{status === 'debt' ? 'Công nợ theo căn hộ' : 'Thanh toán theo căn hộ'}</h2><p>Mỗi dòng là một căn hộ trong một kỳ thu.</p></div>
            <SearchField value={query} onChange={setQuery} placeholder={showHead ? 'Tìm số căn hộ hoặc chủ hộ' : 'Tìm số căn hộ'} />
            <SelectField id="report-status" label="Thanh toán" value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="">Tất cả căn hộ</option><option value="debt">Còn nợ</option>
              {Object.entries(paymentLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </SelectField>
          </div>
      <ResourceState {...resource}>
        {report && <>
          {rows.length ? <DataTable label="Báo cáo thanh toán căn hộ" columns={['STT', 'Căn hộ', ...(showHead ? ['Chủ hộ'] : []), 'Diện tích', 'Kỳ thu', 'Phải thu', 'Đã nộp', 'Còn nợ', 'Trạng thái', 'Thao tác']}>
            {rows.map((row, index) => <tr key={row.period + '/' + row.householdId}>
              <td>{index + 1}</td><th scope="row"><span className="apartment-tag">{row.apartmentNumber}</span></th>{showHead && <td>{row.headName}</td>}
              <td>{row.area.toLocaleString('vi-VN')} m²</td><td>{periodLabel(row.period)}</td>
              <td>{money(row.total)}</td><td>{money(row.paid)}</td><td>{money(row.debt)}</td>
              <td><span className={'fee-status' + (row.status === 'paid' ? ' paid' : '')}>{paymentLabels[row.status]}</span></td>
              <td><button className="icon-button" aria-label={`Xem phí căn ${row.apartmentNumber} kỳ ${periodLabel(row.period)}`} onClick={() => setDetail(row)}><Eye size={18} /></button></td>
            </tr>)}
          </DataTable> : <EmptyState title={!report.periods.length ? 'Chưa có bảng phí trong phạm vi này' : 'Không có căn hộ phù hợp bộ lọc'} description={!report.periods.length ? 'Lập bảng phí tại mục Bảng phí tháng rồi nhấn Xem báo cáo.' : 'Thử thay đổi khoản thu, từ khóa hoặc trạng thái thanh toán.'} />}
          <div className="table-footer">{rows.length} dòng căn hộ theo kỳ · {report.periods.length} kỳ đã lập bảng phí</div>
        </>}
      </ResourceState>
    </section>
    {detail && <Modal title={`Chi tiết phí căn hộ ${detail.apartmentNumber}`} description={`Kỳ ${periodLabel(detail.period)}${showHead ? ` · ${detail.headName}` : ''}`} onClose={() => setDetail(null)}>
      <div className="modal-form">
        <dl className="fee-detail"><div><dt>Phải thu</dt><dd>{money(detail.total)}</dd></div><div><dt>Đã nộp</dt><dd>{money(detail.paid)}</dd></div><div><dt>Còn nợ</dt><dd>{money(detail.debt)}</dd></div></dl>
        <ul className="report-lines">{detail.lines.map((line) => <li key={line.feeId}><strong>{line.name}</strong><span>{money(line.amount)} · {line.paid ? 'Đã nộp' : 'Chưa nộp'}</span>
          {line.paid && <small>{new Date(line.receipt.date).toLocaleString('vi-VN')} · {line.receipt.collector}</small>}</li>)}</ul>
        <Link className="button button--primary" to={`/thu-phi?ky=${detail.period}&canHo=${encodeURIComponent(detail.apartmentNumber)}`}>Đến xác nhận thu phí</Link>
        <button className="button button--secondary" onClick={() => setDetail(null)}>Đóng</button>
      </div>
    </Modal>}
  </div>;
}
