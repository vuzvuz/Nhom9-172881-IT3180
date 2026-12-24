import { Banknote, Building2, CalendarDays, KeyRound, Maximize, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, ResourceState } from '../components/Feedback.jsx';
import HouseholdTable from '../components/HouseholdTable.jsx';
import { DataTable, PageHeading } from '../components/Management.jsx';
import { money, periodLabel } from '../components/FeeControls.jsx';
import Skyline from '../components/Skyline.jsx';
import { useResources } from '../hooks/useResources.js';
import { loadFinanceDashboard, loadPopulationDashboard } from '../services/dashboardApi.js';
import { can, roleLabels } from '../services/permissions.js';
import { formatNumber, formatToday } from '../utils/format.js';

const quickLinks = [
  { href: '/ho-gia-dinh', Icon: Building2, name: 'Hộ gia đình', description: 'Tra cứu và thêm hộ gia đình', tone: 'blue' },
  { href: '/nhan-khau', Icon: Users, name: 'Nhân khẩu', description: 'Thêm và cập nhật nhân khẩu', tone: 'violet' },
  { href: '/doi-mat-khau', Icon: KeyRound, name: 'Đổi mật khẩu', description: 'Cập nhật mật khẩu tài khoản', tone: 'teal' },
];

function MetricCard({ Icon, tone, label, value, unit }) {
  return (
    <article className="panel metric">
      <span className={`metric-icon metric-icon--${tone}`}><Icon size={22} /></span>
      <div><p>{label}</p><strong>{formatNumber(value)} {unit && <small>{unit}</small>}</strong></div>
    </article>
  );
}

function PopulationOverview() {
  const resources = useResources(loadPopulationDashboard);
  const { data } = resources;
  const residing = data?.residents.filter((resident) => resident.isResiding !== false) ?? [];

  return (
    <section className="page" aria-label="Tổng quan dân cư">
      <ResourceState {...resources}>
        {data && (
          <>
            <section className="metrics" aria-label="Số liệu tổng quan">
              <MetricCard Icon={Building2} tone="blue" label="Hộ gia đình" value={data.households.length} />
              <MetricCard Icon={Users} tone="violet" label="Nhân khẩu" value={residing.length} />
              <MetricCard Icon={Maximize} tone="teal" label="Tổng diện tích" value={Number(data.households.reduce((sum, item) => sum + item.area, 0).toPrecision(15))} unit="m²" />
            </section>
            <section className="panel population-summary" aria-label="Thống kê cư trú">
              <h2>Thống kê cư trú</h2>
              <div className="fee-rates">{['Thường trú', 'Tạm trú', 'Tạm vắng'].map((status) =>
                <span className="residency-status" key={status}>{status}: {residing.filter((resident) => resident.residencyStatus === status).length}</span>)}</div>
              <Link className="button button--secondary" to="/tam-tru-tam-vang">Quản lý tạm trú/tạm vắng</Link>
            </section>
            <div className="dashboard-grid">
              <section className="panel">
                <div className="panel-heading">
                  <div><h2>Hộ gia đình gần đây</h2><p>Các hộ mới nhất trong danh sách quản lý.</p></div>
                  <Link className="button button--secondary" to="/ho-gia-dinh">Xem tất cả</Link>
                </div>
                {data.households.length
                  ? <HouseholdTable households={data.households.slice(0, 4)} />
                  : <EmptyState title="Chưa có hộ gia đình" description="Thêm hộ gia đình để bắt đầu quản lý." />}
              </section>
              <section className="panel">
                <div className="panel-heading"><div><h2>Truy cập nhanh</h2></div></div>
                <div className="quick-links">
                  {quickLinks.map(({ href, Icon, name, description, tone }) => (
                    <Link key={href} className="quick-link" to={href}>
                      <span className={`metric-icon metric-icon--${tone}`}><Icon size={19} /></span>
                      <span><strong>{name}</strong><small>{description}</small></span>
                    </Link>
                  ))}
                </div>
              </section>
            </div>
          </>
        )}
      </ResourceState>
    </section>
  );
}

function FinanceOverview() {
  const resource = useResources(loadFinanceDashboard);
  const { apartments = [], report, period } = resource.data ?? {};
  return <section className="page fee-page" aria-label="Tổng quan thu phí">
    <ResourceState {...resource}>
      {resource.data && <>
        <section className="panel panel-heading">
          <div><h2>Tổng quan thu phí</h2><p>{period ? `Kỳ gần nhất đã lập: ${periodLabel(period)}` : 'Chưa có bảng phí tháng.'}</p></div>
          <Link className="button button--secondary" to="/bao-cao"><Banknote size={18} /> Xem báo cáo thu phí</Link>
        </section>
        {report && <section className="metrics" aria-label="Thống kê tài chính">
          {[['Phải thu', report.total], ['Đã thu', report.paid], ['Còn nợ', report.debt]].map(([label, value]) =>
            <article className="panel metric report-metric" key={label}><div><p>{label}</p><strong>{money(value)}</strong></div></article>)}
        </section>}
        <section className="panel">
          <div className="panel-heading"><div><h2>Căn hộ phục vụ thu phí</h2><p>{apartments.length} căn hộ · Số căn hộ và diện tích để đối chiếu bảng phí.</p></div></div>
          {apartments.length ? <DataTable columns={['Căn hộ', 'Diện tích']} label="Thông tin căn hộ phục vụ thu phí">
            {apartments.map((home) => <tr key={home.id}><th scope="row"><span className="apartment-tag">{home.apartmentNumber}</span></th><td>{formatNumber(home.area)} m²</td></tr>)}
          </DataTable> : <EmptyState title="Chưa có căn hộ" description="Liên hệ Ban quản trị cập nhật danh sách căn hộ." />}
        </section>
        <div className="fee-buttons">
          <Link className="button button--secondary" to="/khoan-thu">Danh mục khoản thu</Link>
          <Link className="button button--secondary" to="/bang-phi">Lập bảng phí tháng</Link>
          <Link className="button button--primary" to="/thu-phi">Xác nhận thu phí</Link>
        </div>
      </>}
    </ResourceState>
  </section>;
}

export default function Dashboard({ user }) {
  return <div className="page">
    <PageHeading title="Tổng quan" description={`Không gian làm việc · ${roleLabels[user.role]}`}>
      <div className="date-chip"><CalendarDays size={17} /> {formatToday()}</div>
    </PageHeading>
    <section className="welcome-panel">
      <div className="welcome-copy"><h2>Chào mừng, {user.name}</h2>
        <p>{can(user, 'population') ? 'Theo dõi hộ gia đình, nhân khẩu và tình hình cư trú.' : 'Theo dõi khoản phải thu, thanh toán và công nợ theo căn hộ.'}</p>
      </div><Skyline />
    </section>
    {can(user, 'population') && <PopulationOverview />}
    {can(user, 'finance') && <FinanceOverview />}
  </div>;
}
