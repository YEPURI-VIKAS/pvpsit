import { useState, useEffect, useRef } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  DoorOpen,
  Wrench,
  Monitor,
  CalendarClock,
  LogOut,
  Bell,
  Search,
  UserCircle,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api, checkAndReleaseFacilities } from '../lib/api';

const Sidebar = ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) => {
  const { signOut } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await signOut();
    navigate('/login');
  };

  const navItems = [
    { name: 'Dashboard', path: '/', icon: LayoutDashboard },
    { name: 'Facilities', path: '/facilities', icon: DoorOpen },
    { name: 'Maintenance', path: '/maintenance', icon: Wrench },
    { name: 'Assets', path: '/assets', icon: Monitor },
    { name: 'Bookings', path: '/bookings', icon: CalendarClock },
  ];

  return (
    <aside
      className={`flex flex-col w-60 bg-white border-r border-[#111827]/[0.08] text-[#111827] h-screen fixed left-0 top-0 z-40 transition-transform duration-200 md:translate-x-0 ${
        isOpen ? 'translate-x-0' : '-translate-x-full'
      }`}
    >
      <div className="h-14 px-4 flex items-center justify-between border-b border-[#111827]/[0.08] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-[6px] border border-[#111827]/[0.08] bg-[#f5f7fa] flex items-center justify-center p-0.5 overflow-hidden shrink-0">
            <img
              src={`${import.meta.env.BASE_URL}college-logo.png`}
              alt="PVPSIT Logo"
              className="w-full h-full object-contain"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
                if (e.currentTarget.nextElementSibling) {
                  (e.currentTarget.nextElementSibling as HTMLElement).style.display = 'block';
                }
              }}
            />
            <DoorOpen size={16} strokeWidth={1.5} className="text-[#111827]" style={{ display: 'none' }} />
          </div>
          <div className="min-w-0">
            <span className="text-[16px] font-semibold text-[#111827] leading-none block truncate">
              PVPSIT
            </span>
            <span className="text-[12px] text-[#6b7487] leading-4 block truncate">
              Facility Manager
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation"
          className="w-8 h-8 flex items-center justify-center rounded-[8px] text-[#6b7487] hover:bg-[#eceff4] hover:text-[#111827] md:hidden cursor-pointer"
        >
          <X size={16} strokeWidth={1.5} />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 overflow-y-auto">
        <p className="px-2.5 mb-2 text-[12px] font-medium text-[#6b7487]">Operations</p>
        <div className="space-y-1">
          {navItems.map((item) => (
            <NavLink
              key={item.name}
              to={item.path}
              end={item.path === '/'}
              onClick={onClose}
              className={({ isActive }) =>
                `h-9 px-2.5 rounded-[8px] flex items-center gap-2.5 text-[14px] transition-[background-color,color] duration-150 ${
                  isActive
                    ? 'bg-[#eceff4] text-[#111827] font-medium'
                    : 'text-[#4b5565] font-normal hover:bg-[#f5f7fa] hover:text-[#111827]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span className="w-5 flex items-center justify-center shrink-0">
                    <item.icon
                      size={16}
                      strokeWidth={1.5}
                      className={isActive ? 'text-[#111827]' : 'text-[#6b7487]'}
                    />
                  </span>
                  <span className="truncate">{item.name}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>

      <div className="p-3 border-t border-[#111827]/[0.08]">
        <button
          type="button"
          onClick={handleLogout}
          className="h-9 px-2.5 w-full rounded-[8px] flex items-center gap-2.5 text-[14px] text-[#4b5565] hover:text-[#111827] hover:bg-[#f5f7fa] transition-[background-color,color] duration-150 cursor-pointer"
        >
          <span className="w-5 flex items-center justify-center shrink-0">
            <LogOut size={16} strokeWidth={1.5} className="text-[#6b7487]" />
          </span>
          <span>Sign out</span>
        </button>
      </div>
    </aside>
  );
};

interface NotificationItem {
  id: number;
  title: string;
  desc: string;
  time: string;
  unread: boolean;
}

const Header = ({ onMenuClick }: { onMenuClick: () => void }) => {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState<{ title: string; desc: string } | null>(null);

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const addNotifRef = useRef<(title: string, desc: string) => void>(() => {});

  const [showResults, setShowResults] = useState(false);
  const [dbData, setDbData] = useState<{
    facilities: any[];
    assets: any[];
    tickets: any[];
  }>({ facilities: [], assets: [], tickets: [] });

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.search-container')) setShowResults(false);
      if (!target.closest('.notification-container')) setShowNotifications(false);
      if (!target.closest('.profile-container')) setShowProfileMenu(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const fetchSearchData = async () => {
    try {
      const [facRes, assetRes, ticketRes] = await Promise.all([
        api.get<any[]>('/facilities'),
        api.get<any[]>('/assets'),
        api.get<any[]>('/tickets'),
      ]);
      setDbData({
        facilities: facRes || [],
        assets: assetRes || [],
        tickets: ticketRes || [],
      });
    } catch (e) {
      console.error('Error fetching global search data:', e);
    }
  };

  const handleResultClick = (path: string) => {
    setShowResults(false);
    setSearchQuery('');
    navigate(path);
  };

  const query = searchQuery.toLowerCase().trim();
  const filteredData = {
    facilities: dbData.facilities.filter(
      (f) =>
        f.name.toLowerCase().includes(query) ||
        f.id.toLowerCase().includes(query) ||
        f.type.toLowerCase().includes(query)
    ),
    assets: dbData.assets.filter(
      (a) =>
        a.name.toLowerCase().includes(query) ||
        a.id.toLowerCase().includes(query) ||
        a.category.toLowerCase().includes(query) ||
        a.location.toLowerCase().includes(query)
    ),
    tickets: dbData.tickets.filter(
      (t) =>
        t.title.toLowerCase().includes(query) ||
        t.id.toLowerCase().includes(query) ||
        t.location.toLowerCase().includes(query)
    ),
  };

  const notificationKey = `pvpsit_notifications_${user?.email}_${user?.user_metadata?.role || 'guest'}`;

  const saveNotifs = (notifs: NotificationItem[]) => {
    localStorage.setItem(notificationKey, JSON.stringify(notifs));
    localStorage.setItem('pvpsit_notifications', JSON.stringify(notifs));
    window.dispatchEvent(new Event('pvpsit_notifications_updated'));
  };

  useEffect(() => {
    addNotifRef.current = (title: string, desc: string) => {
      const existing: NotificationItem[] = JSON.parse(localStorage.getItem(notificationKey) || '[]');
      const isDup = existing.slice(0, 10).some((n) => n.title === title && n.desc === desc);
      if (isDup) return;
      const newNotif: NotificationItem = { id: Date.now(), title, desc, time: 'Just now', unread: true };
      const newNotifs = [newNotif, ...existing];
      localStorage.setItem(notificationKey, JSON.stringify(newNotifs));
      localStorage.setItem('pvpsit_notifications', JSON.stringify(newNotifs));
      window.dispatchEvent(new Event('pvpsit_notifications_updated'));
      setNotifications(newNotifs);
      setToast({ title, desc });
      setTimeout(() => setToast(null), 4000);
    };
  });

  useEffect(() => {
    const saved = localStorage.getItem(notificationKey);
    try {
      setNotifications(saved ? JSON.parse(saved) : []);
    } catch {
      setNotifications([]);
    }
  }, [notificationKey]);

  useEffect(() => {
    const handleSync = () => {
      const saved = localStorage.getItem(notificationKey);
      if (saved) {
        try {
          setNotifications(JSON.parse(saved));
        } catch {}
      }
    };
    window.addEventListener('pvpsit_notifications_updated', handleSync);

    const handleToast = (e: any) => {
      if (e.detail && e.detail.title) {
        addNotifRef.current(e.detail.title, e.detail.desc);
      }
    };
    window.addEventListener('pvpsit_show_toast', handleToast);

    return () => {
      window.removeEventListener('pvpsit_notifications_updated', handleSync);
      window.removeEventListener('pvpsit_show_toast', handleToast);
    };
  }, [notificationKey]);

  useEffect(() => {
    const isAdminUser = user?.user_metadata?.role === 'Admin';
    if (!isAdminUser) return;

    let knownPendingIds = new Set<string | number>();
    let isFirst = true;

    const checkNewBookings = async () => {
      try {
        const bookings = await api.get<any[]>('/bookings');
        const pending = bookings.filter((b) => b.status === 'Pending');

        if (!isFirst) {
          pending.forEach((b) => {
            if (!knownPendingIds.has(b.id)) {
              addNotifRef.current(
                'New booking request',
                `A booking request was submitted for ${b.location}`
              );
            }
          });
        }

        knownPendingIds = new Set(pending.map((b) => b.id));
        isFirst = false;
      } catch {}
    };

    checkNewBookings();
    const iv = setInterval(checkNewBookings, 15000);
    return () => clearInterval(iv);
  }, [user?.user_metadata?.role]);

  const handleMarkAllAsRead = () => {
    const updated = notifications.map((n) => ({ ...n, unread: false }));
    setNotifications(updated);
    saveNotifs(updated);
  };

  const handleNotificationClick = (id: number) => {
    const clicked = notifications.find((n) => n.id === id);
    const updated = notifications.map((n) => (n.id === id ? { ...n, unread: false } : n));
    setNotifications(updated);
    saveNotifs(updated);
    setShowNotifications(false);
    if (clicked) {
      const t = clicked.title.toLowerCase();
      if (t.includes('booking') || t.includes('booked') || t.includes('approval') || t.includes('approved') || t.includes('confirmed') || t.includes('rejected')) {
        navigate('/bookings');
      } else if (t.includes('maintenance') || t.includes('ticket') || t.includes('repaired')) {
        navigate('/maintenance');
      } else if (t.includes('asset') || t.includes('inventory') || t.includes('removed') || t.includes('deleted')) {
        navigate('/assets');
      } else if (t.includes('facility') || t.includes('classroom')) {
        navigate('/facilities');
      }
    }
  };

  const handleToastClick = () => {
    if (!toast) return;
    const t = toast.title.toLowerCase();
    setToast(null);
    if (t.includes('booking') || t.includes('booked') || t.includes('approval') || t.includes('approved') || t.includes('confirmed') || t.includes('rejected')) {
      navigate('/bookings');
    } else if (t.includes('maintenance') || t.includes('ticket') || t.includes('repaired') || t.includes('status updated')) {
      navigate('/maintenance');
    } else if (t.includes('asset') || t.includes('inventory') || t.includes('removed') || t.includes('deleted')) {
      navigate('/assets');
    } else if (t.includes('facility') || t.includes('classroom')) {
      navigate('/facilities');
    }
  };

  const displayName = user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Admin User';
  const role = user?.user_metadata?.role || 'Faculty / Staff';
  const unreadCount = notifications.filter((n) => n.unread).length;

  return (
    <>
      {toast && (
        <div
          onClick={handleToastClick}
          className="fixed bottom-6 left-4 right-4 md:left-auto md:bottom-auto md:top-16 md:right-6 surface-floating px-4 py-3.5 rounded-[12px] flex items-start gap-3 z-[100] md:max-w-sm cursor-pointer animate-menu-enter"
        >
          <span className="w-2 h-2 bg-[#111827] rounded-full mt-1.5 shrink-0" />
          <div className="flex-1 min-w-0">
            <h4 className="font-medium text-[14px] text-[#111827] leading-5">{toast.title}</h4>
            <p className="text-[13px] text-[#4b5565] mt-0.5 leading-5">{toast.desc}</p>
          </div>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={(e) => {
              e.stopPropagation();
              setToast(null);
            }}
            className="w-6 h-6 flex items-center justify-center text-[#6b7487] hover:text-[#111827] rounded-[6px] hover:bg-[#eceff4] shrink-0 cursor-pointer"
          >
            <X size={14} strokeWidth={1.5} />
          </button>
        </div>
      )}

      <header className="h-14 bg-white border-b border-[#111827]/[0.08] flex items-center justify-between px-4 md:px-8 sticky top-0 z-10">
        <div className="flex items-center gap-2 flex-1 max-w-md mr-4 relative search-container">
          <button
            type="button"
            onClick={onMenuClick}
            aria-label="Open navigation"
            className="w-9 h-9 -ml-1 flex items-center justify-center rounded-[8px] text-[#4b5565] hover:bg-[#eceff4] md:hidden shrink-0 cursor-pointer"
          >
            <Menu size={18} strokeWidth={1.5} />
          </button>

          <div className="flex-1 relative">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6b7487] pointer-events-none"
              size={16}
              strokeWidth={1.5}
            />
            <input
              type="text"
              placeholder="Search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setShowResults(true);
              }}
              onFocus={() => {
                fetchSearchData();
                setShowResults(true);
              }}
              className="w-full h-9 bg-[#f5f7fa] border border-[#111827]/[0.08] focus:bg-white focus:border-[#111827] focus:ring-2 focus:ring-[#111827]/15 rounded-[8px] pl-9 pr-3 text-[14px] text-[#111827] placeholder-[#6b7487] transition-[background-color,border-color,box-shadow] duration-150 outline-none"
            />
          </div>

          {showResults && searchQuery.trim() !== '' && (
            <div className="absolute left-0 right-0 top-11 surface-floating rounded-[12px] overflow-hidden z-50 animate-menu-enter max-h-[400px] overflow-y-auto">
              {filteredData.facilities.length > 0 && (
                <div className="p-2">
                  <div className="px-2.5 py-1.5 text-[12px] font-medium text-[#6b7487]">Facilities</div>
                  {filteredData.facilities.map((facility) => (
                    <div
                      key={facility.id}
                      onClick={() => handleResultClick('/facilities')}
                      className="flex items-center justify-between px-2.5 py-2 hover:bg-[#f5f7fa] rounded-[8px] cursor-pointer transition-colors duration-150"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-7 h-7 rounded-[6px] bg-[#eceff4] flex items-center justify-center text-[#4b5565] shrink-0">
                          <DoorOpen size={16} strokeWidth={1.5} />
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-[14px] text-[#111827] truncate">{facility.name}</p>
                          <p className="text-[12px] text-[#6b7487] font-mono tabular-nums">
                            {facility.id} Â· {facility.type}
                          </p>
                        </div>
                      </div>
                      <span className="text-[12px] font-medium text-[#4b5565] bg-[#eceff4] px-2 py-0.5 rounded-[6px] shrink-0">
                        {facility.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {filteredData.assets.length > 0 && (
                <div className="p-2 border-t border-[#111827]/[0.08]">
                  <div className="px-2.5 py-1.5 text-[12px] font-medium text-[#6b7487]">Assets</div>
                  {filteredData.assets.map((asset) => (
                    <div
                      key={asset.id}
                      onClick={() => handleResultClick('/assets')}
                      className="flex items-center justify-between px-2.5 py-2 hover:bg-[#f5f7fa] rounded-[8px] cursor-pointer transition-colors duration-150"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-7 h-7 rounded-[6px] bg-[#eceff4] flex items-center justify-center text-[#4b5565] shrink-0">
                          <Monitor size={16} strokeWidth={1.5} />
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-[14px] text-[#111827] truncate">{asset.name}</p>
                          <p className="text-[12px] text-[#6b7487] font-mono tabular-nums truncate">
                            {asset.id} Â· {asset.location}
                          </p>
                        </div>
                      </div>
                      <span className="text-[12px] font-medium text-[#4b5565] bg-[#eceff4] px-2 py-0.5 rounded-[6px] shrink-0">
                        {asset.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {filteredData.tickets.length > 0 && (
                <div className="p-2 border-t border-[#111827]/[0.08]">
                  <div className="px-2.5 py-1.5 text-[12px] font-medium text-[#6b7487]">
                    Maintenance tickets
                  </div>
                  {filteredData.tickets.map((ticket) => (
                    <div
                      key={ticket.id}
                      onClick={() => handleResultClick('/maintenance')}
                      className="flex items-center justify-between px-2.5 py-2 hover:bg-[#f5f7fa] rounded-[8px] cursor-pointer transition-colors duration-150"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-7 h-7 rounded-[6px] bg-[#eceff4] flex items-center justify-center text-[#4b5565] shrink-0">
                          <Wrench size={16} strokeWidth={1.5} />
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-[14px] text-[#111827] truncate">{ticket.title}</p>
                          <p className="text-[12px] text-[#6b7487] font-mono tabular-nums truncate">
                            {ticket.id} Â· {ticket.location}
                          </p>
                        </div>
                      </div>
                      <span className="text-[12px] font-medium text-[#4b5565] bg-[#eceff4] px-2 py-0.5 rounded-[6px] shrink-0">
                        {ticket.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {filteredData.facilities.length === 0 &&
                filteredData.assets.length === 0 &&
                filteredData.tickets.length === 0 && (
                  <div className="p-6 text-center text-[#6b7487] text-[13px]">
                    No results for "{searchQuery}"
                  </div>
                )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative notification-container">
            <button
              type="button"
              onClick={() => setShowNotifications(!showNotifications)}
              aria-label="Notifications"
              className={`relative w-9 h-9 flex items-center justify-center rounded-[8px] transition-colors duration-150 cursor-pointer ${
                showNotifications
                  ? 'bg-[#eceff4] text-[#111827]'
                  : 'text-[#4b5565] hover:text-[#111827] hover:bg-[#f5f7fa]'
              }`}
            >
              <Bell size={16} strokeWidth={1.5} />
              {unreadCount > 0 && (
                <span className="absolute top-2 right-2 w-1.5 h-1.5 bg-[#dc2626] rounded-full" />
              )}
            </button>

            {showNotifications && (
              <div className="absolute right-0 mt-2 w-80 surface-floating rounded-[12px] overflow-hidden animate-menu-enter z-50">
                <div className="px-4 py-3 border-b border-[#111827]/[0.08] flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <h3 className="font-medium text-[14px] text-[#111827]">Notifications</h3>
                    {unreadCount > 0 && (
                      <span className="font-mono text-[12px] text-[#111827] tabular-nums">
                        {unreadCount} unread
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleMarkAllAsRead}
                    className="text-[12px] text-[#111827] hover:underline font-medium disabled:opacity-40 cursor-pointer"
                    disabled={notifications.length === 0}
                  >
                    Mark all read
                  </button>
                </div>

                <div className="max-h-[320px] overflow-y-auto">
                  {notifications.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-10 px-6 text-center">
                      <Bell size={18} strokeWidth={1.5} className="text-[#6b7487] mb-2" />
                      <p className="text-[14px] font-medium text-[#111827]">No unread notifications</p>
                      <p className="text-[12px] text-[#6b7487] mt-1">
                        Booking and ticket updates appear here.
                      </p>
                    </div>
                  ) : (
                    notifications.slice(0, 5).map((notification) => (
                      <div
                        key={notification.id}
                        onClick={() => handleNotificationClick(notification.id)}
                        className={`px-4 py-3 border-b border-[#111827]/[0.06] hover:bg-[#f5f7fa] transition-colors duration-150 cursor-pointer ${
                          notification.unread ? 'bg-[#111827]/[0.03]' : ''
                        }`}
                      >
                        <div className="flex justify-between items-start gap-2">
                          <h4
                            className={`text-[13px] leading-5 ${
                              notification.unread
                                ? 'font-medium text-[#111827]'
                                : 'font-normal text-[#4b5565]'
                            }`}
                          >
                            {notification.title}
                          </h4>
                          {notification.unread && (
                            <span className="w-1.5 h-1.5 bg-[#111827] rounded-full mt-2 shrink-0" />
                          )}
                        </div>
                        <p className="text-[12px] text-[#6b7487] line-clamp-2 leading-4 mt-0.5">
                          {notification.desc}
                        </p>
                        <span className="font-mono text-[11px] text-[#6b7487] mt-1.5 block tabular-nums">
                          {notification.time}
                        </span>
                      </div>
                    ))
                  )}
                </div>

                <div className="px-4 py-2.5 border-t border-[#111827]/[0.08] bg-[#f5f7fa]/60 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setShowNotifications(false);
                      navigate('/notifications');
                    }}
                    className="text-[13px] font-medium text-[#111827] hover:text-[#27272a] transition-colors duration-150 cursor-pointer"
                  >
                    View all notifications
                    {notifications.length > 5 && (
                      <span className="ml-1 font-mono text-[12px] text-[#6b7487] tabular-nums">
                        ({notifications.length - 5})
                      </span>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="h-5 w-px bg-[#111827]/[0.08]" />

          <div className="relative profile-container">
            <button
              type="button"
              onClick={() => setShowProfileMenu(!showProfileMenu)}
              className="h-9 px-2 rounded-[8px] flex items-center gap-2 text-[#111827] hover:bg-[#f5f7fa] transition-colors duration-150 cursor-pointer"
            >
              {user?.user_metadata?.avatar_url ? (
                <img
                  src={user.user_metadata.avatar_url}
                  alt="Profile"
                  className="w-7 h-7 rounded-[6px] object-cover border border-[#111827]/[0.08]"
                />
              ) : (
                <UserCircle size={20} strokeWidth={1.5} className="text-[#4b5565]" />
              )}
              <div className="text-left hidden md:block">
                <p className="text-[13px] font-medium leading-none text-[#111827]">{displayName}</p>
                <p className="text-[12px] text-[#6b7487] leading-none mt-1">{role}</p>
              </div>
            </button>

            {showProfileMenu && (
              <div className="absolute right-0 mt-2 w-48 surface-floating rounded-[12px] overflow-hidden animate-menu-enter z-50">
                <div className="p-1.5 space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setShowProfileMenu(false);
                      navigate('/bookings');
                    }}
                    className="w-full text-left px-3 py-2 text-[13px] text-[#111827] hover:bg-[#f5f7fa] rounded-[8px] transition-colors duration-150 cursor-pointer"
                  >
                    My bookings
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowProfileMenu(false);
                      navigate('/profile');
                    }}
                    className="w-full text-left px-3 py-2 text-[13px] text-[#111827] hover:bg-[#f5f7fa] rounded-[8px] transition-colors duration-150 cursor-pointer"
                  >
                    Profile settings
                  </button>
                  {user?.user_metadata?.role === 'Admin' && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowProfileMenu(false);
                        navigate('/users');
                      }}
                      className="w-full text-left px-3 py-2 text-[13px] text-[#111827] hover:bg-[#f5f7fa] rounded-[8px] transition-colors duration-150 cursor-pointer"
                    >
                      User management
                    </button>
                  )}
                  <div className="my-1 border-t border-[#111827]/[0.08]" />
                  <button
                    type="button"
                    onClick={async () => {
                      setShowProfileMenu(false);
                      await signOut();
                      navigate('/login');
                    }}
                    className="w-full text-left px-3 py-2 text-[13px] text-[#dc2626] hover:bg-[#dc2626]/[0.06] rounded-[8px] transition-colors duration-150 cursor-pointer"
                  >
                    Sign out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>
    </>
  );
};

const Layout = () => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  useEffect(() => {
    checkAndReleaseFacilities();
    const interval = setInterval(() => {
      checkAndReleaseFacilities();
    }, 60000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="min-h-screen bg-[#f5f7fa] flex">
      {isSidebarOpen && (
        <div
          onClick={() => setIsSidebarOpen(false)}
          className="fixed inset-0 bg-[#111827]/35 z-30 md:hidden transition-opacity duration-150"
        />
      )}

      <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

      <div className="flex-1 md:ml-60 flex flex-col min-h-screen min-w-0">
        <Header onMenuClick={() => setIsSidebarOpen(true)} />
        <main className="flex-1 px-4 py-6 md:px-8 md:py-8 overflow-y-auto">
          <div className="max-w-[1440px] mx-auto animate-page-enter">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};

export default Layout;
