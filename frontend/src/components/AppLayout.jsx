import { useEffect, useRef } from 'react';
import { Banknote, Building2, CalendarDays, ChartNoAxesCombined, ContactRound, KeyRound, LayoutDashboard, List, LogOut, MapPin, Menu, Users, UserRoundCog, X } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import Brand from './Brand.jsx';
import { roleLabels, routeAccess } from '../services/permissions.js';
import { useMock } from '../services/index.js';

const mainLinks = [
  { path: '/', label: 'Tổng quan', Icon: LayoutDashboard },
  { path: '/ho-gia-dinh', label: 'Hộ gia đình', Icon: Building2 },
  { path: '/nhan-khau', label: 'Nhân khẩu', Icon: Users },
  { path: '/tam-tru-tam-vang', label: 'Tạm trú/Tạm vắng', Icon: MapPin },
];
const reportLink = { path: '/bao-cao', label: 'Báo cáo thống kê', Icon: ChartNoAxesCombined };
const passwordLink = { path: '/doi-mat-khau', label: 'Đổi mật khẩu', Icon: KeyRound };
const accountLink = { path: '/tai-khoan', label: 'Thông tin tài khoản', Icon: ContactRound };
const manageAccountsLink = { path: '/quan-ly-tai-khoan', label: 'Quản lý tài khoản', Icon: UserRoundCog };
const feeLinks = [
  { path: '/khoan-thu', label: 'Danh mục khoản thu', Icon: List },
  { path: '/bang-phi', label: 'Bảng phí tháng', Icon: CalendarDays },
  { path: '/thu-phi', label: 'Xác nhận thu phí', Icon: Banknote },
];

function NavigationLink({ link: { path, label, Icon }, onClick }) {
  return (
    <NavLink to={path} end={path === '/'} onClick={onClick} className="nav-link">
      <Icon size={19} /><span>{label}</span>
    </NavLink>
  );
}

const groups = [
  { label: 'QUẢN LÝ', links: mainLinks },
  { label: 'THU PHÍ', links: feeLinks },
  { label: 'BÁO CÁO', links: [reportLink] },
  { label: 'TÀI KHOẢN', links: [accountLink, passwordLink, ...(!useMock ? [manageAccountsLink] : [])] },
];

function Sidebar({ user, onLogout, onNavigate, mobile = false }) {
  return (
    <div className="sidebar-content">
      <div className="sidebar-brand">
        <Brand />
        {mobile && <button className="icon-button sidebar-close" onClick={onNavigate} aria-label="Đóng menu"><X size={22} /></button>}
      </div>
      <nav aria-label="Điều hướng chính">
        {groups.map((group) => {
          const links = group.links.filter((link) => routeAccess(user, link.path) === 'allowed');
          return links.length > 0 && <div key={group.label} className="navigation-group">
            <div className="nav-label">{group.label}</div>
            {links.map((link) => <NavigationLink key={link.path} link={link} onClick={onNavigate} />)}
          </div>;
        })}
      </nav>
      <div className="sidebar-bottom">
        <p className="sidebar-session">{user.name}<small>{roleLabels[user.role] || 'Vai trò chưa hợp lệ'}</small></p>
        <button className="nav-link logout" onClick={onLogout}><LogOut size={19} /> Đăng xuất</button>
      </div>
    </div>
  );
}

export default function AppLayout({ user, onLogout }) {
  const { pathname } = useLocation();
  const menu = useRef(null);
  const current = groups.flatMap((group) => group.links).find((item) => item.path === pathname);
  const closeMenu = () => menu.current?.close();

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 861px)');
    const closeOnDesktop = (event) => { if (event.matches) menu.current?.close(); };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Chuyển đến nội dung</a>
      <aside className="sidebar"><Sidebar user={user} onLogout={onLogout} /></aside>
      <dialog className="mobile-menu" ref={menu} aria-label="Menu quản trị">
        <Sidebar user={user} onLogout={onLogout} onNavigate={closeMenu} mobile />
      </dialog>
      <div className="app-body">
        <header className="topbar">
          <div className="topbar-location">
            <button className="icon-button menu-trigger" onClick={() => menu.current.showModal()} aria-label="Mở menu">
              <Menu size={23} />
            </button>
            <span>Cổng quản trị</span><span className="breadcrumb-divider">/</span><strong>{current?.label}</strong>
          </div>
          <Link className="user-profile" to="/tai-khoan" aria-label={`Tài khoản ${user.name}, ${roleLabels[user.role] || 'Vai trò chưa hợp lệ'}`}>
            <div className="avatar" aria-hidden="true">{user.name.slice(0, 1)}</div>
            <div><strong>{user.name}</strong><span>{user.username} · {roleLabels[user.role] || 'Vai trò chưa hợp lệ'}</span></div>
          </Link>
        </header>
        <main className="content" id="main-content" tabIndex={-1}><Outlet /></main>
      </div>
    </div>
  );
}
