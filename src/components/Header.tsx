import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  BookOpenCheck,
  Home,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { useDashboard } from '../context/DashboardContext';

/**
 * Hoa văn trống đồng Đông Sơn mờ làm nền trang trí cho header
 */
const BronzeDrumWatermark: React.FC = () => (
  <svg
    aria-hidden="true"
    viewBox="0 0 400 400"
    className="pointer-events-none absolute -right-14 -top-20 h-72 w-72 sm:h-96 sm:w-96 text-white/[0.06] select-none"
    fill="none"
    stroke="currentColor"
  >
    <circle cx="200" cy="200" r="185" strokeWidth="1.5" strokeDasharray="6 6" />
    <circle cx="200" cy="200" r="162" strokeWidth="2" />
    <circle cx="200" cy="200" r="144" strokeWidth="1" strokeDasharray="3 5" />
    <circle cx="200" cy="200" r="118" strokeWidth="2" />
    <circle cx="200" cy="200" r="96" strokeWidth="1" strokeDasharray="8 4" />
    <circle cx="200" cy="200" r="64" strokeWidth="1.5" />
    <circle cx="200" cy="200" r="36" strokeWidth="1.5" />
    {Array.from({ length: 16 }).map((_, idx) => {
      const angle = (idx * 360) / 16;
      const rad = (angle * Math.PI) / 180;
      const x1 = 200 + Math.cos(rad) * 36;
      const y1 = 200 + Math.sin(rad) * 36;
      const x2 = 200 + Math.cos(rad) * 96;
      const y2 = 200 + Math.sin(rad) * 96;
      const x3 = 200 + Math.cos(rad) * 144;
      const y3 = 200 + Math.sin(rad) * 144;
      const x4 = 200 + Math.cos(rad) * 185;
      const y4 = 200 + Math.sin(rad) * 185;
      return (
        <g key={idx}>
          <line x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth="1.5" />
          <line x1={x3} y1={y3} x2={x4} y2={y4} strokeWidth="1" />
        </g>
      );
    })}
    {Array.from({ length: 12 }).map((_, idx) => {
      const angle = (idx * 360) / 12;
      const rad = (angle * Math.PI) / 180;
      const cx = 200 + Math.cos(rad) * 131;
      const cy = 200 + Math.sin(rad) * 131;
      return <circle key={`dot-${idx}`} cx={cx} cy={cy} r="4.5" strokeWidth="1.2" />;
    })}
  </svg>
);

export const Header: React.FC = () => {
  const location = useLocation();
  const { isDemo, refreshing, refresh } = useDashboard();
  const demoQuery = isDemo ? '?demo=1' : '';
  const logoSrc = `${import.meta.env.BASE_URL}logo.jpg`;

  const navItems = [
    { to: `/${demoQuery}`, path: '/', label: 'Trang chủ', icon: Home, subtle: false },
    { to: `/pcgd${demoQuery}`, path: '/pcgd', label: 'PCGD-XMC', icon: BookOpenCheck, subtle: false },
    { to: `/tnbq${demoQuery}`, path: '/tnbq', label: 'Thu nhập BQ', icon: Wallet, subtle: false },
    { to: `/admin${demoQuery}`, path: '/admin', label: 'Quản trị', icon: ShieldCheck, subtle: true },
  ];

  const isActive = (path: string) => {
    if (path === '/') return location.pathname === '/' || location.pathname === '';
    return location.pathname.startsWith(path);
  };

  return (
    <header className="gov-header-bg relative overflow-hidden border-b-[3px] border-[#C8102E] text-white shadow-md">
      <BronzeDrumWatermark />

      <div className="relative mx-auto max-w-7xl px-3.5 pt-3.5 pb-3 sm:px-6 sm:pt-4 sm:pb-3.5">
        {/* Hàng trên: Logo + Tên đơn vị */}
        <div className="flex items-center justify-between gap-3">
          <Link
            to={`/${demoQuery}`}
            className="flex min-w-0 items-center gap-3 focus:outline-none group"
          >
            <div className="h-11 w-11 sm:h-14 sm:w-14 shrink-0 overflow-hidden rounded-full bg-white p-0.5 ring-2 ring-white/30 shadow-sm transition-transform group-hover:scale-[1.02]">
              <img
                src={logoSrc}
                alt="Logo UBND Phường Tân Thuận"
                className="h-full w-full rounded-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[10px] sm:text-xs font-semibold tracking-[0.15em] text-blue-200 uppercase">
                UBND PHƯỜNG TÂN THUẬN
              </p>
              <h1 className="mt-0.5 text-[13px] sm:text-lg lg:text-[21px] font-extrabold tracking-tight text-white uppercase leading-tight line-clamp-2">
                DASHBOARD THEO DÕI PHÒNG VĂN HÓA - XÃ HỘI
              </h1>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => void refresh()}
            disabled={refreshing}
            title="Làm mới số liệu"
            className="inline-flex h-9 w-9 sm:h-9 sm:w-auto sm:px-3 shrink-0 items-center justify-center gap-1.5 rounded-full bg-white/10 text-xs font-medium text-blue-100 ring-1 ring-white/15 transition hover:bg-white/20 hover:text-white disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Làm mới</span>
          </button>
        </div>

        {/* Hàng dưới: Menu dạng pill, cuộn ngang trên mobile */}
        <nav
          aria-label="Điều hướng chính"
          className="mt-3 sm:mt-3.5 -mx-3.5 px-3.5 sm:mx-0 sm:px-0 overflow-x-auto no-scrollbar"
        >
          <div className="flex w-max min-w-full items-center gap-1.5 sm:gap-2">
            {navItems
              .filter((item) => !item.subtle)
              .map((item) => {
                const Icon = item.icon;
                const active = isActive(item.path);
                return (
                  <Link
                    key={item.path}
                    to={item.to}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 sm:px-4 sm:py-2 text-xs sm:text-sm whitespace-nowrap transition-all ${
                      active
                        ? 'bg-white text-[#0B2A5B] font-bold shadow-sm'
                        : 'bg-white/[0.08] text-blue-100 hover:bg-white/15 hover:text-white font-medium'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}

            {/* Đẩy nút Quản trị nhỏ gọn sang bên phải trên màn hình lớn */}
            <div className="flex-1 min-w-2" />

            {navItems
              .filter((item) => item.subtle)
              .map((item) => {
                const Icon = item.icon;
                const active = isActive(item.path);
                return (
                  <Link
                    key={item.path}
                    to={item.to}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5 sm:px-3 sm:py-1.5 text-[11px] sm:text-xs whitespace-nowrap transition-all ${
                      active
                        ? 'bg-white text-[#0B2A5B] font-bold shadow-sm'
                        : 'bg-white/[0.06] text-blue-200/85 hover:bg-white/15 hover:text-white font-medium'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
          </div>
        </nav>
      </div>
    </header>
  );
};
