import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  Bell,
  Trash2,
  CheckSquare,
  Search,
  Calendar,
  Wrench,
  Monitor,
  ShieldAlert,
  ChevronLeft,
  ChevronRight,
  Square,
  CheckCheck,
  Filter,
} from 'lucide-react';

interface NotificationItem {
  id: number;
  title: string;
  desc: string;
  time: string;
  unread: boolean;
}

type Category = 'all' | 'booking' | 'maintenance' | 'asset' | 'system';

const CATEGORIES: { key: Category; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'booking', label: 'Bookings' },
  { key: 'maintenance', label: 'Maintenance' },
  { key: 'asset', label: 'Assets' },
  { key: 'system', label: 'System' },
];

const getCategory = (title: string): Category => {
  const t = title.toLowerCase();
  if (
    t.includes('booking') ||
    t.includes('booked') ||
    t.includes('approval') ||
    t.includes('approved') ||
    t.includes('confirmed') ||
    t.includes('rejected')
  ) {
    return 'booking';
  }
  if (t.includes('maintenance') || t.includes('ticket') || t.includes('repaired')) return 'maintenance';
  if (t.includes('asset') || t.includes('inventory') || t.includes('removed') || t.includes('deleted')) {
    return 'asset';
  }
  return 'system';
};

const getCategoryIcon = (cat: Category) => {
  switch (cat) {
    case 'booking':
      return Calendar;
    case 'maintenance':
      return Wrench;
    case 'asset':
      return Monitor;
    case 'system':
      return ShieldAlert;
    default:
      return Bell;
  }
};

const ITEMS_PER_PAGE = 10;

function readNotifications(key: string): NotificationItem[] {
  const saved = localStorage.getItem(key);
  if (!saved) return [];
  try {
    return JSON.parse(saved) as NotificationItem[];
  } catch (e) {
    console.error('Failed to load notifications:', e);
    return [];
  }
}

const Notifications = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const notificationKey = `pvpsit_notifications_${user?.email}_${user?.user_metadata?.role || 'guest'}`;
  const [notifications, setNotifications] = useState<NotificationItem[]>(() =>
    readNotifications(notificationKey)
  );
  const [activeCategory, setActiveCategory] = useState<Category>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());

  useEffect(() => {
    const handleSync = () => setNotifications(readNotifications(notificationKey));
    window.addEventListener('pvpsit_notifications_updated', handleSync);
    return () => window.removeEventListener('pvpsit_notifications_updated', handleSync);
  }, [notificationKey]);

  const saveNotifications = (updated: NotificationItem[]) => {
    setNotifications(updated);
    localStorage.setItem(notificationKey, JSON.stringify(updated));
    window.dispatchEvent(new Event('pvpsit_notifications_updated'));
  };

  const filtered = useMemo(() => {
    return notifications.filter((n) => {
      if (activeCategory !== 'all' && getCategory(n.title) !== activeCategory) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        if (!n.title.toLowerCase().includes(q) && !n.desc.toLowerCase().includes(q)) return false;
      }
      if (dateFrom || dateTo) {
        const parsed = Date.parse(n.time);
        if (!isNaN(parsed)) {
          const d = new Date(parsed);
          if (dateFrom && d < new Date(dateFrom)) return false;
          if (dateTo) {
            const toEnd = new Date(dateTo);
            toEnd.setHours(23, 59, 59, 999);
            if (d > toEnd) return false;
          }
        }
      }
      return true;
    });
  }, [notifications, activeCategory, searchQuery, dateFrom, dateTo]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paged = filtered.slice((safePage - 1) * ITEMS_PER_PAGE, safePage * ITEMS_PER_PAGE);

  const totalCount = notifications.length;
  const unreadCount = notifications.filter((n) => n.unread).length;
  const todayCount = notifications.filter((n) => {
    const t = n.time?.toLowerCase() || '';
    return t.includes('min') || t.includes('hour') || t.includes('just') || t.includes('sec');
  }).length;

  const handleMarkAsRead = (id: number) => {
    saveNotifications(notifications.map((n) => (n.id === id ? { ...n, unread: false } : n)));
  };

  const handleDelete = (id: number) => {
    saveNotifications(notifications.filter((n) => n.id !== id));
    setSelectedIds((prev) => {
      const s = new Set(prev);
      s.delete(id);
      return s;
    });
  };

  const handleNotificationClick = (id: number, title: string) => {
    handleMarkAsRead(id);
    const t = title.toLowerCase();
    if (
      t.includes('booking') ||
      t.includes('booked') ||
      t.includes('approval') ||
      t.includes('approved') ||
      t.includes('confirmed') ||
      t.includes('rejected')
    ) {
      const isAdmin = user?.user_metadata?.role === 'Admin';
      if (isAdmin && (t.includes('new booking') || t.includes('pending'))) {
        navigate('/bookings', { state: { tab: 'pending' } });
      } else {
        navigate('/bookings');
      }
    } else if (t.includes('maintenance') || t.includes('ticket') || t.includes('repaired')) {
      navigate('/maintenance');
    } else if (t.includes('asset') || t.includes('inventory')) {
      navigate('/assets');
    } else if (t.includes('facility') || t.includes('classroom')) {
      navigate('/facilities');
    }
  };

  const handleSelectAll = () => {
    if (selectedIds.size === paged.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(paged.map((n) => n.id)));
    }
  };

  const handleMarkSelectedRead = () => {
    const updated = notifications.map((n) => (selectedIds.has(n.id) ? { ...n, unread: false } : n));
    saveNotifications(updated);
    setSelectedIds(new Set());
  };

  const handleDeleteSelected = () => {
    const updated = notifications.filter((n) => !selectedIds.has(n.id));
    saveNotifications(updated);
    setSelectedIds(new Set());
  };

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => {
      const s = new Set(prev);
      if (s.has(id)) s.delete(id);
      else s.add(id);
      return s;
    });
  };

  const handleMarkAllAsRead = () => {
    saveNotifications(notifications.map((n) => ({ ...n, unread: false })));
  };

  const handleClearAll = () => {
    if (window.confirm('Clear all notification history?')) {
      saveNotifications([]);
    }
  };

  const allPageSelected = paged.length > 0 && selectedIds.size === paged.length;

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] leading-[1.15] font-medium text-[#111827]">Notifications</h1>
          <p className="text-[14px] text-[#4b5565] mt-1">
            Booking approvals, ticket alerts, and system updates
          </p>
        </div>
        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={handleMarkAllAsRead}
            disabled={notifications.length === 0}
            className="h-9 px-3.5 rounded-[8px] bg-white border border-[#111827]/[0.12] hover:bg-[#eceff4]/60 text-[13px] font-medium text-[#111827] flex items-center gap-2 transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <CheckSquare size={15} strokeWidth={1.5} className="text-[#4b5565]" />
            <span>Mark all read</span>
          </button>
          <button
            type="button"
            onClick={handleClearAll}
            disabled={notifications.length === 0}
            className="h-9 px-3.5 rounded-[8px] border border-[#dc2626]/20 bg-[#dc2626]/[0.05] hover:bg-[#dc2626]/[0.1] text-[13px] font-medium text-[#dc2626] flex items-center gap-2 transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <Trash2 size={15} strokeWidth={1.5} />
            <span>Clear all</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="surface-card rounded-[12px] p-5 flex items-center justify-between">
          <div>
            <p className="text-[13px] text-[#4b5565]">Total</p>
            <p className="text-[26px] leading-none font-medium text-[#111827] tabular-nums mt-2">
              {totalCount}
            </p>
          </div>
          <Bell size={16} strokeWidth={1.5} className="text-[#6b7487]" />
        </div>
        <div className="surface-card rounded-[12px] p-5 flex items-center justify-between">
          <div>
            <p className="text-[13px] text-[#4b5565]">Unread</p>
            <p className="text-[26px] leading-none font-medium text-[#111827] tabular-nums mt-2">
              {unreadCount}
            </p>
          </div>
          <Bell size={16} strokeWidth={1.5} className="text-[#6b7487]" />
        </div>
        <div className="surface-card rounded-[12px] p-5 flex items-center justify-between">
          <div>
            <p className="text-[13px] text-[#4b5565]">Today</p>
            <p className="text-[26px] leading-none font-medium text-[#111827] tabular-nums mt-2">
              {todayCount}
            </p>
          </div>
          <Calendar size={16} strokeWidth={1.5} className="text-[#6b7487]" />
        </div>
      </div>

      <div className="surface-card rounded-[12px] overflow-hidden">
        <div className="p-4 border-b border-[#111827]/[0.08] bg-[#f5f7fa]/50 space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => {
              const count =
                cat.key === 'all'
                  ? notifications.length
                  : notifications.filter((n) => getCategory(n.title) === cat.key).length;
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => {
                    setActiveCategory(cat.key);
                    setCurrentPage(1);
                    setSelectedIds(new Set());
                  }}
                  className={`h-8 px-3 rounded-[8px] text-[13px] font-medium transition-colors duration-150 cursor-pointer flex items-center gap-1.5 ${
                    activeCategory === cat.key
                      ? 'bg-[#111827] text-white'
                      : 'text-[#4b5565] hover:text-[#111827] hover:bg-[#eceff4]'
                  }`}
                >
                  <span>{cat.label}</span>
                  <span
                    className={`font-mono text-[12px] tabular-nums ${
                      activeCategory === cat.key ? 'text-white/80' : 'text-[#6b7487]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6b7487] pointer-events-none"
                size={16}
                strokeWidth={1.5}
              />
              <input
                type="text"
                placeholder="Search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-9 bg-white border border-[#111827]/[0.1] rounded-[8px] pl-9 pr-3 text-[14px] text-[#111827] placeholder-[#6b7487] outline-none focus:border-[#111827] focus:ring-2 focus:ring-[#111827]/15 transition-[border-color,box-shadow] duration-150"
              />
            </div>
            <div className="flex items-center gap-2">
              <Filter size={15} strokeWidth={1.5} className="text-[#6b7487] shrink-0" />
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="h-9 bg-white border border-[#111827]/[0.1] rounded-[8px] px-3 text-[13px] font-mono tabular-nums outline-none focus:border-[#111827]"
                title="From date"
              />
              <span className="text-[12px] text-[#6b7487]">to</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="h-9 bg-white border border-[#111827]/[0.1] rounded-[8px] px-3 text-[13px] font-mono tabular-nums outline-none focus:border-[#111827]"
                title="To date"
              />
            </div>
          </div>
        </div>

        {selectedIds.size > 0 && (
          <div className="px-4 py-2.5 bg-[#eceff4] border-b border-[#111827]/[0.08] flex items-center justify-between">
            <span className="font-mono text-[12px] font-medium text-[#111827] tabular-nums">
              {selectedIds.size} selected
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleMarkSelectedRead}
                className="h-8 px-3 text-[12px] font-medium text-[#111827] bg-white border border-[#111827]/[0.12] rounded-[6px] hover:bg-[#f5f7fa] flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCheck size={14} strokeWidth={1.5} /> Mark read
              </button>
              <button
                type="button"
                onClick={handleDeleteSelected}
                className="h-8 px-3 text-[12px] font-medium text-[#dc2626] bg-white border border-[#dc2626]/20 rounded-[6px] hover:bg-[#dc2626]/[0.06] flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 size={14} strokeWidth={1.5} /> Delete
              </button>
            </div>
          </div>
        )}

        {paged.length > 0 && (
          <div className="px-5 py-2.5 border-b border-[#111827]/[0.06] flex items-center gap-3">
            <button
              type="button"
              onClick={handleSelectAll}
              className="text-[#6b7487] hover:text-[#111827] transition-colors duration-150 cursor-pointer"
            >
              {allPageSelected ? (
                <CheckSquare size={16} strokeWidth={1.5} className="text-[#111827]" />
              ) : (
                <Square size={16} strokeWidth={1.5} />
              )}
            </button>
            <span className="text-[12px] text-[#6b7487]">Select all on page</span>
          </div>
        )}

        {paged.length > 0 ? (
          <div className="divide-y divide-[#111827]/[0.06]">
            {paged.map((item) => {
              const cat = getCategory(item.title);
              const Icon = getCategoryIcon(cat);
              const isSelected = selectedIds.has(item.id);

              return (
                <div
                  key={item.id}
                  className={`px-5 py-4 flex items-start justify-between gap-4 hover:bg-[#f5f7fa]/70 transition-colors duration-150 cursor-pointer ${
                    item.unread ? 'bg-[#111827]/[0.02]' : ''
                  } ${isSelected ? 'bg-[#111827]/[0.05]' : ''}`}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleSelect(item.id);
                    }}
                    className="text-[#6b7487] hover:text-[#111827] mt-1 shrink-0 cursor-pointer"
                  >
                    {isSelected ? (
                      <CheckSquare size={16} strokeWidth={1.5} className="text-[#111827]" />
                    ) : (
                      <Square size={16} strokeWidth={1.5} />
                    )}
                  </button>

                  <div
                    className="flex items-start gap-3.5 flex-1 min-w-0"
                    onClick={() => handleNotificationClick(item.id, item.title)}
                  >
                    <div className="w-8 h-8 rounded-[8px] bg-[#eceff4] flex items-center justify-center text-[#4b5565] shrink-0 mt-0.5">
                      <Icon size={16} strokeWidth={1.5} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3
                          className={`text-[14px] leading-5 ${
                            item.unread ? 'font-medium text-[#111827]' : 'font-normal text-[#4b5565]'
                          }`}
                        >
                          {item.title}
                        </h3>
                        {item.unread && <span className="w-1.5 h-1.5 rounded-full bg-[#111827]" />}
                      </div>
                      <p className="text-[13px] text-[#6b7487] mt-0.5 leading-5 max-w-2xl truncate">
                        {item.desc}
                      </p>
                      <span className="font-mono text-[11px] text-[#6b7487] mt-1.5 block tabular-nums">
                        {item.time}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {item.unread && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMarkAsRead(item.id);
                        }}
                        className="w-8 h-8 flex items-center justify-center text-[#6b7487] hover:text-[#111827] rounded-[6px] hover:bg-[#eceff4] transition-colors duration-150 cursor-pointer"
                        title="Mark as read"
                      >
                        <CheckCheck size={16} strokeWidth={1.5} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(item.id);
                      }}
                      className="w-8 h-8 flex items-center justify-center text-[#6b7487] hover:text-[#dc2626] rounded-[6px] hover:bg-[#dc2626]/[0.08] transition-colors duration-150 cursor-pointer"
                      title="Delete notification"
                    >
                      <Trash2 size={16} strokeWidth={1.5} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-16 text-center space-y-2">
            <Bell size={20} strokeWidth={1.5} className="text-[#6b7487] mx-auto" />
            <h3 className="font-medium text-[15px] text-[#111827]">No notifications</h3>
            <p className="text-[13px] text-[#6b7487] max-w-xs mx-auto">
              {searchQuery || activeCategory !== 'all' || dateFrom || dateTo
                ? 'No entries matched your filters.'
                : 'Booking and ticket updates appear here.'}
            </p>
          </div>
        )}

        {filtered.length > ITEMS_PER_PAGE && (
          <div className="px-5 py-3.5 border-t border-[#111827]/[0.08] flex items-center justify-between bg-[#f5f7fa]/50">
            <p className="font-mono text-[12px] text-[#6b7487] tabular-nums">
              {(safePage - 1) * ITEMS_PER_PAGE + 1}–{Math.min(safePage * ITEMS_PER_PAGE, filtered.length)} of{' '}
              {filtered.length}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={safePage === 1}
                className="h-8 px-3 text-[12px] font-medium border border-[#111827]/[0.12] bg-white rounded-[8px] hover:bg-[#eceff4] flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronLeft size={14} strokeWidth={1.5} /> Previous
              </button>
              <span className="font-mono text-[12px] text-[#111827] px-2 tabular-nums">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage === totalPages}
                className="h-8 px-3 text-[12px] font-medium border border-[#111827]/[0.12] bg-white rounded-[8px] hover:bg-[#eceff4] flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                Next <ChevronRight size={14} strokeWidth={1.5} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Notifications;
