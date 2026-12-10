import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  LayoutDashboard, Car, Receipt, Fuel, FileText, 
  AlertTriangle, Wrench, Menu, Sun, Moon, Bell,
  Key, X, Navigation, Users
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useThemeStore } from '../store/themeStore';
import { useAuthStore } from '../store/authStore';
import { api } from '../services/api';
import { computeFleetAlarms, type FleetAlarm } from '../utils/alerts';

const MENU_GROUPS = [
  {
    title: 'Filo & Takip',
    items: [
      { path: '/', label: 'Genel Filo', icon: LayoutDashboard },
      { path: '/tracking', label: 'Canlı Takip', icon: Navigation },
      { path: '/vehicles', label: 'Araç Yönetimi', icon: Car },
    ],
  },
  {
    title: 'Operasyon & Evrak',
    items: [
      { path: '/equipment', label: 'Zimmet Yönetimi', icon: Wrench },
      { path: '/documents', label: 'Belge Yönetimi', icon: FileText },
      { path: '/accidents', label: 'Kaza Yönetimi', icon: AlertTriangle },
    ],
  },
  {
    title: 'Finans & Yakıt',
    items: [
      { path: '/expenses', label: 'Masraf Yönetimi', icon: Receipt },
      { path: '/fuel', label: 'Yakıt Yönetimi', icon: Fuel },
    ],
  },
];

export const Layout = ({ children }: { children: React.ReactNode }) => {
  const [isSidebarOpen, setSidebarOpen] = useState(true);
  const [isMobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isUserMenuOpen, setUserMenuOpen] = useState(false);
  const [isAlarmsOpen, setAlarmsOpen] = useState(false);
  const [alarms, setAlarms] = useState<FleetAlarm[]>([]);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const alarmsRef = useRef<HTMLDivElement>(null);
  const mainScrollRef = useRef<HTMLDivElement>(null);
  const { isDark, toggleTheme } = useThemeStore();
  const { user, logout } = useAuthStore();
  const location = useLocation();

  const [greeting, setGreeting] = useState('');
  const [currentDate, setCurrentDate] = useState('');

  useEffect(() => {
    setMobileMenuOpen(false);
    setAlarmsOpen(false);
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
    }
  }, [location.pathname]);

  useEffect(() => {
    const fetchAlarms = async () => {
      try {
        const [vehRes, appRes] = await Promise.all([
          api.get('/vehicles'),
          api.get('/approvals'),
        ]);
        const vehicles = Array.isArray(vehRes.data) ? vehRes.data : [];
        const approvals = Array.isArray(appRes.data) ? appRes.data : [];
        setAlarms(computeFleetAlarms(vehicles, approvals));
      } catch (err) {
        console.error('Alarmlar yüklenemedi:', err);
      }
    };
    fetchAlarms();
  }, [location.pathname]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setUserMenuOpen(false);
      }
      if (alarmsRef.current && !alarmsRef.current.contains(event.target as Node)) {
        setAlarmsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const hour = now.getHours();
      
      let newGreeting = 'İyi Geceler';
      if (hour >= 5 && hour < 12) newGreeting = 'Günaydın';
      else if (hour >= 12 && hour < 18) newGreeting = 'İyi Günler';
      else if (hour >= 18 && hour < 22) newGreeting = 'İyi Akşamlar';
      
      setGreeting(newGreeting);

      const options: Intl.DateTimeFormatOptions = { 
        day: 'numeric', 
        month: 'long', 
        year: 'numeric', 
        weekday: 'long' 
      };
      setCurrentDate(now.toLocaleDateString('tr-TR', options));
    };

    updateTime();
    const interval = setInterval(updateTime, 60000);
    return () => clearInterval(interval);
  }, []);

  const visibleGroups = user?.role === 'admin'
    ? [
        ...MENU_GROUPS,
        {
          title: 'Sistem & Yetki',
          items: [{ path: '/users', label: 'Kullanıcı Yönetimi', icon: Users }],
        },
      ]
    : MENU_GROUPS;

  const isTrackingPage = location.pathname === '/tracking';

  return (
    <div className="flex h-[100dvh] bg-background overflow-hidden text-foreground print:block print:h-auto print:overflow-visible print:bg-white print:text-slate-900">
      {/* Desktop Sidebar */}
      <motion.aside
        initial={false}
        animate={{ width: isSidebarOpen ? 280 : 80 }}
        transition={{ duration: 0.3, ease: 'easeInOut' }}
        className="hidden lg:flex bg-card border-r border-border h-full flex-col relative z-20 print:hidden shrink-0"
      >
        <div className="h-20 flex items-center justify-center border-b border-border px-4">
          <AnimatePresence mode="wait">
            {isSidebarOpen ? (
              <motion.div
                key="logo-full"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex items-center gap-3 w-full"
              >
                <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center flex-shrink-0">
                  <Car className="text-primary-foreground w-6 h-6" />
                </div>
                <span className="text-2xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-primary to-orange-400">Güraks Filo</span>
              </motion.div>
            ) : (
              <motion.div
                key="logo-icon"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex items-center justify-center w-full"
              >
                <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center">
                  <Car className="text-primary-foreground w-6 h-6" />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <nav className="flex-1 overflow-y-auto py-4 px-3 flex flex-col gap-4 scrollbar-hide">
          {visibleGroups.map((group, groupIdx) => (
            <div key={group.title} className="flex flex-col gap-1">
              {isSidebarOpen ? (
                <div className="px-3 pb-1 text-[10px] font-black uppercase tracking-wider text-foreground/45 whitespace-nowrap">
                  {group.title}
                </div>
              ) : (
                groupIdx > 0 && <div className="mx-2 my-1 border-t border-border/70" />
              )}
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = location.pathname === item.path;

                return (
                  <Link key={item.path} to={item.path}>
                    <motion.div
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      title={!isSidebarOpen ? item.label : undefined}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors cursor-pointer relative overflow-hidden ${
                        isActive ? 'text-primary' : 'text-foreground/70 hover:text-foreground hover:bg-accent'
                      }`}
                    >
                      {isActive && (
                        <motion.div
                          layoutId="activeTab"
                          className="absolute inset-0 bg-primary/10 rounded-xl border border-primary/20"
                          transition={{ type: "spring", stiffness: 300, damping: 30 }}
                        />
                      )}
                      <Icon className="w-5 h-5 z-10 flex-shrink-0" />
                      <AnimatePresence mode="wait">
                        {isSidebarOpen && (
                          <motion.span
                            initial={{ opacity: 0, width: 0 }}
                            animate={{ opacity: 1, width: 'auto' }}
                            exit={{ opacity: 0, width: 0 }}
                            className="text-sm font-semibold whitespace-nowrap z-10"
                          >
                            {item.label}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </motion.div>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
      </motion.aside>

      {/* Mobile Drawer Sidebar */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <div className="lg:hidden fixed inset-0 z-[1200] flex print:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-background/80 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="relative z-10 w-72 max-w-[85vw] bg-card border-r border-border h-full flex flex-col shadow-2xl"
            >
              <div className="h-16 flex items-center justify-between border-b border-border px-4">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-primary flex items-center justify-center flex-shrink-0">
                    <Car className="text-primary-foreground w-5 h-5" />
                  </div>
                  <span className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-primary to-orange-400">Güraks Filo</span>
                </div>
                <button
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Menüyü Kapat"
                  className="p-2 rounded-xl bg-accent text-foreground/70 hover:text-foreground transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <nav className="flex-1 overflow-y-auto py-4 px-3 flex flex-col gap-4">
                {visibleGroups.map((group) => (
                  <div key={group.title} className="flex flex-col gap-1">
                    <div className="px-3 pb-1 text-[10px] font-black uppercase tracking-wider text-foreground/45">
                      {group.title}
                    </div>
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const isActive = location.pathname === item.path;

                      return (
                        <Link
                          key={item.path}
                          to={item.path}
                          onClick={() => setMobileMenuOpen(false)}
                          className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-colors font-semibold text-sm ${
                            isActive
                              ? 'bg-primary/10 text-primary border border-primary/20'
                              : 'text-foreground/70 hover:text-foreground hover:bg-accent'
                          }`}
                        >
                          <Icon className="w-5 h-5 flex-shrink-0" />
                          <span>{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                ))}
              </nav>

              <div className="p-3 border-t border-border">
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    logout();
                  }}
                  className="w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-bold text-red-500 hover:bg-red-500/10 transition-colors"
                >
                  <Key className="w-4 h-4" />
                  Çıkış Yap
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden relative print:block print:overflow-visible print:w-full">
        {/* Topbar */}
        <header className="h-16 sm:h-20 bg-background/80 backdrop-blur-lg border-b border-border flex items-center justify-between px-3 sm:px-6 z-[600] print:hidden shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Menüyü Aç"
              className="lg:hidden p-2 sm:p-2.5 rounded-xl bg-accent text-foreground/80 hover:text-foreground transition-all active:scale-95 shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              onClick={() => setSidebarOpen(!isSidebarOpen)}
              aria-label="Kenar Çubuğunu Daralt"
              className="hidden lg:flex p-2.5 rounded-xl bg-accent text-foreground/80 hover:text-foreground transition-all hover:scale-105 active:scale-95 shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex sm:hidden items-center gap-2 min-w-0">
              <span className="text-base font-black bg-clip-text text-transparent bg-gradient-to-r from-primary to-orange-400 truncate">
                Güraks Filo
              </span>
            </div>
            <div className="hidden sm:flex flex-col ml-2">
              <span className="text-sm font-extrabold text-foreground/90">
                {greeting}, <span className="text-primary">{user?.name || 'Yönetici'}</span> 👋
              </span>
              <span className="text-xs font-semibold text-foreground/50">{currentDate}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-4 shrink-0">
            <button
              onClick={toggleTheme}
              className="p-2 sm:p-2.5 rounded-xl bg-accent text-foreground/80 hover:text-foreground transition-all hover:scale-105 active:scale-95"
            >
              {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
            <div ref={alarmsRef} className="relative">
              <button
                type="button"
                onClick={() => setAlarmsOpen((prev) => !prev)}
                aria-label="Yaklaşan Alarmlar"
                className="p-2 sm:p-2.5 rounded-xl bg-accent text-foreground/80 hover:text-foreground transition-all hover:scale-105 active:scale-95 relative"
              >
                <Bell className="w-5 h-5" />
                {alarms.length > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-primary text-primary-foreground text-[10px] font-black rounded-full flex items-center justify-center border-2 border-background">
                    {alarms.length}
                  </span>
                )}
              </button>

              {isAlarmsOpen && (
                <div className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-16 sm:top-full sm:mt-2 sm:w-96 bg-card border border-border rounded-2xl shadow-2xl z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-border bg-accent/30 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-orange-500" />
                      <span className="text-sm font-black">Yaklaşan Alarmlar ({alarms.length})</span>
                    </div>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-border">
                    {alarms.length > 0 ? (
                      alarms.map((al) => (
                        <div key={al.id} className="px-4 py-3 hover:bg-accent/20 transition-colors">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className={`text-[10px] font-black px-2 py-0.5 rounded-md ${
                              al.severity === 'critical'
                                ? 'bg-red-500/15 text-red-500'
                                : al.severity === 'warning'
                                ? 'bg-orange-500/15 text-orange-500'
                                : 'bg-blue-500/15 text-blue-500'
                            }`}>
                              {al.category}
                            </span>
                          </div>
                          <p className="text-xs font-bold text-foreground">{al.title}</p>
                          <p className="text-[11px] text-foreground/60 mt-0.5">{al.detail}</p>
                        </div>
                      ))
                    ) : (
                      <p className="p-6 text-center text-xs font-bold text-foreground/50">Yaklaşan alarm bulunmuyor.</p>
                    )}
                  </div>
                </div>
              )}
            </div>
            <div className="hidden sm:block h-8 w-px bg-border mx-1"></div>
            <div ref={userMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setUserMenuOpen((prev) => !prev)}
                className="flex items-center gap-3 cursor-pointer hover:bg-accent p-1.5 sm:p-2 rounded-xl transition-all"
              >
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold shadow-inner text-sm sm:text-base">
                  {user?.initials || 'AD'}
                </div>
                <div className="hidden md:block text-left">
                  <p className="text-sm font-bold leading-tight">{user?.name || 'Kullanıcı'}</p>
                  <p className="text-xs text-foreground/60 font-medium">{user?.roleLabel || (user?.role === 'admin' ? 'Tam Yetkili' : 'Araç Sorumlusu')}</p>
                </div>
              </button>
              
              {isUserMenuOpen && (
                <div className="absolute top-full right-0 mt-2 w-48 bg-card border border-border rounded-xl shadow-xl z-50 overflow-hidden">
                  <button 
                    onClick={() => {
                      setUserMenuOpen(false);
                      logout();
                    }}
                    className="w-full text-left px-4 py-3 text-sm font-medium text-red-500 hover:bg-red-500/10 transition-colors flex items-center gap-2"
                  >
                    <Key className="w-4 h-4" />
                    Çıkış Yap
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <div
          ref={mainScrollRef}
          className={`flex-1 overflow-x-hidden bg-background/50 relative print:overflow-visible print:p-0 print:bg-white ${
            isTrackingPage ? 'p-2 sm:p-3 flex flex-col overflow-hidden' : 'p-3 sm:p-6 overflow-y-auto'
          }`}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className={`${isTrackingPage ? 'flex-1 flex flex-col min-h-0' : 'min-h-full'} print:min-h-0`}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
};
