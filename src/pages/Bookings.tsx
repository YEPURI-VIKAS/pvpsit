import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Calendar as CalendarIcon,
  Clock,
  Users,
  Plus,
  ChevronLeft,
  ChevronRight,
  Download,
  AlertCircle,
  Monitor,
} from 'lucide-react';
import Modal from '../components/ui/Modal';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

type Booking = {
  id: string | number;
  title: string;
  time: string;
  location: string;
  organizer: string;
  organizerEmail?: string;
  status: string;
  facilityId?: string | null;
  assetId?: string | null;
};

const Bookings = () => {
  const [schedule, setSchedule] = useState<Booking[]>([]);
  const { user } = useAuth();
  const isAdmin = user?.user_metadata?.role === 'Admin';
  const [loading, setLoading] = useState(true);
  const locationState = useLocation();
  const [activeTab, setActiveTab] = useState<'schedule' | 'pending'>('schedule');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [facilities, setFacilities] = useState<any[]>([]);
  const [assets, setAssets] = useState<any[]>([]);
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

  useEffect(() => {
    if (locationState.state && (locationState.state as any).tab) {
      setActiveTab((locationState.state as any).tab);
    }
  }, [locationState.state]);

  const handleUpdateStatus = async (id: string | number, status: string) => {
    try {
      const bookingItem = schedule.find((b) => b.id === id);

      await api.patch(`/bookings/${id}/status`, { status });
      setSchedule((prev) => prev.map((item) => (item.id === id ? { ...item, status } : item)));

      if (bookingItem) {
        let facId = bookingItem.facilityId;
        if (!facId && bookingItem.location) {
          const matched = facilities.find(
            (f) =>
              f.name.toLowerCase() === bookingItem.location.toLowerCase() ||
              f.id.toLowerCase() === bookingItem.location.toLowerCase()
          );
          if (matched) facId = matched.id;
        }

        if (facId) {
          const facilityStatus = status === 'Confirmed' ? 'In Use' : 'Available';
          try {
            await api.patch(`/facilities/${facId}/status`, { status: facilityStatus });
            setFacilities((prev) =>
              prev.map((fac) => (fac.id === facId ? { ...fac, status: facilityStatus } : fac))
            );
          } catch (facErr) {
            console.error('Error updating facility status:', facErr);
          }
        }
      }

      const ownerEmail = localStorage.getItem(`pvpsit_booking_owner_${id}`);
      const ownerRole = localStorage.getItem(`pvpsit_booking_owner_role_${id}`) || 'Student';
      if (ownerEmail && bookingItem) {
        const title =
          status === 'Confirmed'
            ? 'Booking confirmed'
            : status === 'Rejected'
            ? 'Booking rejected'
            : `Booking ${status}`;
        const desc =
          status === 'Confirmed'
            ? `Booking for ${bookingItem.location} was confirmed.`
            : status === 'Rejected'
            ? `Booking for ${bookingItem.location} was declined by an administrator.`
            : `Booking for ${bookingItem.location} changed to ${status}.`;

        const notifKey = `pvpsit_notifications_${ownerEmail}_${ownerRole}`;
        const existing: any[] = JSON.parse(localStorage.getItem(notifKey) || '[]');
        const isDup = existing.slice(0, 5).some((n: any) => n.title === title && n.desc === desc);
        if (!isDup) {
          const newNotif = { id: Date.now(), title, desc, time: 'Just now', unread: true };
          const updated = [newNotif, ...existing];
          localStorage.setItem(notifKey, JSON.stringify(updated));
          localStorage.setItem('pvpsit_notifications', JSON.stringify(updated));
          window.dispatchEvent(new Event('pvpsit_notifications_updated'));
        }
      }
    } catch (error) {
      console.error('Error updating booking status:', error);
      alert('Failed to update booking status.');
    }
  };

  useEffect(() => {
    fetchBookingsAndResources();

    const handleAutoUpdate = () => {
      fetchBookingsAndResources();
    };
    window.addEventListener('bookings_auto_updated', handleAutoUpdate);

    return () => {
      window.removeEventListener('bookings_auto_updated', handleAutoUpdate);
    };
  }, []);

  const fetchBookingsAndResources = async () => {
    try {
      setLoading(true);
      const [bookingsData, facilitiesData, assetsData] = await Promise.all([
        api.get<Booking[]>('/bookings'),
        api.get<any[]>('/facilities'),
        api.get<any[]>('/assets'),
      ]);
      setSchedule(bookingsData);
      setFacilities(facilitiesData);
      setAssets(assetsData);
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  const [currentDate, setCurrentDate] = useState(new Date());

  const getYYYYMMDD = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const currentDateString = getYYYYMMDD(currentDate);

  const getBookingDateAndDisplayTime = (timeStr: string) => {
    const dateRegex = /^(\d{4}-\d{2}-\d{2})\s+at\s+(.+)$/;
    const match = timeStr.match(dateRegex);
    if (match) {
      return { date: match[1], displayTime: match[2] };
    }
    return { date: null, displayTime: timeStr };
  };

  const handlePrevDay = () => {
    setCurrentDate((prev) => {
      const d = new Date(prev);
      d.setDate(d.getDate() - 1);
      return d;
    });
  };

  const handleNextDay = () => {
    setCurrentDate((prev) => {
      const d = new Date(prev);
      d.setDate(d.getDate() + 1);
      return d;
    });
  };

  const formatDate = (date: Date) => {
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newBooking, setNewBooking] = useState({
    title: '',
    date: getYYYYMMDD(new Date()),
    startTime: '',
    endTime: '',
    resourceType: 'Facility',
    resourceId: '',
    location: '',
    organizer: '',
  });
  const [bookingError, setBookingError] = useState('');

  const handleAddBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (newBooking.startTime && newBooking.endTime) {
      const getMinutes = (timeStr: string) => {
        let h = 0,
          m = 0;
        if (timeStr.toLowerCase().includes('m')) {
          const match = timeStr.match(/(\d+):(\d+)\s*([AP]M)/i);
          if (match) {
            h = parseInt(match[1]);
            m = parseInt(match[2]);
            const ampm = match[3].toUpperCase();
            if (ampm === 'PM' && h < 12) h += 12;
            if (ampm === 'AM' && h === 12) h = 0;
          }
        } else {
          const parts = timeStr.split(':');
          h = parseInt(parts[0] || '0');
          m = parseInt(parts[1] || '0');
        }
        return h * 60 + m;
      };

      const startMins = getMinutes(newBooking.startTime);
      const endMins = getMinutes(newBooking.endTime);

      if (startMins >= endMins) {
        setBookingError('End time must be after the start time.');
        return;
      }
    }
    setBookingError('');
    setIsSubmitting(true);

    const formatTime = (time24: string) => {
      const [hours, minutes] = time24.split(':');
      const h = parseInt(hours);
      const ampm = h >= 12 ? 'PM' : 'AM';
      const h12 = h % 12 || 12;
      return `${h12.toString().padStart(2, '0')}:${minutes} ${ampm}`;
    };

    const timeString = `${newBooking.date} at ${formatTime(newBooking.startTime)} - ${formatTime(newBooking.endTime)}`;

    let resolvedLocation = '';
    if (newBooking.resourceType === 'Facility') {
      const fac = facilities.find((f) => f.id === newBooking.resourceId);
      resolvedLocation = fac ? fac.name : newBooking.resourceId;
    } else {
      const ast = assets.find((a) => a.id === newBooking.resourceId);
      resolvedLocation = ast ? ast.name : newBooking.resourceId;
    }

    const bookingToInsert = {
      id: `BKG-${Math.floor(Math.random() * 10000)}`,
      title: newBooking.title,
      time: timeString,
      location: resolvedLocation,
      facilityId: newBooking.resourceType === 'Facility' ? newBooking.resourceId : null,
      assetId: newBooking.resourceType === 'Asset' ? newBooking.resourceId : null,
      organizer: newBooking.organizer || user?.user_metadata?.full_name || 'Staff Member',
      organizerEmail: user?.email || '',
      status: 'Pending',
    };

    try {
      const saved = await api.post<Booking>('/bookings', bookingToInsert);
      setSchedule([...schedule, saved]);

      const savedId = (saved as any).id || bookingToInsert.id;
      if (user?.email) {
        localStorage.setItem(`pvpsit_booking_owner_${savedId}`, user.email);
        localStorage.setItem(`pvpsit_booking_owner_role_${savedId}`, user?.user_metadata?.role || 'Student');

        window.dispatchEvent(
          new CustomEvent('pvpsit_show_toast', {
            detail: {
              title: 'Booking submitted',
              desc: `Request for ${bookingToInsert.location} is pending approval.`,
            },
          })
        );
      }

      setIsModalOpen(false);
      setNewBooking({
        title: '',
        date: getYYYYMMDD(new Date()),
        startTime: '',
        endTime: '',
        resourceType: 'Facility',
        resourceId: '',
        location: '',
        organizer: '',
      });
      setBookingError('');
    } catch (error) {
      console.error('Error adding booking:', error);
      alert('Failed to add booking.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExport = () => {
    const headers = ['Booking ID', 'Event Title', 'Time', 'Location', 'Organizer', 'Status'];
    const rows = schedule
      .map((b) => `"${b.id}","${b.title}","${b.time}","${b.location}","${b.organizer}","${b.status}"`)
      .join('\n');
    const csvContent = 'data:text/csv;charset=utf-8,' + headers.join(',') + '\n' + rows;
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `bookings_report_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const pendingCount = schedule.filter((s) => s.status === 'Pending').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] leading-[1.15] font-medium text-[#111827]">Bookings</h1>
          <p className="text-[14px] text-[#4b5565] mt-1">Room reservations, daily schedule, and approval queue</p>
        </div>
        <div className="flex gap-2.5 w-full sm:w-auto">
          <button
            type="button"
            onClick={handleExport}
            className="h-9 px-3.5 rounded-[8px] bg-white border border-[#111827]/[0.12] hover:bg-[#eceff4]/60 text-[#111827] text-[13px] font-medium flex items-center justify-center gap-2 transition-colors duration-150 flex-1 sm:flex-none cursor-pointer"
          >
            <Download size={16} strokeWidth={1.5} className="text-[#4b5565]" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setIsSubmitting(false);
              setIsModalOpen(true);
            }}
            className="h-9 px-4 rounded-[8px] bg-[#111827] hover:bg-[#27272a] active:scale-[0.98] text-white text-[13px] font-medium flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 flex-1 sm:flex-none cursor-pointer"
          >
            <Plus size={16} strokeWidth={1.5} />
            <span>New booking</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2">
          <div className="surface-card rounded-[14px] p-6">
            <div className="flex border-b border-[#111827]/[0.08] mb-5 gap-6">
              <button
                type="button"
                onClick={() => setActiveTab('schedule')}
                className={`pb-3 text-[14px] font-medium border-b-2 transition-colors duration-150 cursor-pointer ${
                  activeTab === 'schedule'
                    ? 'border-[#111827] text-[#111827]'
                    : 'border-transparent text-[#6b7487] hover:text-[#111827]'
                }`}
              >
                Daily schedule
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('pending')}
                className={`pb-3 text-[14px] font-medium border-b-2 transition-colors duration-150 flex items-center gap-2 cursor-pointer ${
                  activeTab === 'pending'
                    ? 'border-[#111827] text-[#111827]'
                    : 'border-transparent text-[#6b7487] hover:text-[#111827]'
                }`}
              >
                <span>Pending approvals</span>
                {pendingCount > 0 && (
                  <span className="font-mono text-[12px] text-[#111827] tabular-nums">{pendingCount}</span>
                )}
              </button>
            </div>

            {activeTab === 'schedule' && (
              <>
                <div className="flex items-center justify-between mb-5">
                  <h2 className="text-[16px] font-medium text-[#111827]">Schedule</h2>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handlePrevDay}
                      aria-label="Previous day"
                      className="w-8 h-8 flex items-center justify-center hover:bg-[#eceff4] rounded-[8px] text-[#4b5565] transition-colors duration-150 cursor-pointer"
                    >
                      <ChevronLeft size={16} strokeWidth={1.5} />
                    </button>
                    <div className="relative flex items-center gap-2 h-8 px-3 rounded-[8px] bg-[#f5f7fa] border border-[#111827]/[0.08] cursor-pointer">
                      <CalendarIcon size={14} strokeWidth={1.5} className="text-[#6b7487]" />
                      <span className="font-mono text-[13px] text-[#111827] tabular-nums relative">
                        {formatDate(currentDate)}
                        <input
                          type="date"
                          value={currentDateString}
                          onChange={(e) => {
                            if (e.target.value) setCurrentDate(new Date(e.target.value));
                          }}
                          className="absolute inset-0 opacity-0 cursor-pointer w-full"
                        />
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleNextDay}
                      aria-label="Next day"
                      className="w-8 h-8 flex items-center justify-center hover:bg-[#eceff4] rounded-[8px] text-[#4b5565] transition-colors duration-150 cursor-pointer"
                    >
                      <ChevronRight size={16} strokeWidth={1.5} />
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  {loading ? (
                    <div className="flex justify-center py-12">
                      <div className="w-6 h-6 border-2 border-[#111827] border-t-transparent rounded-full animate-spin" />
                    </div>
                  ) : (
                    (() => {
                      const filteredSchedule = schedule.filter((item) => {
                        const parsed = getBookingDateAndDisplayTime(item.time);
                        return (
                          parsed.date === currentDateString ||
                          (parsed.date === null && currentDateString === getYYYYMMDD(new Date()))
                        );
                      });

                      if (filteredSchedule.length === 0) {
                        return (
                          <div className="text-center py-12 text-[#6b7487] text-[13px] bg-[#f5f7fa] rounded-[10px] border border-[#111827]/[0.06]">
                            No bookings for this date
                          </div>
                        );
                      }

                      return filteredSchedule.map((item) => {
                        const parsed = getBookingDateAndDisplayTime(item.time);
                        const timeParts = parsed.displayTime.split(' - ');
                        const startTime = timeParts[0];
                        const endTime = timeParts[1];

                        return (
                          <div
                            key={item.id}
                            onClick={() => {
                              setSelectedBooking(item);
                              setIsDetailModalOpen(true);
                            }}
                            className="flex flex-col sm:flex-row border border-[#111827]/[0.08] rounded-[10px] overflow-hidden hover:border-[#111827]/20 transition-[border-color] duration-150 cursor-pointer bg-white"
                          >
                            <div className="bg-[#f5f7fa] w-full sm:w-36 p-3.5 flex flex-col justify-center border-b sm:border-b-0 sm:border-r border-[#111827]/[0.08] shrink-0">
                              <span className="font-mono text-[12px] font-medium text-[#111827] tabular-nums">
                                {startTime}
                              </span>
                              {endTime && (
                                <span className="font-mono text-[11px] text-[#6b7487] tabular-nums mt-0.5">
                                  to {endTime}
                                </span>
                              )}
                            </div>

                            <div className="p-4 flex-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div className="min-w-0">
                                <h3 className="font-medium text-[15px] text-[#111827] truncate">{item.title}</h3>
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-[#4b5565] mt-1">
                                  <span className="inline-flex items-center gap-1.5">
                                    <CalendarIcon size={14} strokeWidth={1.5} className="text-[#6b7487]" />
                                    {item.location}
                                  </span>
                                  <span className="inline-flex items-center gap-1.5">
                                    <Users size={14} strokeWidth={1.5} className="text-[#6b7487]" />
                                    {item.organizer}
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <span
                                  className={`px-2 py-0.5 rounded-[6px] text-[12px] font-medium ${
                                    item.status === 'Confirmed'
                                      ? 'bg-[#16a34a]/10 text-[#15803d]'
                                      : item.status === 'Rejected'
                                      ? 'bg-[#dc2626]/10 text-[#dc2626]'
                                      : 'bg-[#d97706]/10 text-[#b45309]'
                                  }`}
                                >
                                  {item.status}
                                </span>

                                {isAdmin && item.status === 'Pending' && (
                                  <div className="flex gap-1.5">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleUpdateStatus(item.id, 'Confirmed');
                                      }}
                                      className="h-7 px-2.5 bg-[#16a34a] hover:bg-[#15803d] text-white text-[12px] font-medium rounded-[6px] transition-colors duration-150 cursor-pointer"
                                    >
                                      Approve
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleUpdateStatus(item.id, 'Rejected');
                                      }}
                                      className="h-7 px-2.5 text-[#dc2626] hover:bg-[#dc2626]/[0.08] text-[12px] font-medium rounded-[6px] transition-colors duration-150 cursor-pointer"
                                    >
                                      Reject
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      });
                    })()
                  )}
                </div>
              </>
            )}

            {activeTab === 'pending' && (
              <div className="space-y-3">
                <h2 className="text-[16px] font-medium text-[#111827] mb-3">Pending requests</h2>
                {loading ? (
                  <div className="flex justify-center py-12">
                    <div className="w-6 h-6 border-2 border-[#111827] border-t-transparent rounded-full animate-spin" />
                  </div>
                ) : (
                  (() => {
                    const pendingBookings = schedule.filter((item) => item.status === 'Pending');

                    if (pendingBookings.length === 0) {
                      return (
                        <div className="text-center py-12 text-[#6b7487] text-[13px] bg-[#f5f7fa] rounded-[10px] border border-[#111827]/[0.06]">
                          No pending booking requests
                        </div>
                      );
                    }

                    return pendingBookings.map((item) => {
                      const parsed = getBookingDateAndDisplayTime(item.time);
                      return (
                        <div
                          key={item.id}
                          onClick={() => {
                            setSelectedBooking(item);
                            setIsDetailModalOpen(true);
                          }}
                          className="flex flex-col sm:flex-row border border-[#111827]/[0.08] rounded-[10px] overflow-hidden hover:border-[#111827]/20 transition-[border-color] duration-150 cursor-pointer bg-white"
                        >
                          <div className="bg-[#f5f7fa] w-full sm:w-40 p-3.5 flex flex-col justify-center border-b sm:border-b-0 sm:border-r border-[#111827]/[0.08] shrink-0">
                            <span className="font-mono text-[12px] font-medium text-[#111827] tabular-nums">
                              {parsed.displayTime}
                            </span>
                            {parsed.date && (
                              <span className="font-mono text-[11px] text-[#6b7487] mt-0.5 tabular-nums">
                                {parsed.date}
                              </span>
                            )}
                          </div>

                          <div className="p-4 flex-1 flex flex-col sm:flex-row justify-between sm:items-center gap-3">
                            <div className="min-w-0">
                              <h3 className="font-medium text-[15px] text-[#111827] truncate">{item.title}</h3>
                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-[#4b5565] mt-1">
                                <span className="inline-flex items-center gap-1.5">
                                  <CalendarIcon size={14} strokeWidth={1.5} className="text-[#6b7487]" />
                                  {item.location}
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                  <Users size={14} strokeWidth={1.5} className="text-[#6b7487]" />
                                  {item.organizer}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <span className="px-2 py-0.5 rounded-[6px] text-[12px] font-medium bg-[#d97706]/10 text-[#b45309]">
                                Pending
                              </span>
                              {isAdmin && (
                                <div className="flex gap-1.5">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleUpdateStatus(item.id, 'Confirmed');
                                    }}
                                    className="h-7 px-2.5 bg-[#16a34a] hover:bg-[#15803d] text-white text-[12px] font-medium rounded-[6px] transition-colors duration-150 cursor-pointer"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleUpdateStatus(item.id, 'Rejected');
                                    }}
                                    className="h-7 px-2.5 text-[#dc2626] hover:bg-[#dc2626]/[0.08] text-[12px] font-medium rounded-[6px] transition-colors duration-150 cursor-pointer"
                                  >
                                    Reject
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    });
                  })()
                )}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <div className="surface-card rounded-[14px] p-5">
            <h2 className="text-[16px] font-medium text-[#111827] pb-3 mb-3 border-b border-[#111827]/[0.08]">
              Summary
            </h2>
            <div className="divide-y divide-[#111827]/[0.06] text-[13px]">
              <div className="py-2.5 flex justify-between items-center">
                <span className="text-[#4b5565]">Total bookings</span>
                <span className="font-mono text-[16px] font-medium text-[#111827] tabular-nums">
                  {schedule.length}
                </span>
              </div>
              <div className="py-2.5 flex justify-between items-center">
                <span className="text-[#4b5565]">Pending approval</span>
                <span className="font-mono text-[16px] font-medium text-[#b45309] tabular-nums">
                  {pendingCount}
                </span>
              </div>
              <div className="py-2.5 flex justify-between items-center">
                <span className="text-[#4b5565]">Available rooms</span>
                <span className="font-mono text-[16px] font-medium text-[#16a34a] tabular-nums">
                  {facilities.filter((f) => f.status === 'Available').length}
                </span>
              </div>
            </div>
          </div>

          <div className="surface-card rounded-[14px] p-5 space-y-3">
            <h2 className="text-[16px] font-medium text-[#111827]">Main Auditorium</h2>
            <p className="text-[13px] text-[#4b5565]">
              Reserve the 500-seat auditorium for tomorrow from 2:00 PM to 5:00 PM.
            </p>
            <button
              type="button"
              onClick={() => {
                setNewBooking({
                  title: 'Event in Main Auditorium',
                  date: getYYYYMMDD(new Date(Date.now() + 24 * 60 * 60 * 1000)),
                  startTime: '14:00',
                  endTime: '17:00',
                  resourceType: 'Facility',
                  resourceId: 'FAC-001',
                  location: 'Main Auditorium',
                  organizer: '',
                });
                setBookingError('');
                setIsSubmitting(false);
                setIsModalOpen(true);
              }}
              className="w-full h-9 rounded-[8px] bg-[#eceff4] hover:bg-[#e2e6ee] text-[#111827] text-[13px] font-medium transition-colors duration-150 cursor-pointer"
            >
              Book auditorium
            </button>
          </div>
        </div>
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setBookingError('');
        }}
        title="New booking"
      >
        <form onSubmit={handleAddBooking} className="space-y-4">
          {bookingError && (
            <div className="bg-[#dc2626]/[0.06] border border-[#dc2626]/20 text-[#dc2626] px-3.5 py-2.5 rounded-[8px] flex items-center gap-2 text-[13px]">
              <AlertCircle size={16} strokeWidth={1.5} className="shrink-0" />
              <span>{bookingError}</span>
            </div>
          )}

          <div>
            <label className="block text-[13px] font-medium text-[#111827] mb-1">Event title</label>
            <input
              required
              type="text"
              value={newBooking.title}
              onChange={(e) => setNewBooking({ ...newBooking, title: e.target.value })}
              className="w-full h-9 px-3 border border-[#111827]/[0.14] rounded-[8px] text-[14px] focus:border-[#111827] outline-none"
              placeholder="AI/ML Guest Lecture"
            />
          </div>

          <div>
            <label className="block text-[13px] font-medium text-[#111827] mb-1">Date</label>
            <input
              required
              type="date"
              value={newBooking.date}
              onChange={(e) => setNewBooking({ ...newBooking, date: e.target.value })}
              className="w-full h-9 px-3 border border-[#111827]/[0.14] rounded-[8px] text-[14px] font-mono tabular-nums focus:border-[#111827] outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[13px] font-medium text-[#111827] mb-1">Resource type</label>
              <select
                value={newBooking.resourceType}
                onChange={(e) =>
                  setNewBooking({ ...newBooking, resourceType: e.target.value, resourceId: '' })
                }
                className="w-full h-9 px-3 border border-[#111827]/[0.14] rounded-[8px] text-[14px] bg-white focus:border-[#111827] outline-none"
              >
                <option value="Facility">Facility</option>
                <option value="Asset">Asset</option>
              </select>
            </div>
            <div>
              <label className="block text-[13px] font-medium text-[#111827] mb-1">Item</label>
              {newBooking.resourceType === 'Facility' ? (
                <select
                  required
                  value={newBooking.resourceId}
                  onChange={(e) => setNewBooking({ ...newBooking, resourceId: e.target.value })}
                  className="w-full h-9 px-3 border border-[#111827]/[0.14] rounded-[8px] text-[14px] bg-white focus:border-[#111827] outline-none"
                >
                  <option value="">Select facility</option>
                  {facilities.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.id})
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  required
                  value={newBooking.resourceId}
                  onChange={(e) => setNewBooking({ ...newBooking, resourceId: e.target.value })}
                  className="w-full h-9 px-3 border border-[#111827]/[0.14] rounded-[8px] text-[14px] bg-white focus:border-[#111827] outline-none"
                >
                  <option value="">Select asset</option>
                  {assets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.id}) Â· {a.location}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[13px] font-medium text-[#111827] mb-1">Organizer / Dept</label>
              <input
                required
                type="text"
                value={newBooking.organizer}
                onChange={(e) => setNewBooking({ ...newBooking, organizer: e.target.value })}
                className="w-full h-9 px-3 border border-[#111827]/[0.14] rounded-[8px] text-[14px] focus:border-[#111827] outline-none"
                placeholder="CSE Dept"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[13px] font-medium text-[#111827] mb-1">Start</label>
                <input
                  required
                  type="time"
                  value={newBooking.startTime}
                  onChange={(e) => setNewBooking({ ...newBooking, startTime: e.target.value })}
                  className="w-full h-9 px-2.5 border border-[#111827]/[0.14] rounded-[8px] text-[13px] font-mono tabular-nums focus:border-[#111827] outline-none"
                />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-[#111827] mb-1">End</label>
                <input
                  required
                  type="time"
                  value={newBooking.endTime}
                  onChange={(e) => setNewBooking({ ...newBooking, endTime: e.target.value })}
                  className="w-full h-9 px-2.5 border border-[#111827]/[0.14] rounded-[8px] text-[13px] font-mono tabular-nums focus:border-[#111827] outline-none"
                />
              </div>
            </div>
          </div>

          <div className="pt-4 flex justify-end gap-2 border-t border-[#111827]/[0.08]">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="h-9 px-4 rounded-[8px] bg-[#eceff4] hover:bg-[#e2e6ee] text-[#111827] text-[13px] font-medium transition-colors duration-150 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !newBooking.resourceId}
              className="h-9 px-4 rounded-[8px] bg-[#111827] hover:bg-[#27272a] text-white text-[13px] font-medium transition-colors duration-150 disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting ? 'Submitting' : 'Request booking'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={isDetailModalOpen}
        onClose={() => setIsDetailModalOpen(false)}
        title="Booking details"
      >
        {selectedBooking &&
          (() => {
            let matchedFacility = selectedBooking.facilityId
              ? facilities.find((f) => f.id === selectedBooking.facilityId)
              : null;
            let matchedAsset = selectedBooking.assetId
              ? assets.find((a) => a.id === selectedBooking.assetId)
              : null;

            if (!matchedFacility && !matchedAsset && selectedBooking.location) {
              const searchStr = selectedBooking.location.toLowerCase();
              matchedFacility = facilities.find(
                (f) => f.name.toLowerCase() === searchStr || f.id.toLowerCase() === searchStr
              );
              if (!matchedFacility) {
                matchedAsset = assets.find(
                  (a) => a.name.toLowerCase() === searchStr || a.id.toLowerCase() === searchStr
                );
              }
            }

            const assetsInFacility = matchedFacility
              ? assets.filter(
                  (a) =>
                    a.location &&
                    (a.location.toLowerCase() === matchedFacility.name.toLowerCase() ||
                      a.location.toLowerCase() === matchedFacility.id.toLowerCase())
                )
              : [];

            return (
              <div className="space-y-5">
                <div className="bg-[#f5f7fa] p-4 rounded-[10px] border border-[#111827]/[0.08] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[12px] text-[#6b7487] tabular-nums">
                      {selectedBooking.id}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-[6px] text-[12px] font-medium ${
                        selectedBooking.status === 'Confirmed'
                          ? 'bg-[#16a34a]/10 text-[#15803d]'
                          : selectedBooking.status === 'Rejected'
                          ? 'bg-[#dc2626]/10 text-[#dc2626]'
                          : 'bg-[#d97706]/10 text-[#b45309]'
                      }`}
                    >
                      {selectedBooking.status}
                    </span>
                  </div>
                  <h3 className="text-[18px] font-medium text-[#111827]">{selectedBooking.title}</h3>
                  <p className="font-mono text-[13px] text-[#4b5565] tabular-nums flex items-center gap-1.5">
                    <Clock size={14} strokeWidth={1.5} className="text-[#6b7487]" />
                    {selectedBooking.time}
                  </p>
                  <p className="text-[13px] text-[#4b5565]">
                    {selectedBooking.organizer}
                    {selectedBooking.organizerEmail ? ` Â· ${selectedBooking.organizerEmail}` : ''}
                  </p>
                </div>

                {matchedFacility && (
                  <div className="border border-[#111827]/[0.08] rounded-[10px] overflow-hidden">
                    {matchedFacility.image && (
                      <div
                        className="w-full h-36 bg-cover bg-center border-b border-[#111827]/[0.08]"
                        style={{ backgroundImage: `url(${matchedFacility.image})` }}
                      />
                    )}
                    <div className="p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-[15px] font-medium text-[#111827]">
                          {matchedFacility.name}
                        </h4>
                        <span className="text-[12px] text-[#4b5565] bg-[#eceff4] px-2 py-0.5 rounded-[6px]">
                          {matchedFacility.type}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-3 text-[13px] bg-[#f5f7fa] p-3 rounded-[8px]">
                        <div>
                          <span className="text-[12px] text-[#6b7487] block">Capacity</span>
                          <span className="font-mono font-medium text-[#111827] tabular-nums">
                            {matchedFacility.capacity} seats
                          </span>
                        </div>
                        <div>
                          <span className="text-[12px] text-[#6b7487] block">Status</span>
                          <span className="font-medium text-[#111827]">{matchedFacility.status}</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {matchedFacility.equipment?.map((eq: string, i: number) => (
                          <span
                            key={i}
                            className="text-[12px] bg-[#eceff4] text-[#4b5565] px-2 py-0.5 rounded-[6px]"
                          >
                            {eq}
                          </span>
                        ))}
                      </div>

                      {assetsInFacility.length > 0 && (
                        <div className="pt-3 border-t border-[#111827]/[0.08]">
                          <span className="text-[12px] font-medium text-[#6b7487] block mb-2">
                            Assets in room
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {assetsInFacility.map((ast: any) => (
                              <div
                                key={ast.id}
                                className="flex items-center gap-2.5 p-2 border border-[#111827]/[0.08] rounded-[8px] bg-[#f5f7fa]/60"
                              >
                                {ast.image ? (
                                  <img src={ast.image} alt={ast.name} className="w-8 h-8 rounded-[6px] object-cover" />
                                ) : (
                                  <div className="w-8 h-8 rounded-[6px] bg-[#eceff4] flex items-center justify-center text-[#4b5565]">
                                    <Monitor size={16} strokeWidth={1.5} />
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <p className="text-[13px] font-medium text-[#111827] truncate">{ast.name}</p>
                                  <p className="text-[12px] text-[#6b7487] truncate">
                                    {ast.category} Â· {ast.status}
                                  </p>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {matchedAsset && (
                  <div className="border border-[#111827]/[0.08] rounded-[10px] overflow-hidden">
                    {matchedAsset.image && (
                      <div
                        className="w-full h-36 bg-cover bg-center border-b border-[#111827]/[0.08]"
                        style={{ backgroundImage: `url(${matchedAsset.image})` }}
                      />
                    )}
                    <div className="p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-[15px] font-medium text-[#111827]">{matchedAsset.name}</h4>
                        <span className="text-[12px] text-[#4b5565] bg-[#eceff4] px-2 py-0.5 rounded-[6px]">
                          {matchedAsset.category}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-[12px] bg-[#f5f7fa] p-3 rounded-[8px]">
                        <div>
                          <span className="text-[#6b7487] block">Location</span>
                          <span className="font-medium text-[#111827]">{matchedAsset.location}</span>
                        </div>
                        <div>
                          <span className="text-[#6b7487] block">Status</span>
                          <span className="font-medium text-[#111827]">{matchedAsset.status}</span>
                        </div>
                        <div>
                          <span className="text-[#6b7487] block">Purchased</span>
                          <span className="font-mono text-[#111827] tabular-nums">
                            {matchedAsset.purchaseDate}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {!matchedFacility && !matchedAsset && (
                  <div className="p-4 bg-[#f5f7fa] rounded-[8px] text-center text-[13px] text-[#6b7487]">
                    No linked facility or asset record for "{selectedBooking.location}"
                  </div>
                )}

                <div className="pt-4 border-t border-[#111827]/[0.08] flex justify-end">
                  <button
                    type="button"
                    onClick={() => setIsDetailModalOpen(false)}
                    className="h-9 px-4 bg-[#eceff4] hover:bg-[#e2e6ee] text-[#111827] rounded-[8px] text-[13px] font-medium transition-colors duration-150 cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            );
          })()}
      </Modal>
    </div>
  );
};

export default Bookings;
