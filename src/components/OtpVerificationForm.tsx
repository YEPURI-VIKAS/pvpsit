import { useEffect, useState } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle2, KeyRound, RefreshCw } from 'lucide-react';

interface OtpVerificationFormProps {
  email: string;
  initialCooldown?: number;
  submitLabel: string;
  onVerify: (otp: string) => Promise<void>;
  onResend: () => Promise<{ message?: string; resendCooldownSeconds?: number }>;
  onBack: () => void;
}

const OtpVerificationForm = ({
  email,
  initialCooldown = 30,
  submitLabel,
  onVerify,
  onResend,
  onBack,
}: OtpVerificationFormProps) => {
  const [otp, setOtp] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(initialCooldown);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = otp.replace(/\D/g, '');
    if (cleaned.length !== 6) {
      setError('Enter the 6-digit verification code sent to your email.');
      return;
    }
    setVerifying(true);
    setError(null);
    setInfo(null);
    try {
      await onVerify(cleaned);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Verification failed. Please try again.');
      setVerifying(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || resending) return;
    setResending(true);
    setError(null);
    setInfo(null);
    try {
      const res = await onResend();
      setCooldown(res.resendCooldownSeconds ?? 30);
      setInfo(res.message || 'A new verification code has been sent.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not resend verification code.');
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="mb-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-[13px] text-[#4b5565] hover:text-[#111827] mb-3 cursor-pointer"
        >
          <ArrowLeft size={14} strokeWidth={1.5} />
          Back
        </button>
        <h1 className="text-[24px] leading-8 font-medium text-[#111827]">Verify your email</h1>
        <p className="text-[14px] text-[#4b5565] mt-1">
          Enter the 6-digit code sent to <span className="font-medium text-[#111827]">{email}</span>
        </p>
      </div>

      <form className="space-y-4" onSubmit={handleSubmit}>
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
          <label htmlFor="otp-code" className="block text-[13px] font-medium text-[#111827] mb-1.5">
            Verification code
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <KeyRound size={16} strokeWidth={1.5} className="text-[#6b7487]" />
            </div>
            <input
              id="otp-code"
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

        <button
          type="submit"
          disabled={verifying || otp.length !== 6}
          className="w-full h-10 px-4 rounded-[8px] bg-[#111827] hover:bg-[#27272a] active:scale-[0.98] text-white text-[14px] font-medium flex items-center justify-center transition-[background-color,transform] duration-150 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
        >
          {verifying ? (
            <span className="flex items-center gap-2">
              <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
              Verifying
            </span>
          ) : (
            submitLabel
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

export default OtpVerificationForm;
