import { useState, useEffect, useCallback, Fragment } from 'react';
import {
  Search,
  Filter,
  Trash2,
  Shield,
  Users,
  Clock,
  ChevronDown,
  ChevronUp,
  X,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

interface User {
  id: string | number;
  email: string;
  fullName: string;
  avatarUrl?: string;
  role: string;
  createdAt?: string;
  lastLogin?: string;
}

interface LoginEntry {
  id: number;
  userId: string | number;
  email: string;
  timestamp: string;
  action: string;
  ipAddress?: string;
}

const ROLES = ['Student', 'Faculty / Staff', 'Admin'];

const UserManagement = () => {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [loginHistory, setLoginHistory] = useState<LoginEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('All');
  const [expandedUserId, setExpandedUserId] = useState<string | number | null>(null);
  const [deleteModal, setDeleteModal] = useState<{ open: boolean; user: User | null }>({
    open: false,
    user: null,
  });
  const [actionLoading, setActionLoading] = useState<string | number | null>(null);
  const [toast, setToast] = useState<{ show: boolean; message: string; type: 'success' | 'error' }>({
    show: false,
    message: '',
    type: 'success',
  });

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ show: true, message, type });
    setTimeout(() => setToast((prev) => ({ ...prev, show: false })), 3000);
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [usersData, historyData] = await Promise.all([
        api.get<User[]>('/users'),
        api.get<LoginEntry[]>('/login-history'),
      ]);
      setUsers(Array.isArray(usersData) ? usersData : []);
      setLoginHistory(Array.isArray(historyData) ? historyData : []);
    } catch (err) {
      console.error('Failed to fetch user data:', err);
      showToast('Failed to load user data', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleRoleChange = async (userId: string | number, newRole: string) => {
    if (newRole === 'Admin') {
      const currentAdminCount = users.filter((u) => u.role === 'Admin').length;
      const targetUser = users.find((u) => u.id === userId);
      const isAlreadyAdmin = targetUser?.role === 'Admin';

      if (!isAlreadyAdmin && currentAdminCount >= 3) {
        showToast('Maximum of 3 Admin accounts allowed', 'error');
        return;
      }
    }

    setActionLoading(userId);
    try {
      await api.patch(`/users/${userId}/role`, { role: newRole });
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, role: newRole } : u)));
      showToast(`Role updated to ${newRole}`);
    } catch (err: any) {
      showToast(err.message || 'Failed to update role', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteModal.user) return;
    const userId = deleteModal.user.id;
    setActionLoading(userId);
    try {
      await api.delete(`/users/${userId}`);
      setUsers((prev) => prev.filter((u) => u.id !== userId));
      setDeleteModal({ open: false, user: null });
      showToast('User removed');
    } catch (err: any) {
      showToast(err.message || 'Failed to delete user', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const toggleExpand = (userId: string | number) => {
    setExpandedUserId((prev) => (prev === userId ? null : userId));
  };

  const getUserLoginHistory = (user: User) => {
    return loginHistory.filter(
      (entry) =>
        String(entry.userId) === String(user.id) ||
        (entry.email && user.email && entry.email.toLowerCase() === user.email.toLowerCase())
    );
  };

  const formatLastLogin = (u: User, userHistory: LoginEntry[]) => {
    const rawTime = u.lastLogin || userHistory[0]?.timestamp;
    if (!rawTime) return 'Never';
    try {
      const d = new Date(rawTime);
      if (isNaN(d.getTime())) return 'Never';
      return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
    } catch {
      return 'Never';
    }
  };

  const filteredUsers = users.filter((u) => {
    const matchesSearch =
      u.fullName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.email?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesRole = roleFilter === 'All' || u.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  const totalUsers = users.length;
  const adminCount = users.filter((u) => u.role === 'Admin').length;
  const facultyCount = users.filter((u) => u.role === 'Faculty / Staff').length;
  const studentCount = users.filter((u) => u.role === 'Student').length;

  const statCards = [
    { label: 'Total users', value: totalUsers, icon: Users },
    { label: 'Admins', value: adminCount, icon: Shield },
    { label: 'Faculty', value: facultyCount, icon: Users },
    { label: 'Students', value: studentCount, icon: Users },
  ];

  if (currentUser?.user_metadata?.role !== 'Admin') {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center">
        <Shield size={24} strokeWidth={1.5} className="text-[#dc2626] mb-3" />
        <h2 className="text-[18px] font-medium text-[#111827] mb-1">Access denied</h2>
        <p className="text-[#6b7487] text-[13px]">Administrator access is required to view this page.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {toast.show && (
        <div className="fixed top-16 right-6 z-50 surface-floating px-4 py-3 rounded-[10px] flex items-center gap-2.5 animate-menu-enter">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              toast.type === 'success' ? 'bg-[#16a34a]' : 'bg-[#dc2626]'
            }`}
          />
          <span className="text-[13px] font-medium text-[#111827]">{toast.message}</span>
        </div>
      )}

      <div>
        <h1 className="text-[28px] leading-[1.15] font-medium text-[#111827]">User management</h1>
        <p className="text-[14px] text-[#4b5565] mt-1">Accounts, roles, and sign-in history</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {statCards.map((stat, idx) => (
          <div key={idx} className="surface-card p-5 rounded-[12px] flex items-center justify-between">
            <div>
              <p className="text-[13px] text-[#4b5565]">{stat.label}</p>
              <p className="text-[26px] leading-none font-medium text-[#111827] tabular-nums mt-2">
                {loading ? '--' : stat.value}
              </p>
            </div>
            <stat.icon size={16} strokeWidth={1.5} className="text-[#6b7487]" />
          </div>
        ))}
      </div>

      <div className="surface-card rounded-[12px] overflow-hidden">
        <div className="p-3 border-b border-[#111827]/[0.08] flex flex-col md:flex-row justify-between items-center gap-3 bg-[#f5f7fa]/50">
          <div className="relative w-full md:w-80">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6b7487] pointer-events-none"
              size={16}
              strokeWidth={1.5}
            />
            <input
              type="text"
              placeholder="Search users"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-9 bg-white border border-[#111827]/[0.1] rounded-[8px] pl-9 pr-3 text-[14px] text-[#111827] placeholder-[#6b7487] outline-none focus:border-[#111827] focus:ring-2 focus:ring-[#111827]/15"
            />
          </div>
          <div className="flex items-center gap-2 h-9 px-3 bg-white border border-[#111827]/[0.1] rounded-[8px] w-full md:w-auto">
            <Filter size={15} strokeWidth={1.5} className="text-[#6b7487]" />
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              aria-label="Filter by role"
              className="bg-transparent border-none outline-none cursor-pointer text-[13px] font-medium text-[#111827] flex-1"
            >
              <option value="All">All roles</option>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="p-16 text-center">
            <div className="w-6 h-6 border-2 border-[#111827] border-t-transparent rounded-full animate-spin mx-auto" />
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-16 text-center space-y-2">
            <Users size={20} strokeWidth={1.5} className="text-[#6b7487] mx-auto" />
            <h3 className="font-medium text-[15px] text-[#111827]">No users found</h3>
            <p className="text-[#6b7487] text-[13px]">
              {searchQuery || roleFilter !== 'All' ? 'Try adjusting your filters.' : 'No user accounts exist.'}
            </p>
          </div>
        ) : (
          <div className="hidden md:block overflow-x-auto w-full">
            <table className="w-full whitespace-nowrap min-w-[700px] text-left">
              <thead>
                <tr className="bg-[#f5f7fa]/70 border-b border-[#111827]/[0.08] text-[12px] font-medium text-[#6b7487]">
                  <th className="px-5 py-3">Name</th>
                  <th className="px-5 py-3">Email</th>
                  <th className="px-5 py-3">Role</th>
                  <th className="px-5 py-3">Last login</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#111827]/[0.06] text-[13px]">
                {filteredUsers.map((u) => {
                  const isExpanded = expandedUserId === u.id;
                  const userHistory = getUserLoginHistory(u);
                  const isSelf = String(currentUser?.id) === String(u.id);
                  const initials = u.fullName
                    ? u.fullName
                        .split(' ')
                        .map((n) => n[0])
                        .join('')
                        .toUpperCase()
                        .slice(0, 2)
                    : '?';

                  return (
                    <Fragment key={u.id}>
                      <tr
                        onClick={() => toggleExpand(u.id)}
                        className="hover:bg-[#f5f7fa]/60 transition-colors duration-150 cursor-pointer"
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-[8px] bg-[#eceff4] border border-[#111827]/[0.08] flex items-center justify-center text-[#111827] text-[12px] font-medium shrink-0 overflow-hidden">
                              {u.avatarUrl ? (
                                <img src={u.avatarUrl} alt={u.fullName} className="w-full h-full object-cover" />
                              ) : (
                                initials
                              )}
                            </div>
                            <span className="font-medium text-[#111827]">{u.fullName || 'Unnamed'}</span>
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-[#4b5565]">{u.email}</td>
                        <td className="px-5 py-3.5">
                          <select
                            value={u.role}
                            onChange={(e) => {
                              e.stopPropagation();
                              handleRoleChange(u.id, e.target.value);
                            }}
                            onClick={(e) => e.stopPropagation()}
                            disabled={isSelf || actionLoading === u.id}
                            className="h-8 px-2.5 text-[12px] font-medium rounded-[6px] border border-[#111827]/[0.12] bg-white text-[#111827] cursor-pointer outline-none focus:border-[#111827] disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {ROLES.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-5 py-3.5 font-mono text-[12px] text-[#6b7487] tabular-nums">
                          {formatLastLogin(u, userHistory)}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center justify-end gap-1.5">
                            {!isSelf && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setDeleteModal({ open: true, user: u });
                                }}
                                disabled={actionLoading === u.id}
                                className="w-8 h-8 flex items-center justify-center text-[#6b7487] hover:text-[#dc2626] hover:bg-[#dc2626]/[0.08] rounded-[6px] transition-colors duration-150 disabled:opacity-30 cursor-pointer"
                                title="Delete user"
                              >
                                <Trash2 size={15} strokeWidth={1.5} />
                              </button>
                            )}
                            <span className="w-8 h-8 flex items-center justify-center text-[#6b7487]">
                              {isExpanded ? <ChevronUp size={16} strokeWidth={1.5} /> : <ChevronDown size={16} strokeWidth={1.5} />}
                            </span>
                          </div>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr>
                          <td colSpan={5} className="bg-[#f5f7fa]/70 px-6 py-4 border-t border-[#111827]/[0.06]">
                            <div className="ml-11">
                              <h4 className="text-[12px] font-medium text-[#6b7487] mb-2.5 flex items-center gap-1.5">
                                <Clock size={13} strokeWidth={1.5} />
                                Sign-in history
                              </h4>
                              {userHistory.length > 0 ? (
                                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                                  {userHistory.slice(0, 10).map((entry) => (
                                    <div
                                      key={entry.id}
                                      className="flex items-center justify-between bg-white px-3.5 py-2 rounded-[8px] border border-[#111827]/[0.08] text-[12px]"
                                    >
                                      <span className="text-[#111827] flex items-center gap-2">
                                        <span className="font-mono text-[#111827]">{entry.action}</span>
                                        <span className="font-mono text-[#4b5565] tabular-nums">
                                          {new Date(entry.timestamp).toLocaleString('en-US', {
                                            month: 'short',
                                            day: 'numeric',
                                            year: 'numeric',
                                            hour: '2-digit',
                                            minute: '2-digit',
                                          })}
                                        </span>
                                      </span>
                                      {entry.ipAddress && (
                                        <span className="text-[#6b7487] font-mono tabular-nums">
                                          {entry.ipAddress}
                                        </span>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <p className="text-[12px] text-[#6b7487]">No sign-in history available</p>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {filteredUsers.length > 0 && !loading && (
          <div className="md:hidden divide-y divide-[#111827]/[0.06]">
            {filteredUsers.map((u) => {
              const isExpanded = expandedUserId === u.id;
              const userHistory = getUserLoginHistory(u);
              const isSelf = String(currentUser?.id) === String(u.id);
              const initials = u.fullName
                ? u.fullName
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .toUpperCase()
                    .slice(0, 2)
                : '?';

              return (
                <div key={u.id} className="p-4 space-y-3">
                  <div className="flex justify-between items-start gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-[8px] bg-[#eceff4] border border-[#111827]/[0.08] flex items-center justify-center text-[#111827] text-[12px] font-medium shrink-0 overflow-hidden">
                        {u.avatarUrl ? (
                          <img src={u.avatarUrl} alt={u.fullName} className="w-full h-full object-cover" />
                        ) : (
                          initials
                        )}
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-medium text-[14px] text-[#111827] truncate">
                          {u.fullName || 'Unnamed'}
                        </h3>
                        <p className="text-[12px] text-[#6b7487] truncate">{u.email}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      {!isSelf && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteModal({ open: true, user: u });
                          }}
                          disabled={actionLoading === u.id}
                          className="w-8 h-8 flex items-center justify-center text-[#6b7487] hover:text-[#dc2626] rounded-[6px]"
                        >
                          <Trash2 size={15} strokeWidth={1.5} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleExpand(u.id)}
                        className="w-8 h-8 flex items-center justify-center text-[#6b7487] rounded-[6px]"
                      >
                        {isExpanded ? <ChevronUp size={16} strokeWidth={1.5} /> : <ChevronDown size={16} strokeWidth={1.5} />}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-y-2 text-[12px] items-center">
                    <span className="text-[#6b7487]">Role</span>
                    <div className="flex justify-end">
                      <select
                        value={u.role}
                        onChange={(e) => handleRoleChange(u.id, e.target.value)}
                        disabled={isSelf || actionLoading === u.id}
                        className="h-8 px-2.5 text-[12px] font-medium rounded-[6px] border border-[#111827]/[0.12] bg-white"
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>
                    <span className="text-[#6b7487]">Last login</span>
                    <span className="text-right font-mono text-[#4b5565] tabular-nums">
                      {formatLastLogin(u, userHistory)}
                    </span>
                  </div>

                  {isExpanded && (
                    <div className="mt-3 bg-[#f5f7fa] rounded-[8px] p-3 border border-[#111827]/[0.06] space-y-2">
                      <h4 className="text-[12px] font-medium text-[#6b7487]">Sign-in history</h4>
                      {userHistory.length > 0 ? (
                        userHistory.slice(0, 10).map((entry) => (
                          <div
                            key={entry.id}
                            className="bg-white px-3 py-2 rounded-[6px] border border-[#111827]/[0.06] text-[12px] flex justify-between gap-2"
                          >
                            <span className="font-mono text-[#111827]">{entry.action}</span>
                            <span className="font-mono text-[#4b5565] tabular-nums">
                              {new Date(entry.timestamp).toLocaleString('en-US', {
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                        ))
                      ) : (
                        <p className="text-[12px] text-[#6b7487]">No sign-in history available</p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {deleteModal.open && deleteModal.user && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-[#111827]/35 transition-opacity duration-150"
            onClick={() => setDeleteModal({ open: false, user: null })}
          />
          <div className="relative surface-floating rounded-[16px] p-6 w-full max-w-md animate-menu-enter">
            <button
              type="button"
              onClick={() => setDeleteModal({ open: false, user: null })}
              className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center text-[#6b7487] hover:text-[#111827] rounded-[8px] hover:bg-[#eceff4] cursor-pointer"
            >
              <X size={16} strokeWidth={1.5} />
            </button>
            <div className="space-y-4">
              <div className="w-10 h-10 rounded-[10px] bg-[#dc2626]/10 flex items-center justify-center">
                <AlertTriangle size={18} strokeWidth={1.5} className="text-[#dc2626]" />
              </div>
              <div>
                <h3 className="text-[18px] font-medium text-[#111827]">Delete user</h3>
                <p className="text-[13px] text-[#4b5565] mt-1">
                  Remove <span className="font-medium text-[#111827]">{deleteModal.user.fullName}</span> (
                  {deleteModal.user.email})? This revokes their active access.
                </p>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDeleteModal({ open: false, user: null })}
                  className="h-9 px-4 rounded-[8px] bg-[#eceff4] hover:bg-[#e2e6ee] text-[13px] font-medium text-[#111827] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={actionLoading === deleteModal.user.id}
                  className="h-9 px-4 bg-[#dc2626] hover:bg-[#b91c1c] text-white rounded-[8px] text-[13px] font-medium disabled:opacity-60 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 size={14} strokeWidth={1.5} />
                  {actionLoading === deleteModal.user.id ? 'Deleting' : 'Delete user'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default UserManagement;
