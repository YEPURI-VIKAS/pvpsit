import { useState, useEffect, useRef } from 'react';
import {
  Search,
  Filter,
  Plus,
  MonitorPlay,
  Wind,
  Projector,
  CheckCircle2,
  AlertCircle,
  DoorOpen,
} from 'lucide-react';
import Modal from '../components/ui/Modal';
import { api, uploadImage } from '../lib/api';
import type { BookingItem } from '../lib/types';
import { useAuth } from '../context/AuthContext';

type Facility = {
  id: string;
  name: string;
  type: string;
  capacity: number;
  status: string;
  equipment: string[];
  image?: string;
};

const Facilities = () => {
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [activeBookings, setActiveBookings] = useState<BookingItem[]>([]);
  const { user } = useAuth();
  const isAdmin = user?.user_metadata?.role === 'Admin';
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  const fetchFacilities = async () => {
    try {
      const [facData, bookingsData] = await Promise.all([
        api.get<Facility[]>('/facilities'),
        api.get<BookingItem[]>('/bookings'),
      ]);
      facData.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
      setFacilities(facData);
      setActiveBookings(
        bookingsData.filter(
          (b) => b.status === 'Confirmed' || b.status === 'Approved' || b.status === 'Pending'
        )
      );
    } catch (error) {
      console.error('Error fetching facilities:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get<Facility[]>('/facilities'),
      api.get<BookingItem[]>('/bookings'),
    ])
      .then(([facData, bookingsData]) => {
        if (!active) return;
        facData.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
        setFacilities(facData);
        setActiveBookings(
          bookingsData.filter(
            (b) => b.status === 'Confirmed' || b.status === 'Approved' || b.status === 'Pending'
          )
        );
      })
      .catch((error) => {
        console.error('Error fetching facilities:', error);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const handleAutoUpdate = () => {
      void fetchFacilities();
    };
    window.addEventListener('bookings_auto_updated', handleAutoUpdate);

    return () => {
      active = false;
      window.removeEventListener('bookings_auto_updated', handleAutoUpdate);
    };
  }, []);

  const isBookingNow = (timeStr: string) => {
    if (!timeStr) return false;
    try {
      const regex = /^(\d{2,4}[-/]\d{1,2}[-/]\d{2,4})\s+at\s+(.+?)\s*-\s*(.+)$/i;
      const match = timeStr.match(regex);
      if (!match) return false;
      const dateStr = match[1];
      const startTimeStr = match[2];
      const endTimeStr = match[3];

      let bDate: Date;
      if (dateStr.includes('-')) {
        const parts = dateStr.split('-');
        if (parts[0].length === 4) {
          bDate = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
        } else {
          bDate = new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0]));
        }
      } else {
        const parts = dateStr.split('/');
        if (parts[0].length === 4) {
          bDate = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
        } else {
          bDate = new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0]));
        }
      }

      const now = new Date();
      if (
        bDate.getFullYear() !== now.getFullYear() ||
        bDate.getMonth() !== now.getMonth() ||
        bDate.getDate() !== now.getDate()
      ) {
        return false;
      }

      const parseMinutes = (t: string) => {
        const m = t.match(/(\d+):(\d+)\s*([AP]M)/i);
        if (!m) return 0;
        let h = parseInt(m[1]);
        const min = parseInt(m[2]);
        const ampm = m[3].toUpperCase();
        if (ampm === 'PM' && h < 12) h += 12;
        if (ampm === 'AM' && h === 12) h = 0;
        return h * 60 + min;
      };

      const startMins = parseMinutes(startTimeStr);
      const endMins = parseMinutes(endTimeStr);
      const nowMins = now.getHours() * 60 + now.getMinutes();

      return nowMins >= startMins && nowMins <= endMins;
    } catch {
      return false;
    }
  };

  const getLiveFacilityStatus = (fac: Facility) => {
    if (fac.status === 'Maintenance') return 'Maintenance';
    const hasLiveBooking = activeBookings.some(
      (b) =>
        ((b.facilityId && b.facilityId === fac.id) ||
          (b.location &&
            (b.location.toLowerCase() === fac.name.toLowerCase() ||
              b.location.toLowerCase() === fac.id.toLowerCase()))) &&
        isBookingNow(b.time)
    );
    if (hasLiveBooking) return 'In Use';
    return fac.status;
  };

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newFacility, setNewFacility] = useState<{
    id: string;
    name: string;
    type: string;
    capacity: number | '';
    status: string;
    equipment: string;
    image: string;
  }>({
    id: '',
    name: '',
    type: 'Classroom',
    capacity: 30,
    status: 'Available',
    equipment: '',
    image: '',
  });

  const [selectedFacility, setSelectedFacility] = useState<Facility | null>(null);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [isBookModalOpen, setIsBookModalOpen] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [bookingEvent, setBookingEvent] = useState('');
  const [bookingDate, setBookingDate] = useState('');
  const [bookingStartTime, setBookingStartTime] = useState('');
  const [bookingEndTime, setBookingEndTime] = useState('');
  const [bookingSuccess, setBookingSuccess] = useState(false);
  const [bookingError, setBookingError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleAddFacilityFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploading(true);
      const url = await uploadImage(file);
      setNewFacility((prev) => ({ ...prev, image: url }));
    } catch (err: unknown) {
      console.error(err);
      alert('Upload failed: ' + (err instanceof Error ? err.message : 'Unknown error'));
    } finally {
      setUploading(false);
    }
  };

  const handleEditFacilityFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploading(true);
      const url = await uploadImage(file);
      if (selectedFacility) {
        const updated = await api.patch<Facility>(`/facilities/${selectedFacility.id}`, {
          ...selectedFacility,
          image: url,
        });
        setFacilities((prev) => prev.map((f) => (f.id === selectedFacility.id ? updated : f)));
        setSelectedFacility(updated);
        window.dispatchEvent(
          new CustomEvent('pvpsit_show_toast', {
            detail: { title: 'Photo updated', desc: `Updated photo for ${selectedFacility.name}` },
          })
        );
      }
    } catch (err: unknown) {
      console.error(err);
      alert('Upload failed: ' + (err instanceof Error ? err.message : 'Unknown error'));
    } finally {
      setUploading(false);
    }
  };

  const handleAddFacility = async (e: React.FormEvent) => {
    e.preventDefault();
    const equipmentArray = newFacility.equipment
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item);

    const facilityToInsert = {
      id: newFacility.id,
      name: newFacility.name,
      type: newFacility.type,
      capacity:
        typeof newFacility.capacity === 'number' && !Number.isNaN(newFacility.capacity)
          ? newFacility.capacity
          : 1,
      status: newFacility.status,
      equipment: equipmentArray.length > 0 ? equipmentArray : ['None'],
      image: newFacility.image,
    };

    try {
      const saved = await api.post<Facility>('/facilities', facilityToInsert);
      setFacilities([...facilities, saved]);
      setIsAddModalOpen(false);
      setNewFacility({
        id: '',
        name: '',
        type: 'Classroom',
        capacity: 30,
        status: 'Available',
        equipment: '',
        image: '',
      });
    } catch (error) {
      console.error('Error adding facility:', error);
      alert('Failed to add facility.');
    }
  };

  const handleDeleteFacility = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this facility?')) return;
    try {
      await api.delete(`/facilities/${id}`);
      setFacilities((prev) => prev.filter((f) => f.id !== id));

      window.dispatchEvent(
        new CustomEvent('pvpsit_show_toast', {
          detail: { title: 'Facility removed', desc: `Facility ${id} has been removed.` },
        })
      );
    } catch (error) {
      console.error('Error deleting facility:', error);
      alert('Failed to delete facility.');
    }
  };

  const handleViewDetails = (facility: Facility) => {
    setSelectedFacility(facility);
    setIsViewModalOpen(true);
  };

  const submittingRef = useRef(false);

  const handleBookNow = (facility: Facility) => {
    setSelectedFacility(facility);
    setBookingEvent('');
    setBookingDate(new Date().toISOString().split('T')[0]);
    setBookingStartTime('');
    setBookingEndTime('');
    setBookingSuccess(false);
    setBookingError('');
    setIsSubmitting(false);
    submittingRef.current = false;
    setIsBookModalOpen(true);
  };

  const submitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || submittingRef.current) return;
    if (selectedFacility?.status === 'Maintenance') {
      setBookingError('Cannot book a facility currently under maintenance.');
      return;
    }
    if (selectedFacility?.status === 'In Use') {
      setBookingError('Facility is currently in use. Select a different time.');
      return;
    }

    if (bookingStartTime && bookingEndTime) {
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

      const startMins = getMinutes(bookingStartTime);
      const endMins = getMinutes(bookingEndTime);

      if (startMins >= endMins) {
        setBookingError('End time must be after the start time.');
        return;
      }
    }

    setIsSubmitting(true);
    submittingRef.current = true;
    try {
      const id = `BKG-${Math.floor(Math.random() * 10000)}`;

      const formatTime = (time24: string) => {
        if (!time24) return '';
        const [hours, minutes] = time24.split(':');
        const h = parseInt(hours);
        const ampm = h >= 12 ? 'PM' : 'AM';
        const h12 = h % 12 || 12;
        return `${h12.toString().padStart(2, '0')}:${minutes} ${ampm}`;
      };
      const timeString = `${bookingDate} at ${formatTime(bookingStartTime)} - ${formatTime(bookingEndTime)}`;

      await api.post('/bookings', {
        id,
        title: bookingEvent,
        time: timeString,
        location: selectedFacility?.name || '',
        facilityId: selectedFacility?.id || '',
        organizer: user?.user_metadata?.full_name || 'Staff Member',
        organizerEmail: user?.email || '',
        status: 'Pending',
      });

      if (user?.email) {
        localStorage.setItem(`pvpsit_booking_owner_${id}`, user.email);
        localStorage.setItem(`pvpsit_booking_owner_role_${id}`, user?.user_metadata?.role || 'Student');

        const knownStatusKey = `pvpsit_known_booking_statuses_${user.email.toLowerCase()}`;
        try {
          const knownMap = JSON.parse(localStorage.getItem(knownStatusKey) || '{}');
          knownMap[String(id)] = 'Pending';
          localStorage.setItem(knownStatusKey, JSON.stringify(knownMap));
        } catch {
          // ignore localStorage parse errors
        }

        window.dispatchEvent(
          new CustomEvent('pvpsit_show_toast', {
            detail: {
              title: 'Booking submitted',
              desc: `Request for ${selectedFacility?.name || 'facility'} is pending approval.`,
            },
          })
        );
      }

      setBookingError('');
      setBookingSuccess(true);

      setTimeout(() => {
        setIsBookModalOpen(false);
        setBookingSuccess(false);
        submittingRef.current = false;
      }, 2200);
    } catch (error: unknown) {
      console.error('Error adding booking:', error);
      setBookingError(error instanceof Error ? error.message : 'Failed to save booking.');
      submittingRef.current = false;
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredFacilities = facilities.filter((f) => {
    const liveStatus = getLiveFacilityStatus(f);
    return (
      (statusFilter === 'All' || liveStatus === statusFilter) &&
      (f.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        f.id.toLowerCase().includes(searchQuery.toLowerCase()))
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] leading-[1.15] font-medium text-[#111827]">Facilities</h1>
          <p className="text-[14px] text-[#4b5565] mt-1">
            Campus classrooms, labs, and seminar halls
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            className="h-9 px-4 rounded-[8px] bg-[#111827] hover:bg-[#27272a] active:scale-[0.98] text-white text-[14px] font-medium flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 cursor-pointer shrink-0"
          >
            <Plus size={16} strokeWidth={1.5} />
            <span>Add facility</span>
          </button>
        )}
      </div>

      <div className="surface-card p-3 rounded-[12px] flex flex-wrap gap-3 items-center justify-between">
        <div className="relative flex-1 min-w-[240px]">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6b7487] pointer-events-none"
            size={16}
            strokeWidth={1.5}
          />
          <input
            type="text"
            placeholder="Search rooms"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full h-9 bg-[#f5f7fa] border border-[#111827]/[0.08] rounded-[8px] pl-9 pr-3 text-[14px] text-[#111827] placeholder-[#6b7487] outline-none focus:bg-white focus:border-[#111827] focus:ring-2 focus:ring-[#111827]/15 transition-[background-color,border-color,box-shadow] duration-150"
          />
        </div>

        <div className="flex items-center gap-2 h-9 px-3 bg-[#f5f7fa] border border-[#111827]/[0.08] rounded-[8px] text-[#4b5565]">
          <Filter size={16} strokeWidth={1.5} className="text-[#6b7487]" />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="bg-transparent border-none outline-none cursor-pointer text-[13px] font-medium text-[#111827]"
          >
            <option value="All">All statuses</option>
            <option value="Available">Available</option>
            <option value="In Use">In Use</option>
            <option value="Maintenance">Maintenance</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center items-center py-20">
          <div className="w-6 h-6 border-2 border-[#111827] border-t-transparent rounded-full animate-spin" />
        </div>
      ) : filteredFacilities.length === 0 ? (
        <div className="surface-card rounded-[12px] py-16 text-center text-[#6b7487] text-[14px]">
          No facilities match your filter
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredFacilities.map((facility) => {
            const currentStatus = getLiveFacilityStatus(facility);
            const activeBkg =
              currentStatus === 'In Use'
                ? activeBookings.find(
                    (b) =>
                      (b.facilityId && b.facilityId === facility.id) ||
                      (b.location &&
                        (b.location.toLowerCase() === facility.name.toLowerCase() ||
                          b.location.toLowerCase() === facility.id.toLowerCase()))
                  )
                : null;
            const endMatch = activeBkg?.time ? activeBkg.time.match(/-\s+(.+)$/) : null;
            const endTime = endMatch ? endMatch[1] : activeBkg?.time;

            return (
              <div
                key={facility.id}
                className="surface-card rounded-[12px] overflow-hidden hover:border-[#111827]/20 transition-[border-color] duration-150 flex flex-col h-full"
              >
                {facility.image ? (
                  <div
                    className="h-32 relative p-4 flex items-end justify-between bg-cover bg-center border-b border-[#111827]/[0.08]"
                    style={{
                      backgroundImage: `linear-gradient(to bottom, rgba(17,24,39,0.08), rgba(17,24,39,0.72)), url(${facility.image})`,
                    }}
                  >
                    <h3 className="text-[18px] leading-6 font-medium text-white truncate">
                      {facility.name}
                    </h3>
                    <span className="text-[12px] font-medium text-white bg-[#111827]/65 px-2.5 py-0.5 rounded-[6px] shrink-0">
                      {facility.type}
                    </span>
                  </div>
                ) : (
                  <div className="px-5 pt-5 pb-4 border-b border-[#111827]/[0.08] bg-[#eceff4]/45 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span className="font-mono text-[12px] text-[#6b7487] tabular-nums block">
                        {facility.id}
                      </span>
                      <h3 className="text-[17px] leading-6 font-medium text-[#111827] mt-0.5 truncate">
                        {facility.name}
                      </h3>
                    </div>
                    <span className="text-[12px] font-medium text-[#4b5565] bg-white border border-[#111827]/[0.08] px-2.5 py-0.5 rounded-[6px] shrink-0">
                      {facility.type}
                    </span>
                  </div>
                )}

                <div className="p-5 flex-1 flex flex-col gap-4">
                  <div className="grid grid-cols-3 gap-3 text-[13px]">
                    <div>
                      <span className="text-[12px] text-[#6b7487] block">Room</span>
                      <span className="font-mono text-[13px] font-medium text-[#111827] tabular-nums">
                        {facility.id}
                      </span>
                    </div>
                    <div>
                      <span className="text-[12px] text-[#6b7487] block">Capacity</span>
                      <span className="font-mono text-[13px] font-medium text-[#111827] tabular-nums">
                        {facility.capacity}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[12px] text-[#6b7487] block">Status</span>
                      <span className="inline-flex items-center justify-end gap-1.5 font-medium text-[13px] text-[#111827]">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            currentStatus === 'Available'
                              ? 'bg-[#16a34a]'
                              : currentStatus === 'In Use'
                              ? 'bg-[#111827]'
                              : 'bg-[#dc2626]'
                          }`}
                        />
                        {currentStatus}
                      </span>
                      {currentStatus === 'In Use' && (
                        <span className="font-mono text-[11px] text-[#111827] block mt-0.5 tabular-nums">
                          {endTime ? `Until ${endTime}` : 'Scheduled'}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#111827]/[0.06] flex-1">
                    <span className="text-[12px] text-[#6b7487] block mb-2">Equipment</span>
                    <div className="flex flex-wrap gap-1.5">
                      {facility.equipment?.map((eq, i) => (
                        <span
                          key={i}
                          className="inline-flex items-center gap-1.5 bg-[#eceff4] text-[#4b5565] px-2.5 py-1 rounded-[6px] text-[12px]"
                        >
                          {eq.includes('AC') && <Wind size={14} strokeWidth={1.5} className="text-[#6b7487]" />}
                          {eq.includes('Projector') && (
                            <Projector size={14} strokeWidth={1.5} className="text-[#6b7487]" />
                          )}
                          {eq.includes('PC') && (
                            <MonitorPlay size={14} strokeWidth={1.5} className="text-[#6b7487]" />
                          )}
                          {eq}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="px-5 py-3 border-t border-[#111827]/[0.08] bg-[#f5f7fa]/60 flex items-center justify-between gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleViewDetails(facility)}
                    className="text-[13px] font-medium text-[#4b5565] hover:text-[#111827] transition-colors duration-150 cursor-pointer"
                  >
                    View details
                  </button>
                  <div className="flex items-center gap-2">
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => handleDeleteFacility(facility.id)}
                        className="h-8 px-2.5 rounded-[6px] text-[13px] font-medium text-[#dc2626] hover:bg-[#dc2626]/[0.08] transition-colors duration-150 cursor-pointer"
                      >
                        Delete
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleBookNow(facility)}
                      className="h-8 px-3.5 rounded-[8px] bg-[#111827] hover:bg-[#27272a] active:scale-[0.98] text-white text-[13px] font-medium transition-[background-color,transform] duration-150 cursor-pointer"
                    >
                      Book room
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} title="Add facility">
        <form onSubmit={handleAddFacility} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[13px] font-medium text-[#111827] mb-1">Room ID</label>
              <input
                required
                type="text"
                value={newFacility.id}
                onChange={(e) => setNewFacility({ ...newFacility, id: e.target.value })}
                className="w-full h-9 px-3 border border-[#111827]/[0.14] rounded-[8px] text-[14px] focus:border-[#111827] focus:ring-2 focus:ring-[#111827]/15 outline-none"
                placeholder="FAC-102"
              />
            </div>
            <div>
              <label className="block text-[13px] font-medium text-[#111827] mb-1">Facility name</label>
              <input
                required
                type="text"
                value={newFacility.name}
                onChange={(e) => setNewFacility({ ...newFacility, name: e.target.value })}
                className="w-full h-9 px-3 border border-[#111827]/[0.14] rounded-[8px] text-[14px] focus:border-[#111827] focus:ring-2 focus:ring-[#111827]/15 outline-none"
                placeholder="Chemistry Lab"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[13px] font-medium text-[#111827] mb-1">Type</label>
              <select
                value={newFacility.type}
                onChange={(e) => setNewFacility({ ...newFacility, type: e.target.value })}
                className="w-full h-9 px-3 border border-[#111827]/[0.14] rounded-[8px] text-[14px] bg-white focus:border-[#111827] outline-none"
              >
                <option>Classroom</option>
                <option>Computer Lab</option>
                <option>Electronics Lab</option>
                <option>Seminar Hall</option>
                <option>Workshop</option>
              </select>
            </div>
            <div>
              <label className="block text-[13px] font-medium text-[#111827] mb-1">Capacity</label>
              <input
                required
                type="number"
                min="1"
                value={newFacility.capacity}
                onChange={(e) => {
                  const val = e.target.value;
                  setNewFacility({
                    ...newFacility,
                    capacity: val === '' ? '' : parseInt(val, 10),
                  });
                }}
                className="w-full h-9 px-3 border border-[#111827]/[0.14] rounded-[8px] text-[14px] font-mono tabular-nums focus:border-[#111827] outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[13px] font-medium text-[#111827] mb-1">
              Equipment (comma separated)
            </label>
            <input
              type="text"
              value={newFacility.equipment}
              onChange={(e) => setNewFacility({ ...newFacility, equipment: e.target.value })}
              className="w-full h-9 px-3 border border-[#111827]/[0.14] rounded-[8px] text-[14px] focus:border-[#111827] outline-none"
              placeholder="AC, Projector, Whiteboard"
            />
          </div>

          <div>
            <label className="block text-[13px] font-medium text-[#111827] mb-1">Facility photo</label>
            <input
              type="file"
              accept="image/*"
              onChange={handleAddFacilityFileChange}
              className="w-full px-3 py-2 border border-[#111827]/[0.14] rounded-[8px] text-[13px] bg-white outline-none"
            />
            {uploading && <p className="text-[12px] text-[#111827] mt-1">Uploading image</p>}
            {newFacility.image && <p className="text-[12px] text-[#16a34a] mt-1">Image uploaded</p>}
          </div>

          <div className="pt-4 flex justify-end gap-2 border-t border-[#111827]/[0.08]">
            <button
              type="button"
              onClick={() => setIsAddModalOpen(false)}
              className="h-9 px-4 rounded-[8px] bg-[#eceff4] hover:bg-[#e2e6ee] text-[#111827] text-[13px] font-medium transition-colors duration-150 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-9 px-4 rounded-[8px] bg-[#111827] hover:bg-[#27272a] text-white text-[13px] font-medium transition-colors duration-150 cursor-pointer"
            >
              Add facility
            </button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={isViewModalOpen} onClose={() => setIsViewModalOpen(false)} title="Facility details">
        {selectedFacility && (
          <div className="space-y-5">
            {selectedFacility.image && (
              <div
                className="w-full h-44 rounded-[10px] overflow-hidden border border-[#111827]/[0.08] bg-cover bg-center"
                style={{ backgroundImage: `url(${selectedFacility.image})` }}
              />
            )}

            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-[10px] bg-[#eceff4] border border-[#111827]/[0.08] flex items-center justify-center shrink-0">
                <DoorOpen size={18} strokeWidth={1.5} className="text-[#111827]" />
              </div>
              <div>
                <h3 className="text-[18px] font-medium text-[#111827]">{selectedFacility.name}</h3>
                <p className="text-[13px] text-[#6b7487]">
                  <span className="font-mono tabular-nums">{selectedFacility.id}</span> · {selectedFacility.type}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 bg-[#f5f7fa] p-4 rounded-[10px] border border-[#111827]/[0.08] text-[13px]">
              <div>
                <p className="text-[12px] text-[#6b7487]">Capacity</p>
                <p className="font-mono font-medium text-[#111827] tabular-nums mt-0.5">
                  {selectedFacility.capacity} seats
                </p>
              </div>
              <div>
                <p className="text-[12px] text-[#6b7487]">Status</p>
                <p className="font-medium text-[#111827] mt-0.5">{selectedFacility.status}</p>
              </div>
            </div>

            <div>
              <h4 className="text-[13px] font-medium text-[#111827] mb-2">Installed equipment</h4>
              <div className="flex flex-wrap gap-1.5">
                {selectedFacility.equipment?.map((eq, i) => (
                  <span
                    key={i}
                    className="bg-[#eceff4] text-[#4b5565] px-2.5 py-1 rounded-[6px] text-[12px]"
                  >
                    {eq}
                  </span>
                ))}
              </div>
            </div>

            {isAdmin && (
              <div className="pt-4 border-t border-[#111827]/[0.08] space-y-1.5">
                <label className="block text-[13px] font-medium text-[#111827]">Update photo</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleEditFacilityFileChange}
                  className="w-full px-3 py-2 border border-[#111827]/[0.14] rounded-[8px] text-[13px] bg-white outline-none"
                />
                {uploading && <p className="text-[12px] text-[#111827]">Uploading image</p>}
              </div>
            )}

            <div className="pt-4 flex justify-end border-t border-[#111827]/[0.08]">
              <button
                type="button"
                onClick={() => {
                  setIsViewModalOpen(false);
                  handleBookNow(selectedFacility);
                }}
                className="h-9 px-4 rounded-[8px] bg-[#111827] hover:bg-[#27272a] text-white text-[13px] font-medium transition-colors duration-150 cursor-pointer"
              >
                Book this room
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={isBookModalOpen}
        onClose={() => setIsBookModalOpen(false)}
        title={`Book ${selectedFacility?.name}`}
      >
        {bookingSuccess ? (
          <div className="text-center py-6 space-y-3">
            <div className="mx-auto w-10 h-10 rounded-[10px] bg-[#16a34a]/10 flex items-center justify-center">
              <CheckCircle2 size={20} strokeWidth={1.5} className="text-[#16a34a]" />
            </div>
            <h3 className="text-[16px] font-medium text-[#111827]">Booking requested</h3>
            <p className="text-[13px] text-[#4b5565]">
              Your request for {selectedFacility?.name} was submitted for approval.
            </p>
          </div>
        ) : (
          <form onSubmit={submitBooking} className="space-y-4">
            {bookingError && (
              <div className="bg-[#dc2626]/[0.06] border border-[#dc2626]/20 text-[#dc2626] px-3.5 py-2.5 rounded-[8px] flex items-start gap-2 text-[13px]">
                <AlertCircle size={16} strokeWidth={1.5} className="shrink-0 mt-0.5" />
                <span>{bookingError}</span>
              </div>
            )}

            <div className="bg-[#f5f7fa] p-3.5 rounded-[8px] border border-[#111827]/[0.08] text-[13px] text-[#4b5565]">
              Booking <span className="font-medium text-[#111827]">{selectedFacility?.name}</span> (
              <span className="font-mono tabular-nums">{selectedFacility?.id}</span>) · max{' '}
              <span className="font-mono tabular-nums">{selectedFacility?.capacity}</span> seats
            </div>

            <div>
              <label className="block text-[13px] font-medium text-[#111827] mb-1">Event title</label>
              <input
                required
                type="text"
                value={bookingEvent}
                onChange={(e) => setBookingEvent(e.target.value)}
                className="w-full h-9 px-3 border border-[#111827]/[0.14] rounded-[8px] text-[14px] focus:border-[#111827] outline-none"
                placeholder="Guest lecture"
              />
            </div>

            <div>
              <label className="block text-[13px] font-medium text-[#111827] mb-1">Date</label>
              <input
                required
                type="date"
                value={bookingDate}
                onChange={(e) => setBookingDate(e.target.value)}
                className="w-full h-9 px-3 border border-[#111827]/[0.14] rounded-[8px] text-[14px] font-mono tabular-nums focus:border-[#111827] outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-[13px] font-medium text-[#111827] mb-1">Start time</label>
                <input
                  required
                  type="time"
                  value={bookingStartTime}
                  onChange={(e) => setBookingStartTime(e.target.value)}
                  className="w-full h-9 px-3 border border-[#111827]/[0.14] rounded-[8px] text-[14px] font-mono tabular-nums focus:border-[#111827] outline-none"
                />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-[#111827] mb-1">End time</label>
                <input
                  required
                  type="time"
                  value={bookingEndTime}
                  onChange={(e) => setBookingEndTime(e.target.value)}
                  className="w-full h-9 px-3 border border-[#111827]/[0.14] rounded-[8px] text-[14px] font-mono tabular-nums focus:border-[#111827] outline-none"
                />
              </div>
            </div>

            <div className="pt-4 flex justify-end gap-2 border-t border-[#111827]/[0.08]">
              <button
                type="button"
                onClick={() => setIsBookModalOpen(false)}
                className="h-9 px-4 rounded-[8px] bg-[#eceff4] hover:bg-[#e2e6ee] text-[#111827] text-[13px] font-medium transition-colors duration-150 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="h-9 px-4 rounded-[8px] bg-[#111827] hover:bg-[#27272a] text-white text-[13px] font-medium transition-colors duration-150 disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? 'Submitting' : 'Submit booking'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};

export default Facilities;
