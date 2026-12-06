import { useState, useEffect, useRef } from 'react';
import {
  User,
  Mail,
  Shield,
  Lock,
  Eye,
  EyeOff,
  Clock,
  Check,
  AlertCircle,
  Edit3,
  Save,
  Camera,
  Trash2,
  KeyRound,
  History,
} from 'lucide-react';
import { api, uploadImage } from '../lib/api';
import { useAuth } from '../context/AuthContext';

interface LoginEntry {
  id: number;
  timestamp: string;
  action: string;
  ipAddress?: string;
}

type ProfileTab = 'account' | 'password' | 'history';

const Profile = () => {
  const { user, updateUser } = useAuth();
  const [activeTab, setActiveTab] = useState<ProfileTab>('account');

  const [isEditingName, setIsEditingName] = useState(false);
  const [fullName, setFullName] = useState(user?.user_metadata?.full_name || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const [loginHistory, setLoginHistory] = useState<LoginEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);

  const [toast, setToast] = useState<{ show: boolean; message: string; type: 'success' | 'error' }>({
    show: false,
    message: '',
    type: 'success',
  });

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ show: true, message, type });
    setTimeout(() => setToast((prev) => ({ ...prev, show: false })), 3500);
  };

  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    let active = true;
    api.get<LoginEntry[]>(`/login-history/user/${userId}`)
      .then((data) => {
        if (active) setLoginHistory(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        console.error('Failed to fetch login history:', err);
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userId]);

  const handleSaveProfile = async () => {
    if (!fullName.trim()) {
      showToast('Name cannot be empty', 'error');
      return;
    }
    setSavingProfile(true);
    try {
      const res = await api.put<{ token?: string }>('/auth/profile', {
        fullName: fullName.trim(),
        avatarUrl: user?.user_metadata?.avatar_url || '',
      });

      if (user) {
        updateUser({
          ...user,
          user_metadata: {
            ...user.user_metadata,
            full_name: fullName.trim(),
          },
        });
      }

      if (res.token) {
        localStorage.setItem('jwt_token', res.token);
      }

      setIsEditingName(false);
      showToast('Profile updated');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to update profile', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingAvatar(true);
    try {
      const publicUrl = await uploadImage(file);

      await api.put<{ token?: string }>('/auth/profile', {
        fullName: user?.user_metadata?.full_name || 'User',
        avatarUrl: publicUrl,
      });

      if (user) {
        updateUser({
          ...user,
          user_metadata: {
            ...user.user_metadata,
            avatar_url: publicUrl,
          },
        });
      }

      showToast('Profile photo updated');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to upload profile photo', 'error');
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!window.confirm('Remove your profile picture?')) return;
    setIsUploadingAvatar(true);
    try {
      await api.put<{ token?: string }>('/auth/profile', {
        fullName: user?.user_metadata?.full_name || 'User',
        avatarUrl: '',
      });

      if (user) {
        updateUser({
          ...user,
          user_metadata: {
            ...user.user_metadata,
            avatar_url: '',
          },
        });
      }
      showToast('Profile photo removed');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to remove photo', 'error');
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      showToast('Password must be at least 6 characters', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('Passwords do not match', 'error');
      return;
    }
    setSavingPassword(true);
    try {
      await api.put('/auth/password', { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('Password updated');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to change password', 'error');
    } finally {
      setSavingPassword(false);
    }
  };

  const getPasswordStrength = (pw: string): { label: string; color: string; width: string } => {
    if (!pw) return { label: '', color: '', width: '0%' };
    let score = 0;
    if (pw.length >= 6) score++;
    if (pw.length >= 10) score++;
    if (/[A-Z]/.test(pw)) score++;
    if (/[0-9]/.test(pw)) score++;
    if (/[^A-Za-z0-9]/.test(pw)) score++;

    if (score <= 1) return { label: 'Weak', color: 'bg-[#dc2626]', width: '20%' };
    if (score === 2) return { label: 'Fair', color: 'bg-[#d97706]', width: '40%' };
    if (score === 3) return { label: 'Good', color: 'bg-[#111827]', width: '60%' };
    if (score === 4) return { label: 'Strong', color: 'bg-[#16a34a]', width: '80%' };
    return { label: 'Very strong', color: 'bg-[#16a34a]', width: '100%' };
  };

  const passwordStrength = getPasswordStrength(newPassword);
  const initials = user?.user_metadata?.full_name
    ? user.user_metadata.full_name
        .split(' ')
        .map((n: string) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
    : '?';

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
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
        <h1 className="text-[28px] leading-[1.15] font-medium text-[#111827]">Profile</h1>
        <p className="text-[14px] text-[#4b5565] mt-1">Account details, password, and sign-in history</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
        <div className="lg:col-span-2">
          <div className="surface-card rounded-[14px] overflow-hidden">
            <div className="p-6 flex flex-col items-center text-center border-b border-[#111827]/[0.08]">
              <div
                className="group relative w-20 h-20 rounded-[14px] flex items-center justify-center text-[#111827] text-[20px] font-medium border border-[#111827]/[0.12] bg-[#eceff4] overflow-hidden cursor-pointer"
                onClick={() => fileInputRef.current?.click()}
                title="Change profile photo"
              >
                {user?.user_metadata?.avatar_url ? (
                  <img
                    src={user.user_metadata.avatar_url}
                    alt="Profile"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span>{initials}</span>
                )}

                <div className="absolute inset-0 bg-[#111827]/45 opacity-0 group-hover:opacity-100 transition-opacity duration-150 flex items-center justify-center">
                  {isUploadingAvatar ? (
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <Camera size={18} strokeWidth={1.5} className="text-white" />
                  )}
                </div>
              </div>
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleAvatarUpload}
                accept="image/*"
                className="hidden"
              />

              <div className="flex items-center justify-center gap-2 mt-3">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploadingAvatar}
                  className="h-7 px-2.5 bg-[#eceff4] hover:bg-[#e2e6ee] text-[#111827] rounded-[6px] text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
                >
                  <Camera size={13} strokeWidth={1.5} className="text-[#4b5565]" />
                  {user?.user_metadata?.avatar_url ? 'Change photo' : 'Upload photo'}
                </button>
                {user?.user_metadata?.avatar_url && (
                  <button
                    type="button"
                    onClick={handleRemoveAvatar}
                    disabled={isUploadingAvatar}
                    className="h-7 px-2.5 text-[#dc2626] hover:bg-[#dc2626]/[0.08] rounded-[6px] text-[12px] font-medium inline-flex items-center gap-1 transition-colors duration-150 cursor-pointer"
                  >
                    <Trash2 size={13} strokeWidth={1.5} />
                    Remove
                  </button>
                )}
              </div>

              <div className="mt-4">
                {isEditingName ? (
                  <div className="flex items-center justify-center gap-2">
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="text-center h-9 px-3 text-[15px] font-medium text-[#111827] border border-[#111827]/[0.14] rounded-[8px] outline-none focus:border-[#111827]"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={handleSaveProfile}
                      disabled={savingProfile}
                      className="w-9 h-9 bg-[#111827] text-white rounded-[8px] hover:bg-[#27272a] flex items-center justify-center disabled:opacity-50 cursor-pointer"
                    >
                      {savingProfile ? (
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      ) : (
                        <Save size={15} strokeWidth={1.5} />
                      )}
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-center gap-1.5">
                    <h2 className="text-[18px] font-medium text-[#111827]">
                      {user?.user_metadata?.full_name || 'User'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setFullName(user?.user_metadata?.full_name || '');
                        setIsEditingName(true);
                      }}
                      className="w-7 h-7 flex items-center justify-center text-[#6b7487] hover:text-[#111827] hover:bg-[#eceff4] rounded-[6px] transition-colors duration-150 cursor-pointer"
                      title="Edit name"
                    >
                      <Edit3 size={14} strokeWidth={1.5} />
                    </button>
                  </div>
                )}
                <p className="text-[13px] text-[#6b7487] mt-1">{user?.email}</p>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 mt-2.5 rounded-[6px] text-[12px] font-medium bg-[#eceff4] text-[#111827]">
                  <Shield size={12} strokeWidth={1.5} className="text-[#111827]" />
                  {user?.user_metadata?.role || 'Unknown'}
                </span>
              </div>
            </div>

            <div className="px-6 py-4 divide-y divide-[#111827]/[0.06] text-[13px]">
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-[#6b7487] flex items-center gap-2">
                  <User size={14} strokeWidth={1.5} /> Full name
                </span>
                <span className="text-[#111827] font-medium">{user?.user_metadata?.full_name || '-'}</span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-[#6b7487] flex items-center gap-2">
                  <Mail size={14} strokeWidth={1.5} /> Email
                </span>
                <span className="text-[#111827] font-medium">{user?.email || '-'}</span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-[#6b7487] flex items-center gap-2">
                  <Shield size={14} strokeWidth={1.5} /> Role
                </span>
                <span className="text-[#111827] font-medium">{user?.user_metadata?.role || '-'}</span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-[#6b7487] flex items-center gap-2">
                  <Clock size={14} strokeWidth={1.5} /> User ID
                </span>
                <span className="text-[#4b5565] font-mono text-[12px] tabular-nums">{user?.id || '-'}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-3 space-y-4">
          <div className="surface-card rounded-[12px] p-1.5 flex gap-1">
            <a
              href="#account"
              onClick={(e) => {
                e.preventDefault();
                setActiveTab('account');
              }}
              className={`flex-1 h-9 px-3 rounded-[8px] flex items-center justify-center gap-2 text-[13px] font-medium transition-colors duration-150 ${
                activeTab === 'account'
                  ? 'bg-[#111827] text-white'
                  : 'text-[#4b5565] hover:text-[#111827] hover:bg-[#f5f7fa]'
              }`}
            >
              <User size={15} strokeWidth={1.5} />
              <span>Account</span>
            </a>

            <a
              href="#change-password"
              onClick={(e) => {
                e.preventDefault();
                setActiveTab('password');
              }}
              className={`flex-1 h-9 px-3 rounded-[8px] flex items-center justify-center gap-2 text-[13px] font-medium transition-colors duration-150 ${
                activeTab === 'password'
                  ? 'bg-[#111827] text-white'
                  : 'text-[#4b5565] hover:text-[#111827] hover:bg-[#f5f7fa]'
              }`}
            >
              <KeyRound size={15} strokeWidth={1.5} />
              <span>Password</span>
            </a>

            <a
              href="#login-history"
              onClick={(e) => {
                e.preventDefault();
                setActiveTab('history');
              }}
              className={`flex-1 h-9 px-3 rounded-[8px] flex items-center justify-center gap-2 text-[13px] font-medium transition-colors duration-150 ${
                activeTab === 'history'
                  ? 'bg-[#111827] text-white'
                  : 'text-[#4b5565] hover:text-[#111827] hover:bg-[#f5f7fa]'
              }`}
            >
              <History size={15} strokeWidth={1.5} />
              <span>Sign-in history</span>
            </a>
          </div>

          {activeTab === 'account' && (
            <div id="account" className="surface-card rounded-[14px] p-6">
              <h3 className="text-[16px] font-medium text-[#111827]">Account details</h3>
              <p className="text-[13px] text-[#6b7487] mt-0.5 mb-5">Update your display name</p>

              <div className="space-y-4">
                <div>
                  <label className="block text-[13px] font-medium text-[#111827] mb-1.5">Full name</label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full h-10 border border-[#111827]/[0.14] rounded-[8px] px-3 text-[14px] text-[#111827] outline-none focus:border-[#111827] focus:ring-2 focus:ring-[#111827]/15"
                  />
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-[#111827] mb-1.5">Email address</label>
                  <input
                    type="email"
                    value={user?.email || ''}
                    disabled
                    className="w-full h-10 border border-[#111827]/[0.08] rounded-[8px] px-3 text-[14px] bg-[#f5f7fa] text-[#6b7487] cursor-not-allowed"
                  />
                  <p className="text-[12px] text-[#6b7487] mt-1">Managed by PVPSIT directory</p>
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-[#111827] mb-1.5">Assigned role</label>
                  <input
                    type="text"
                    value={user?.user_metadata?.role || ''}
                    disabled
                    className="w-full h-10 border border-[#111827]/[0.08] rounded-[8px] px-3 text-[14px] bg-[#f5f7fa] text-[#6b7487] cursor-not-allowed"
                  />
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={handleSaveProfile}
                    disabled={savingProfile}
                    className="h-9 px-4 bg-[#111827] hover:bg-[#27272a] active:scale-[0.98] text-white rounded-[8px] text-[13px] font-medium transition-[background-color,transform] duration-150 disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer"
                  >
                    {savingProfile ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        Saving
                      </>
                    ) : (
                      <>
                        <Save size={15} strokeWidth={1.5} />
                        Save changes
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'password' && (
            <div id="change-password" className="surface-card rounded-[14px] p-6">
              <h3 className="text-[16px] font-medium text-[#111827]">Change password</h3>
              <p className="text-[13px] text-[#6b7487] mt-0.5 mb-5">Minimum 6 characters</p>

              <form onSubmit={handleChangePassword} className="space-y-4">
                <div>
                  <label className="block text-[13px] font-medium text-[#111827] mb-1.5">
                    Current password
                  </label>
                  <div className="relative">
                    <input
                      type={showCurrentPw ? 'text' : 'password'}
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      required
                      className="w-full h-10 border border-[#111827]/[0.14] rounded-[8px] px-3 pr-10 text-[14px] outline-none focus:border-[#111827] focus:ring-2 focus:ring-[#111827]/15"
                      placeholder="Current password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrentPw(!showCurrentPw)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6b7487] hover:text-[#111827] cursor-pointer"
                    >
                      {showCurrentPw ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-[#111827] mb-1.5">New password</label>
                  <div className="relative">
                    <input
                      type={showNewPw ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                      minLength={6}
                      className="w-full h-10 border border-[#111827]/[0.14] rounded-[8px] px-3 pr-10 text-[14px] outline-none focus:border-[#111827] focus:ring-2 focus:ring-[#111827]/15"
                      placeholder="New password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPw(!showNewPw)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6b7487] hover:text-[#111827] cursor-pointer"
                    >
                      {showNewPw ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}
                    </button>
                  </div>
                  {newPassword && (
                    <div className="mt-2">
                      <div className="h-1 bg-[#eceff4] rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-[width,background-color] duration-200 ${passwordStrength.color}`}
                          style={{ width: passwordStrength.width }}
                        />
                      </div>
                      <p className="text-[12px] text-[#4b5565] mt-1">{passwordStrength.label}</p>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-[#111827] mb-1.5">
                    Confirm new password
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPw ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                      minLength={6}
                      className="w-full h-10 border border-[#111827]/[0.14] rounded-[8px] px-3 pr-10 text-[14px] outline-none focus:border-[#111827] focus:ring-2 focus:ring-[#111827]/15"
                      placeholder="Confirm password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPw(!showConfirmPw)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6b7487] hover:text-[#111827] cursor-pointer"
                    >
                      {showConfirmPw ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}
                    </button>
                  </div>
                  {confirmPassword && newPassword !== confirmPassword && (
                    <p className="text-[12px] text-[#dc2626] mt-1 flex items-center gap-1">
                      <AlertCircle size={13} strokeWidth={1.5} /> Passwords do not match
                    </p>
                  )}
                  {confirmPassword && newPassword === confirmPassword && newPassword.length >= 6 && (
                    <p className="text-[12px] text-[#16a34a] mt-1 flex items-center gap-1">
                      <Check size={13} strokeWidth={1.5} /> Passwords match
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={savingPassword || !currentPassword || !newPassword || newPassword !== confirmPassword}
                  className="h-9 px-4 bg-[#111827] hover:bg-[#27272a] active:scale-[0.98] text-white rounded-[8px] text-[13px] font-medium transition-[background-color,transform] duration-150 disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-2 cursor-pointer"
                >
                  {savingPassword ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Updating
                    </>
                  ) : (
                    <>
                      <Lock size={15} strokeWidth={1.5} />
                      Update password
                    </>
                  )}
                </button>
              </form>
            </div>
          )}

          {activeTab === 'history' && (
            <div id="login-history" className="surface-card rounded-[14px] p-6">
              <h3 className="text-[16px] font-medium text-[#111827]">Sign-in activity</h3>
              <p className="text-[13px] text-[#6b7487] mt-0.5 mb-5">Recent account sessions</p>

              {historyLoading ? (
                <div className="flex justify-center py-8">
                  <div className="w-6 h-6 border-2 border-[#111827] border-t-transparent rounded-full animate-spin" />
                </div>
              ) : loginHistory.length === 0 ? (
                <div className="text-center py-8 text-[#6b7487]">
                  <Clock size={20} strokeWidth={1.5} className="mx-auto mb-2" />
                  <p className="text-[13px]">No sign-in records found</p>
                </div>
              ) : (
                <div className="divide-y divide-[#111827]/[0.06] max-h-96 overflow-y-auto">
                  {loginHistory.slice(0, 30).map((entry, idx) => (
                    <div key={entry.id || idx} className="py-3 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            idx === 0 ? 'bg-[#111827]' : 'bg-[#6b7487]/40'
                          }`}
                        />
                        <div className="min-w-0">
                          <p className="text-[13px] text-[#111827] flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-[12px] text-[#111827]">{entry.action}</span>
                            <span className="font-mono text-[12px] text-[#4b5565] tabular-nums">
                              {new Date(entry.timestamp).toLocaleString('en-US', {
                                weekday: 'short',
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                                hour12: true,
                              })}
                            </span>
                          </p>
                          {entry.ipAddress && (
                            <p className="font-mono text-[11px] text-[#6b7487] mt-0.5 tabular-nums">
                              {entry.ipAddress}
                            </p>
                          )}
                        </div>
                      </div>
                      {idx === 0 && (
                        <span className="text-[12px] font-medium text-[#16a34a] bg-[#16a34a]/10 px-2 py-0.5 rounded-[6px] shrink-0">
                          Current
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Profile;
