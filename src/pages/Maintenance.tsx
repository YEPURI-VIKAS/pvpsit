import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { Plus, Search, Filter, Download } from 'lucide-react';
import Modal from '../components/ui/Modal';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

type Ticket = {
  id: string;
  title: string;
  location: string;
  priority: string;
  status: string;
  date: string;
  assignedTo: string;
};

const Maintenance = () => {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const { user } = useAuth();
  const location = useLocation();
  const [loading, setLoading] = useState(true);
  const canAddRequest = user?.user_metadata?.role === 'Admin' || user?.user_metadata?.role === 'Faculty / Staff';
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [priorityFilter, setPriorityFilter] = useState(location.state?.priorityFilter || 'All');

  useEffect(() => {
    fetchTickets();
  }, []);

  const fetchTickets = async () => {
    try {
      const data = await api.get<Ticket[]>('/tickets');
      setTickets(data);
    } catch (error) {
      console.error('Error fetching tickets:', error);
    } finally {
      setLoading(false);
    }
  };

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newTicket, setNewTicket] = useState({
    title: '',
    location: '',
    priority: 'Medium',
    assignedTo: 'Unassigned',
  });

  const handleAddRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = `TKT-${Math.floor(Math.random() * 10000)}`;
    const date = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

    const ticketToInsert = {
      id,
      title: newTicket.title,
      location: newTicket.location,
      priority: newTicket.priority,
      status: 'Pending',
      date,
      assignedTo: newTicket.assignedTo,
    };

    try {
      const saved = await api.post<Ticket>('/tickets', ticketToInsert);
      setTickets([saved, ...tickets]);

      if (user?.email && !isAdmin) {
        window.dispatchEvent(
          new CustomEvent('pvpsit_show_toast', {
            detail: {
              title: 'Ticket submitted',
              desc: `${ticketToInsert.title} at ${ticketToInsert.location} has been logged.`,
            },
          })
        );
      }

      setIsModalOpen(false);
      setNewTicket({ title: '', location: '', priority: 'Medium', assignedTo: 'Unassigned' });
    } catch (error) {
      console.error('Error adding ticket:', error);
      alert('Failed to add ticket.');
    }
  };

  const isAdmin = user?.user_metadata?.role === 'Admin';

  const handleUpdateStatus = async (id: string, newStatus: string) => {
    try {
      await api.patch(`/tickets/${id}/status`, { status: newStatus });
      setTickets((prev) => prev.map((t) => (t.id === id ? { ...t, status: newStatus } : t)));

      window.dispatchEvent(
        new CustomEvent('pvpsit_show_toast', {
          detail: { title: 'Status updated', desc: `Ticket ${id} marked ${newStatus}.` },
        })
      );
    } catch (error) {
      console.error('Error updating ticket status:', error);
      alert('Failed to update ticket status.');
    }
  };

  const handleDeleteTicket = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this maintenance ticket?')) return;
    try {
      await api.delete(`/tickets/${id}`);
      setTickets((prev) => prev.filter((t) => t.id !== id));

      if (!isAdmin) {
        window.dispatchEvent(
          new CustomEvent('pvpsit_show_toast', {
            detail: { title: 'Ticket deleted', desc: `Ticket ${id} removed.` },
          })
        );
      }
    } catch (error) {
      console.error('Error deleting ticket:', error);
      alert('Failed to delete ticket.');
    }
  };

  const handleExport = () => {
    const headers = ['Ticket ID', 'Issue', 'Location', 'Priority', 'Status', 'Date', 'Assigned To'];
    const rows = tickets
      .map((t) => `"${t.id}","${t.title}","${t.location}","${t.priority}","${t.status}","${t.date}","${t.assignedTo}"`)
      .join('\n');
    const csvContent = 'data:text/csv;charset=utf-8,' + headers.join(',') + '\n' + rows;
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `maintenance_report_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filteredTickets = tickets.filter(
    (t) =>
      (statusFilter === 'All' || t.status === statusFilter) &&
      (priorityFilter === 'All' || t.priority === priorityFilter) &&
      (t.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.location.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] leading-[1.15] font-medium text-[#111827]">Maintenance</h1>
          <p className="text-[14px] text-[#4b5565] mt-1">Facility repair requests and resolution queue</p>
        </div>
        <div className="flex flex-wrap gap-2.5 w-full sm:w-auto shrink-0">
          <button
            type="button"
            onClick={handleExport}
            className="h-9 px-3.5 rounded-[8px] bg-white border border-[#111827]/[0.12] hover:bg-[#eceff4]/60 text-[#111827] text-[13px] font-medium flex items-center justify-center gap-2 transition-colors duration-150 flex-1 sm:flex-none cursor-pointer"
          >
            <Download size={16} strokeWidth={1.5} className="text-[#4b5565]" />
            <span>Export CSV</span>
          </button>
          {canAddRequest && (
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="h-9 px-4 rounded-[8px] bg-[#111827] hover:bg-[#27272a] active:scale-[0.98] text-white text-[13px] font-medium flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 flex-1 sm:flex-none cursor-pointer"
            >
              <Plus size={16} strokeWidth={1.5} />
              <span>New request</span>
            </button>
          )}
        </div>
      </div>

      <div className="surface-card rounded-[12px] overflow-hidden">
        <div className="p-3 border-b border-[#111827]/[0.08] flex flex-wrap gap-3 items-center justify-between bg-[#f5f7fa]/50">
          <div className="relative flex-1 min-w-[240px]">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6b7487] pointer-events-none"
              size={16}
              strokeWidth={1.5}
            />
            <input
              type="text"
              placeholder="Search tickets"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-9 bg-white border border-[#111827]/[0.1] rounded-[8px] pl-9 pr-3 text-[14px] text-[#111827] placeholder-[#6b7487] outline-none focus:border-[#111827] focus:ring-2 focus:ring-[#111827]/15 transition-[border-color,box-shadow] duration-150"
            />
          </div>
          <div className="flex gap-2.5 flex-wrap">
            <div className="flex items-center gap-2 h-9 px-3 bg-white border border-[#111827]/[0.1] rounded-[8px]">
              <Filter size={15} strokeWidth={1.5} className="text-[#6b7487]" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter by status"
                className="bg-transparent border-none outline-none cursor-pointer text-[13px] font-medium text-[#111827]"
              >
                <option value="All">Status: All</option>
                <option value="Open">Open</option>
                <option value="Pending">Pending</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
                <option value="Resolved">Resolved</option>
              </select>
            </div>
            <div className="flex items-center gap-2 h-9 px-3 bg-white border border-[#111827]/[0.1] rounded-[8px]">
              <Filter size={15} strokeWidth={1.5} className="text-[#6b7487]" />
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                aria-label="Filter by priority"
                className="bg-transparent border-none outline-none cursor-pointer text-[13px] font-medium text-[#111827]"
              >
                <option value="All">Priority: All</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
          </div>
        </div>

        <div className="hidden md:block overflow-x-auto w-full">
          {loading ? (
            <div className="flex justify-center items-center py-20">
              <div className="w-6 h-6 border-2 border-[#111827] border-t-transparent rounded-full animate-spin" />
            </div>
          ) : filteredTickets.length === 0 ? (
            <div className="text-center py-14 text-[#6b7487] text-[14px]">No maintenance tickets found</div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#f5f7fa]/70 text-[#6b7487] text-[12px] font-medium border-b border-[#111827]/[0.08]">
                  <th className="px-4 py-3 whitespace-nowrap">Ticket</th>
                  <th className="px-4 py-3">Issue</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3 whitespace-nowrap">Priority</th>
                  <th className="px-4 py-3 whitespace-nowrap">Status</th>
                  <th className="px-4 py-3">Assigned to</th>
                  <th className="px-4 py-3 whitespace-nowrap">Date</th>
                  {isAdmin && <th className="px-4 py-3 text-right whitespace-nowrap">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#111827]/[0.06] text-[13px]">
                {filteredTickets.map((ticket) => (
                  <tr key={ticket.id} className="hover:bg-[#f5f7fa]/60 transition-colors duration-150">
                    <td className="px-4 py-3.5 font-mono text-[12px] text-[#111827] font-medium tabular-nums whitespace-nowrap">
                      {ticket.id}
                    </td>
                    <td className="px-4 py-3.5 font-medium text-[#111827]">{ticket.title}</td>
                    <td className="px-4 py-3.5 text-[#4b5565]">{ticket.location}</td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-[6px] text-[12px] font-medium ${
                          ticket.priority === 'High'
                            ? 'bg-[#dc2626]/10 text-[#dc2626]'
                            : ticket.priority === 'Medium'
                            ? 'bg-[#d97706]/10 text-[#b45309]'
                            : 'bg-[#16a34a]/10 text-[#15803d]'
                        }`}
                      >
                        {ticket.priority}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-[#111827]">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            ticket.status === 'Pending' || ticket.status === 'Open'
                              ? 'bg-[#d97706]'
                              : ticket.status === 'In Progress'
                              ? 'bg-[#111827]'
                              : 'bg-[#16a34a]'
                          }`}
                        />
                        {ticket.status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-[#4b5565]">{ticket.assignedTo}</td>
                    <td className="px-4 py-3.5 font-mono text-[12px] text-[#6b7487] tabular-nums whitespace-nowrap">
                      {ticket.date}
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-2">
                          {ticket.status !== 'Completed' && ticket.status !== 'Resolved' && (
                            <button
                              type="button"
                              onClick={() => handleUpdateStatus(ticket.id, 'Completed')}
                              className="h-7 px-2.5 bg-[#16a34a] hover:bg-[#15803d] text-white text-[12px] font-medium rounded-[6px] transition-colors duration-150 cursor-pointer"
                            >
                              Mark repaired
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteTicket(ticket.id)}
                            className="h-7 px-2.5 text-[#dc2626] hover:bg-[#dc2626]/[0.08] text-[12px] font-medium rounded-[6px] transition-colors duration-150 cursor-pointer"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="md:hidden">
          {loading ? (
            <div className="flex justify-center items-center py-20">
              <div className="w-6 h-6 border-2 border-[#111827] border-t-transparent rounded-full animate-spin" />
            </div>
          ) : filteredTickets.length === 0 ? (
            <div className="text-center py-12 text-[#6b7487] text-[13px]">No tickets found</div>
          ) : (
            <div className="divide-y divide-[#111827]/[0.06]">
              {filteredTickets.map((ticket) => (
                <div key={ticket.id} className="p-4 space-y-3">
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <span className="font-mono text-[12px] text-[#111827] font-medium tabular-nums">
                        {ticket.id}
                      </span>
                      <h3 className="font-medium text-[14px] text-[#111827] mt-0.5">{ticket.title}</h3>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-[6px] text-[12px] font-medium ${
                        ticket.priority === 'High'
                          ? 'bg-[#dc2626]/10 text-[#dc2626]'
                          : ticket.priority === 'Medium'
                          ? 'bg-[#d97706]/10 text-[#b45309]'
                          : 'bg-[#16a34a]/10 text-[#15803d]'
                      }`}
                    >
                      {ticket.priority}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-y-1.5 text-[12px]">
                    <span className="text-[#6b7487]">Location</span>
                    <span className="text-right text-[#111827] font-medium">{ticket.location}</span>
                    <span className="text-[#6b7487]">Status</span>
                    <span className="text-right text-[#111827]">{ticket.status}</span>
                    <span className="text-[#6b7487]">Assigned to</span>
                    <span className="text-right text-[#4b5565]">{ticket.assignedTo}</span>
                    <span className="text-[#6b7487]">Date</span>
                    <span className="text-right font-mono text-[#6b7487] tabular-nums">{ticket.date}</span>
                  </div>

                  {isAdmin && (
                    <div className="flex gap-2 pt-2 border-t border-[#111827]/[0.06]">
                      {ticket.status !== 'Completed' && ticket.status !== 'Resolved' && (
                        <button
                          type="button"
                          onClick={() => handleUpdateStatus(ticket.id, 'Completed')}
                          className="h-8 px-3 bg-[#16a34a] text-white text-[12px] font-medium rounded-[6px] flex-1 cursor-pointer"
                        >
                          Mark repaired
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteTicket(ticket.id)}
                        className="h-8 px-3 bg-[#dc2626]/[0.08] text-[#dc2626] text-[12px] font-medium rounded-[6px] flex-1 cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="New maintenance request">
        <form onSubmit={handleAddRequest} className="space-y-4">
          <div>
            <label className="block text-[13px] font-medium text-[#111827] mb-1">Issue description</label>
            <input
              required
              type="text"
              value={newTicket.title}
              onChange={(e) => setNewTicket({ ...newTicket, title: e.target.value })}
              className="w-full h-9 px-3 border border-[#111827]/[0.14] rounded-[8px] text-[14px] focus:border-[#111827] outline-none"
              placeholder="Broken projector mount"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[13px] font-medium text-[#111827] mb-1">Location</label>
              <input
                required
                type="text"
                value={newTicket.location}
                onChange={(e) => setNewTicket({ ...newTicket, location: e.target.value })}
                className="w-full h-9 px-3 border border-[#111827]/[0.14] rounded-[8px] text-[14px] focus:border-[#111827] outline-none"
                placeholder="CSE Lab 1"
              />
            </div>
            <div>
              <label className="block text-[13px] font-medium text-[#111827] mb-1">Priority</label>
              <select
                value={newTicket.priority}
                onChange={(e) => setNewTicket({ ...newTicket, priority: e.target.value })}
                className="w-full h-9 px-3 border border-[#111827]/[0.14] rounded-[8px] text-[14px] bg-white focus:border-[#111827] outline-none"
              >
                <option>Low</option>
                <option>Medium</option>
                <option>High</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[13px] font-medium text-[#111827] mb-1">Assign to</label>
            <select
              value={newTicket.assignedTo}
              onChange={(e) => setNewTicket({ ...newTicket, assignedTo: e.target.value })}
              className="w-full h-9 px-3 border border-[#111827]/[0.14] rounded-[8px] text-[14px] bg-white focus:border-[#111827] outline-none"
            >
              <option>Unassigned</option>
              <option>CSE Dept</option>
              <option>ECE Dept</option>
              <option>Mech Dept</option>
              <option>CSM Dept</option>
              <option>CSD Dept</option>
              <option>Civil Dept</option>
            </select>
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
              className="h-9 px-4 rounded-[8px] bg-[#111827] hover:bg-[#27272a] text-white text-[13px] font-medium transition-colors duration-150 cursor-pointer"
            >
              Submit request
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default Maintenance;
