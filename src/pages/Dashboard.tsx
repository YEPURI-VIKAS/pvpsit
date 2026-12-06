import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users,
  DoorOpen,
  Wrench,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownRight,
  Clock,
  Monitor,
  Download,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { api } from '../lib/api';
import { downloadCsv } from '../lib/csv';
import type { AssetItem, BookingItem, FacilityItem, NotificationItem, TicketItem } from '../lib/types';
import { useAuth } from '../context/AuthContext';

interface ChartTooltipProps {
  active?: boolean;
  payload?: Array<{ value?: number }>;
  label?: string;
}

const CustomTooltip = ({ active, payload, label }: ChartTooltipProps) => {
  if (active && payload && payload.length) {
    return (
      <div className="surface-floating px-3 py-2 rounded-[10px]">
        <p className="text-[12px] font-medium text-[#111827]">{label}</p>
        <p className="font-mono text-[12px] text-[#111827] tabular-nums mt-0.5">
          {payload[0].value} mins
        </p>
      </div>
    );
  }
  return null;
};

interface StatItem {
  title: string;
  value: string;
  change: string;
  trend: 'up' | 'down' | 'neutral';
  icon: LucideIcon;
  path: string;
}

interface RecentActivityItem {
  id: string | number;
  text: string;
  time: string;
  type: string;
}

const Dashboard = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const notificationKey = `pvpsit_notifications_${user?.email}_${user?.user_metadata?.role || 'guest'}`;
  const [isGenerating, setIsGenerating] = useState(false);
  const [reportGenerated, setReportGenerated] = useState(false);

  const [stats, setStats] = useState<StatItem[]>([
    { title: 'Available facilities', value: '--', change: 'Loading', trend: 'neutral', icon: DoorOpen, path: '/facilities' },
    { title: 'Active maintenance', value: '--', change: 'Loading', trend: 'neutral', icon: Wrench, path: '/maintenance' },
    { title: 'Total assets', value: '--', change: 'Loading', trend: 'neutral', icon: Users, path: '/assets' },
    { title: 'Critical issues', value: '--', change: 'Loading', trend: 'neutral', icon: AlertTriangle, path: '/maintenance' },
  ]);

  const [activityData, setActivityData] = useState([
    { name: 'Mon', usage: 0 },
    { name: 'Tue', usage: 0 },
    { name: 'Wed', usage: 0 },
    { name: 'Thu', usage: 0 },
    { name: 'Fri', usage: 0 },
    { name: 'Sat', usage: 0 },
    { name: 'Sun', usage: 0 },
  ]);

  const [recentActivities, setRecentActivities] = useState<RecentActivityItem[]>([]);
  const [selectedWeek, setSelectedWeek] = useState<'This Week' | 'Last Week'>('This Week');

  const handleGenerateReport = () => {
    setIsGenerating(true);
    setReportGenerated(false);

    setTimeout(() => {
      downloadCsv(`facility_report_${new Date().toISOString().split('T')[0]}.csv`, [
        {
          headers: ['Metric', 'Value', 'Detail'],
          rows: stats.map((s) => [s.title, s.value, s.change]),
        },
        {
          headers: ['ID', 'Activity', 'Time', 'Type'],
          rows: recentActivities.map((a) => [a.id, a.text, a.time, a.type]),
        },
      ]);

      setIsGenerating(false);
      setReportGenerated(true);
      setTimeout(() => setReportGenerated(false), 3000);
    }, 600);
  };

  const fetchDashboardStats = useCallback(async () => {
    try {
      const [facilities, tickets, assets, bookings] = await Promise.all([
        api.get<FacilityItem[]>('/facilities'),
        api.get<TicketItem[]>('/tickets'),
        api.get<AssetItem[]>('/assets'),
        api.get<BookingItem[]>('/bookings'),
      ]);

      const availableFacilities = facilities.filter((f) => f.status === 'Available').length;
      const totalFacilities = facilities.length;
      const facilityRatio = totalFacilities > 0 ? Math.round((availableFacilities / totalFacilities) * 100) : 0;

      const activeMaintenance = tickets.filter((t) => t.status !== 'Completed' && t.status !== 'Resolved').length;
      const totalTickets = tickets.length;
      const completedTickets = tickets.filter((t) => t.status === 'Completed' || t.status === 'Resolved').length;
      const resolutionRate = totalTickets > 0 ? Math.round((completedTickets / totalTickets) * 100) : 0;

      const totalAssets = assets.length;
      const activeAssets = assets.filter((a) => a.status === 'Active').length;
      const inactiveAssets = totalAssets - activeAssets;

      const criticalIssues = tickets.filter(
        (t) => t.priority === 'High' && t.status !== 'Completed' && t.status !== 'Resolved'
      ).length;

      setStats([
        {
          title: 'Available facilities',
          value: `${availableFacilities} / ${totalFacilities}`,
          change: `${facilityRatio}% ready`,
          trend: facilityRatio >= 80 ? 'up' : facilityRatio >= 50 ? 'neutral' : 'down',
          icon: DoorOpen,
          path: '/facilities',
        },
        {
          title: 'Active maintenance',
          value: activeMaintenance.toString(),
          change: `${resolutionRate}% resolved`,
          trend: activeMaintenance === 0 ? 'up' : 'down',
          icon: Wrench,
          path: '/maintenance',
        },
        {
          title: 'Total assets',
          value: totalAssets.toString(),
          change: `${activeAssets} active · ${inactiveAssets} in repair`,
          trend: inactiveAssets === 0 ? 'up' : 'down',
          icon: Users,
          path: '/assets',
        },
        {
          title: 'Critical issues',
          value: criticalIssues.toString(),
          change: criticalIssues > 0 ? 'Requires attention' : 'No open high-priority tickets',
          trend: criticalIssues > 0 ? 'down' : 'up',
          icon: AlertTriangle,
          path: '/maintenance',
        },
      ]);

      const todayDate = new Date();
      const todayDow = todayDate.getDay();
      const diffToMon = todayDow === 0 ? -6 : 1 - todayDow;
      const startOfCurrentWeek = new Date(todayDate);
      startOfCurrentWeek.setDate(todayDate.getDate() + diffToMon);
      startOfCurrentWeek.setHours(0, 0, 0, 0);

      if (selectedWeek === 'Last Week') {
        startOfCurrentWeek.setDate(startOfCurrentWeek.getDate() - 7);
      }

      const startMs = startOfCurrentWeek.getTime();
      const endMs = startMs + 7 * 24 * 60 * 60 * 1000;

      const todayMidnight = new Date(todayDate);
      todayMidnight.setHours(23, 59, 59, 999);
      const todayEndMs = todayMidnight.getTime();

      const dailyBookingMinutes: number[] = [0, 0, 0, 0, 0, 0, 0];

      bookings.forEach((booking) => {
        if (!booking.time) return;
        const match = booking.time.match(/^(\d{4}-\d{2}-\d{2})/);
        if (match) {
          const bookingDate = new Date(match[1] + 'T00:00:00');
          const bookingMs = bookingDate.getTime();
          if (bookingMs >= startMs && bookingMs < endMs) {
            if (selectedWeek === 'This Week' && bookingMs > todayEndMs) return;

            const jsDow = bookingDate.getDay();
            const monIdx = jsDow === 0 ? 6 : jsDow - 1;

            let duration = 60;
            const rangeMatch = booking.time.match(/(\d{1,2}):(\d{2})\s*([AP]M)\s*-\s*(\d{1,2}):(\d{2})\s*([AP]M)/i);
            if (rangeMatch) {
              let sh = parseInt(rangeMatch[1]);
              const sm = parseInt(rangeMatch[2]);
              const sampm = rangeMatch[3].toUpperCase();
              let eh = parseInt(rangeMatch[4]);
              const em = parseInt(rangeMatch[5]);
              const eampm = rangeMatch[6].toUpperCase();
              if (sampm === 'PM' && sh < 12) sh += 12;
              if (sampm === 'AM' && sh === 12) sh = 0;
              if (eampm === 'PM' && eh < 12) eh += 12;
              if (eampm === 'AM' && eh === 12) eh = 0;
              duration = Math.max(30, eh * 60 + em - (sh * 60 + sm));
            }
            dailyBookingMinutes[monIdx] += duration;
          }
        }
      });

      const dayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      setActivityData(
        dayLabels.map((label, i) => ({
          name: label,
          usage: dailyBookingMinutes[i],
        }))
      );
    } catch (error) {
      console.error('Error fetching dashboard stats:', error);
    }
  }, [selectedWeek]);

  const loadNotifications = useCallback(() => {
    const saved = localStorage.getItem(notificationKey);
    let activities: RecentActivityItem[] = [];
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as NotificationItem[];
        const seenIds = new Set<number>();
        const seenContent = new Set<string>();
        const uniqueParsed = parsed.filter((item) => {
          const contentKey = `${item.title.trim()}-${item.desc.trim()}`;
          if (seenIds.has(item.id) || seenContent.has(contentKey)) return false;
          seenIds.add(item.id);
          seenContent.add(contentKey);
          return true;
        });

        activities = uniqueParsed.map((item, i) => {
          let type = 'system';
          const title = item.title.toLowerCase();
          if (title.includes('maintenance') || title.includes('ticket')) {
            type = 'maintenance';
          } else if (title.includes('booking') || title.includes('approved') || title.includes('confirmed')) {
            type = 'booking';
          } else if (title.includes('asset') || title.includes('projector') || title.includes('ac')) {
            type = 'asset';
          }
          return {
            id: `${item.id}_${i}`,
            text: `${item.title}: ${item.desc}`,
            time: item.time,
            type,
          };
        });
      } catch (e) {
        console.error(e);
      }
    }

    if (activities.length === 0) {
      activities = [
        { id: 1, text: 'Projector repaired in Room 204', time: '10 mins ago', type: 'maintenance' },
        { id: 2, text: 'Seminar Hall A booked for Guest Lecture', time: '1 hour ago', type: 'booking' },
        { id: 3, text: 'AC unit installed in CSE Lab 1', time: '3 hours ago', type: 'asset' },
        { id: 4, text: 'Routine inspection completed in Main Block', time: '5 hours ago', type: 'maintenance' },
      ];
    }
    setRecentActivities(activities.slice(0, 4));
  }, [notificationKey]);

  useEffect(() => {
    const initTimer = setTimeout(() => {
      fetchDashboardStats();
      loadNotifications();
    }, 0);

    const interval = setInterval(() => {
      fetchDashboardStats();
      loadNotifications();
    }, 30000);

    const handleSync = () => {
      fetchDashboardStats();
      loadNotifications();
    };

    window.addEventListener('pvpsit_notifications_updated', handleSync);
    return () => {
      clearTimeout(initTimer);
      clearInterval(interval);
      window.removeEventListener('pvpsit_notifications_updated', handleSync);
    };
  }, [fetchDashboardStats, loadNotifications]);

  return (
    <div className="space-y-6 relative">
      {reportGenerated && (
        <div className="fixed top-16 right-6 surface-floating px-4 py-3 rounded-[10px] flex items-center gap-2.5 z-50 animate-menu-enter">
          <span className="w-2 h-2 bg-[#16a34a] rounded-full shrink-0" />
          <span className="text-[13px] font-medium text-[#111827]">Report exported as CSV</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] leading-[1.15] font-medium text-[#111827]">Dashboard</h1>
          <p className="text-[14px] text-[#4b5565] mt-1">
            Campus facilities, active tickets, and weekly room utilization
          </p>
        </div>

        <button
          type="button"
          onClick={handleGenerateReport}
          disabled={isGenerating}
          className="h-9 px-4 rounded-[8px] bg-[#111827] hover:bg-[#27272a] active:scale-[0.98] text-white text-[14px] font-medium flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111827]"
        >
          {isGenerating ? (
            <>
              <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
              <span>Exporting</span>
            </>
          ) : (
            <>
              <Download size={16} strokeWidth={1.5} />
              <span>Export report</span>
            </>
          )}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat, index) => {
          const isCriticalActive = stat.title === 'Critical issues' && stat.value !== '0' && stat.value !== '--';
          return (
            <div
              key={index}
              role="button"
              tabIndex={0}
              onClick={() => {
                if (stat.title === 'Critical issues') {
                  navigate(stat.path, { state: { priorityFilter: 'High' } });
                } else {
                  navigate(stat.path);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  if (stat.title === 'Critical issues') {
                    navigate(stat.path, { state: { priorityFilter: 'High' } });
                  } else {
                    navigate(stat.path);
                  }
                }
              }}
              className="surface-card rounded-[12px] p-5 hover:border-[#111827]/20 transition-[border-color] duration-150 cursor-pointer flex flex-col justify-between focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111827]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-normal text-[#4b5565]">{stat.title}</span>
                <stat.icon size={16} strokeWidth={1.5} className="text-[#6b7487] shrink-0" />
              </div>

              <div className="mt-3 flex items-center gap-2">
                <span className="text-[28px] leading-none font-medium text-[#111827] tabular-nums">
                  {stat.value}
                </span>
                {isCriticalActive && <span className="w-2 h-2 rounded-full bg-[#dc2626] shrink-0" />}
              </div>

              <div className="mt-4 pt-3 border-t border-[#111827]/[0.06] flex items-center gap-1.5 text-[12px] tabular-nums">
                {stat.trend === 'up' && (
                  <ArrowUpRight size={14} strokeWidth={1.5} className="text-[#16a34a] shrink-0" />
                )}
                {stat.trend === 'down' && (
                  <ArrowDownRight size={14} strokeWidth={1.5} className="text-[#dc2626] shrink-0" />
                )}
                <span
                  className={
                    stat.trend === 'up'
                      ? 'text-[#16a34a]'
                      : stat.trend === 'down'
                      ? 'text-[#dc2626]'
                      : 'text-[#6b7487]'
                  }
                >
                  {stat.change}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="surface-card rounded-[14px] p-6 lg:col-span-2">
          <div className="flex items-center justify-between gap-4 pb-4 mb-5 border-b border-[#111827]/[0.08]">
            <div>
              <h2 className="text-[16px] leading-6 font-medium text-[#111827]">
                Weekly facility utilization
              </h2>
              <p className="text-[13px] text-[#6b7487]">Booked minutes per day</p>
            </div>
            <select
              value={selectedWeek}
              onChange={(e) => setSelectedWeek(e.target.value as 'This Week' | 'Last Week')}
              aria-label="Select week"
              className="h-8 px-3 rounded-[8px] bg-[#f5f7fa] border border-[#111827]/[0.08] text-[13px] font-medium text-[#111827] outline-none focus:border-[#111827] focus:ring-2 focus:ring-[#111827]/15 cursor-pointer transition-[border-color,box-shadow] duration-150"
            >
              <option value="This Week">This week</option>
              <option value="Last Week">Last week</option>
            </select>
          </div>

          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={activityData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorUsage" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#111827" stopOpacity={0.14} />
                    <stop offset="95%" stopColor="#111827" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(17, 24, 39, 0.06)" />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#6b7487', fontSize: 12, fontFamily: 'IBM Plex Mono, monospace' }}
                  dy={8}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#6b7487', fontSize: 12, fontFamily: 'IBM Plex Mono, monospace' }}
                />
                <Tooltip content={<CustomTooltip />} />
                <Area
                  type="monotone"
                  dataKey="usage"
                  stroke="#111827"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#colorUsage)"
                  dot={{ r: 3, strokeWidth: 1.5, stroke: '#ffffff', fill: '#111827' }}
                  activeDot={{ r: 5, strokeWidth: 0, fill: '#111827' }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="surface-card rounded-[14px] p-6 flex flex-col">
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-[#111827]/[0.08]">
            <h2 className="text-[16px] leading-6 font-medium text-[#111827]">Recent activity</h2>
            <button
              type="button"
              onClick={() => navigate('/notifications')}
              className="text-[13px] font-medium text-[#111827] hover:text-[#27272a] transition-colors duration-150 cursor-pointer"
            >
              View all
            </button>
          </div>

          <div className="space-y-1 flex-1">
            {recentActivities.length > 0 ? (
              recentActivities.map((activity, idx) => {
                const activityPath =
                  activity.type === 'maintenance'
                    ? '/maintenance'
                    : activity.type === 'booking'
                    ? '/bookings'
                    : activity.type === 'asset'
                    ? '/assets'
                    : '/notifications';
                return (
                  <div
                    key={idx}
                    role="button"
                    tabIndex={0}
                    className="flex items-start gap-3 p-2.5 -mx-2.5 rounded-[8px] hover:bg-[#f5f7fa] transition-colors duration-150 cursor-pointer"
                    onClick={() => navigate(activityPath)}
                    onKeyDown={(e) => e.key === 'Enter' && navigate(activityPath)}
                  >
                    <div className="w-8 h-8 rounded-[8px] bg-[#eceff4] flex items-center justify-center text-[#4b5565] shrink-0">
                      {activity.type === 'maintenance' && <Wrench size={16} strokeWidth={1.5} />}
                      {activity.type === 'booking' && <Clock size={16} strokeWidth={1.5} />}
                      {(activity.type === 'asset' || activity.type === 'system') && (
                        <Monitor size={16} strokeWidth={1.5} />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[13px] font-normal text-[#111827] leading-5 break-words">
                        {activity.text}
                      </p>
                      <p className="font-mono text-[11px] text-[#6b7487] mt-1 tabular-nums">
                        {activity.time}
                      </p>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="flex flex-col items-center justify-center text-[#6b7487] py-10">
                <Clock size={18} strokeWidth={1.5} className="mb-2" />
                <p className="text-[13px]">No recent activity</p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => navigate('/notifications')}
            className="w-full h-9 mt-5 rounded-[8px] border border-[#111827]/[0.12] bg-[#eceff4]/60 hover:bg-[#eceff4] text-[13px] font-medium text-[#111827] transition-colors duration-150 cursor-pointer"
          >
            Open notifications log
          </button>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
