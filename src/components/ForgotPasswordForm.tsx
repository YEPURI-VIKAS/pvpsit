import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface ForgotPasswordFormProps {
  initialEmail?: string;
  onBack: () => void;
  onSuccess: (email: string, message: string) => void;
}

const ForgotPasswordForm = ({
  initialEmail = '',
  onBack,
  onSuccess,
}: ForgotPasswordFormProps) => {
  const { forgotPassword, resetPassword, resendOtp } = useAuth();

  const [email, setEmail] = useState(initialEmail);
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Enter your registered email address.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setInfo(null);
    try {
      const result = await forgotPassword(trimmedEmail);
      if (!result.challengeToken) {
        throw new Error('Could not start password reset verification.');
      }
      setEmail(result.email || trimmedEmail);
      setChallengeToken(result.challengeToken);
      setCooldown(result.resendCooldownSeconds ?? 30);
      setInfo(result.message || `A 6-digit password reset code has been sent to ${result.email || trimmedEmail}.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to send verification code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challengeToken) return;

    const cleanedOtp = otp.replace(/\D/g, '');
    if (cleanedOtp.length !== 6) {
      setError('Enter the 6-digit verification code sent to your email.');
      return;
    }
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setInfo(null);
    try {
      const res = await resetPassword(challengeToken, cleanedOtp, newPassword);
      onSuccess(
        email.trim(),
        res.message || 'Password reset successfully. You can now sign in with your new password.'
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not reset password. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (!challengeToken || cooldown > 0 || resending) return;
    setResending(true);
    setError(null);
    setInfo(null);
    try {
      const res = await resendOtp(challengeToken);
      setCooldown(res.resendCooldownSeconds ?? 30);
      setInfo(res.message || 'A new verification code has been sent.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not resend verification code.');
    } finally {
      setResending(false);
    }
  };

  if (!challengeToken) {
    return (
      <div className="space-y-4">
        <div className="mb-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-[13px] text-[#4b5565] hover:text-[#111827] mb-3 cursor-pointer"
          >
            <ArrowLeft size={14} strokeWidth={1.5} />
            Back to sign in
          </button>
          <h1 className="text-[24px] leading-8 font-medium text-[#111827]">Reset password</h1>
          <p className="text-[14px] text-[#4b5565] mt-1">
            Enter your account email and we&apos;ll send a 6-digit verification code
          </p>
        </div>

        <form className="space-y-4" onSubmit={handleRequestCode}>
          {error && (
            <div className="bg-[#dc2626]/[0.06] border border-[#dc2626]/20 px-3.5 py-3 rounded-[8px] flex items-start gap-2.5">
              <AlertCircle className="text-[#dc2626] shrink-0 mt-0.5" size={16} strokeWidth={1.5} />
              <p className="text-[13px] text-[#dc2626] leading-5">{error}</p>
            </div>
          )}

          <div>
            <label htmlFor="reset-email" className="block text-[13px] font-medium text-[#111827] mb-1.5">
              Email address
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Mail size={16} strokeWidth={1.5} className="text-[#6b7487]" />
              </div>
              <input
                id="reset-email"
                type="email"
                required
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="block w-full h-10 pl-9 pr-3 bg-white border border-[#111827]/[0.14] rounded-[8px] text-[14px] text-[#111827] placeholder-[#6b7487] focus:outline-none focus:border-[#111827] focus:ring-2 focus:ring-[#111827]/15 transition-[border-color,box-shadow] duration-150"
                placeholder="name@pvpsit.edu"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-10 px-4 rounded-[8px] bg-[#111827] hover:bg-[#27272a] active:scale-[0.98] text-white text-[14px] font-medium flex items-center justify-center transition-[background-color,transform] duration-150 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
          >
            {submitting ? (
              <span className="flex items-center gap-2">
                <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                Sending verification code
              </span>
            ) : (
              'Send verification code'
            )}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="mb-4">
        <button
          type="button"
          onClick={() => {
            setChallengeToken(null);
            setOtp('');
            setNewPassword('');
            setConfirmPassword('');
            setError(null);
            setInfo(null);
          }}
          className="inline-flex items-center gap-1.5 text-[13px] text-[#4b5565] hover:text-[#111827] mb-3 cursor-pointer"
        >
          <ArrowLeft size={14} strokeWidth={1.5} />
          Change email
        </button>
        <h1 className="text-[24px] leading-8 font-medium text-[#111827]">Create new password</h1>
        <p className="text-[14px] text-[#4b5565] mt-1">
          Verify the code sent to <span className="font-medium text-[#111827]">{email}</span>
        </p>
      </div>

      <form className="space-y-4" onSubmit={handleResetPassword}>
        {error && (
          <div className="bg-[#dc2626]/[0.06] border border-[#dc2626]/20 px-3.5 py-3 rounded-[8px] flex items-start gap-2.5">
            <AlertCircle className="text-[#dc2626] shrink-0 mt-0.5" size={16} strokeWidth={1.5} />
            <p className="text-[13px] text-[#dc2626] leading-5">{error}</p>
          </div>
        )}

        {info && (
          <div className="bg-[#16a34a]/[0.06] border border-[#16a34a]/20 px-3.5 py-3 rounded-[8px] flex items-start gap-2.5">
            <CheckCircle2 className="text-[#16a34a] shrink-0 mt-0.5" size={16} strokeWidth={1.5} />
            <p className="text-[13px] text-[#15803d] leading-5">{info}</p>
          </div>
        )}

        <div>
          <label htmlFor="reset-otp" className="block text-[13px] font-medium text-[#111827] mb-1.5">
            Verification code
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <KeyRound size={16} strokeWidth={1.5} className="text-[#6b7487]" />
            </div>
            <input
              id="reset-otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              autoFocus
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="block w-full h-11 pl-9 pr-3 bg-white border border-[#111827]/[0.14] rounded-[8px] font-mono text-[18px] tracking-[0.35em] text-[#111827] placeholder-[#6b7487] focus:outline-none focus:border-[#111827] focus:ring-2 focus:ring-[#111827]/15 transition-[border-color,box-shadow] duration-150 tabular-nums"
              placeholder="000000"
            />
          </div>
        </div>

        <div>
          <label htmlFor="reset-new-password" className="block text-[13px] font-medium text-[#111827] mb-1.5">
            New password
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Lock size={16} strokeWidth={1.5} className="text-[#6b7487]" />
            </div>
            <input
              id="reset-new-password"
              type={showNewPw ? 'text' : 'password'}
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="block w-full h-10 pl-9 pr-10 bg-white border border-[#111827]/[0.14] rounded-[8px] text-[14px] text-[#111827] placeholder-[#6b7487] focus:outline-none focus:border-[#111827] focus:ring-2 focus:ring-[#111827]/15 transition-[border-color,box-shadow] duration-150"
              placeholder="At least 6 characters"
            />
            <button
              type="button"
              onClick={() => setShowNewPw((prev) => !prev)}
              aria-label={showNewPw ? 'Hide new password' : 'Show new password'}
              className="absolute inset-y-0 right-0 pr-3 flex items-center text-[#6b7487] hover:text-[#111827] cursor-pointer"
            >
              {showNewPw ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="reset-confirm-password" className="block text-[13px] font-medium text-[#111827] mb-1.5">
            Confirm new password
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Lock size={16} strokeWidth={1.5} className="text-[#6b7487]" />
            </div>
            <input
              id="reset-confirm-password"
              type={showConfirmPw ? 'text' : 'password'}
              required
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="block w-full h-10 pl-9 pr-10 bg-white border border-[#111827]/[0.14] rounded-[8px] text-[14px] text-[#111827] placeholder-[#6b7487] focus:outline-none focus:border-[#111827] focus:ring-2 focus:ring-[#111827]/15 transition-[border-color,box-shadow] duration-150"
              placeholder="Re-enter new password"
            />
            <button
              type="button"
              onClick={() => setShowConfirmPw((prev) => !prev)}
              aria-label={showConfirmPw ? 'Hide confirm password' : 'Show confirm password'}
              className="absolute inset-y-0 right-0 pr-3 flex items-center text-[#6b7487] hover:text-[#111827] cursor-pointer"
            >
              {showConfirmPw ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting || otp.length !== 6}
          className="w-full h-10 px-4 rounded-[8px] bg-[#111827] hover:bg-[#27272a] active:scale-[0.98] text-white text-[14px] font-medium flex items-center justify-center transition-[background-color,transform] duration-150 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
        >
          {submitting ? (
            <span className="flex items-center gap-2">
              <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
              Updating password
            </span>
          ) : (
            'Reset password'
          )}
        </button>
      </form>

      <div className="pt-2 flex items-center justify-between text-[13px]">
        <span className="text-[#6b7487]">Didn&apos;t receive the code?</span>
        <button
          type="button"
          onClick={handleResend}
          disabled={cooldown > 0 || resending}
          className="inline-flex items-center gap-1.5 font-medium text-[#111827] hover:underline disabled:text-[#6b7487] disabled:no-underline disabled:cursor-not-allowed cursor-pointer"
        >
          <RefreshCw size={13} strokeWidth={1.5} className={resending ? 'animate-spin' : ''} />
          {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
        </button>
      </div>
    </div>
  );
};

export default ForgotPasswordForm;
