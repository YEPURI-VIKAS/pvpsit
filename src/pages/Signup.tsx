import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import type { OtpChallengeResult } from '../context/AuthContext';
import OtpVerificationForm from '../components/OtpVerificationForm';
import { DoorOpen, Mail, Lock, User, AlertCircle, CheckCircle2, Shield, ChevronDown } from 'lucide-react';

const Signup = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('Student');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [otpChallenge, setOtpChallenge] = useState<OtpChallengeResult | null>(null);

  const navigate = useNavigate();
  const { signup, verifyOtp, resendOtp } = useAuth();

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const result = await signup(email, password, name, role);
      if (!result.otpRequired) {
        setSuccess(true);
        setLoading(false);
        setTimeout(() => {
          navigate('/');
        }, 1500);
        return;
      }
      setOtpChallenge(result);
      setLoading(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Account creation failed. Please try again.');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#f5f7fa] flex flex-col justify-between">
      <header className="w-full bg-white border-b border-[#111827]/[0.08]">
        <div className="max-w-[1360px] w-full mx-auto px-6 lg:px-12 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-[8px] bg-[#f5f7fa] border border-[#111827]/[0.08] flex items-center justify-center p-1 overflow-hidden shrink-0">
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
              <DoorOpen size={18} strokeWidth={1.5} className="text-[#111827]" style={{ display: 'none' }} />
            </div>
            <div className="min-w-0">
              <span className="text-[16px] font-semibold text-[#111827] leading-none block truncate">
                PVPSIT
              </span>
              <span className="text-[12px] text-[#6b7487] leading-4 block truncate">
                Facility Manager
              </span>
            </div>
          </Link>

          <Link
            to="/login"
            className="h-9 px-4 rounded-full bg-[#111827] hover:bg-[#27272a] active:scale-[0.98] text-white text-[13px] font-medium inline-flex items-center justify-center transition-[background-color,transform] duration-150"
          >
            Sign in
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="surface-card rounded-[16px] p-6 sm:p-8 max-w-md w-full animate-page-enter">
          {success ? (
            <div className="text-center py-6 space-y-4">
              <div className="mx-auto w-11 h-11 rounded-[10px] bg-[#16a34a]/10 flex items-center justify-center">
                <CheckCircle2 size={20} strokeWidth={1.5} className="text-[#16a34a]" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-[20px] font-medium text-[#111827]">Email verified</h1>
                <p className="text-[14px] text-[#4b5565]">
                  Your account is active. Redirecting to the dashboard.
                </p>
              </div>
              <Link
                to="/"
                className="inline-flex items-center justify-center h-10 px-5 rounded-[8px] bg-[#111827] hover:bg-[#27272a] text-white text-[14px] font-medium transition-colors duration-150"
              >
                Go to dashboard
              </Link>
            </div>
          ) : otpChallenge?.challengeToken ? (
            <OtpVerificationForm
              email={otpChallenge.email || email}
              initialCooldown={otpChallenge.resendCooldownSeconds ?? 30}
              submitLabel="Verify and activate account"
              onVerify={async (code) => {
                await verifyOtp(otpChallenge.challengeToken!, code);
                setSuccess(true);
                setTimeout(() => navigate('/'), 1200);
              }}
              onResend={() => resendOtp(otpChallenge.challengeToken!)}
              onBack={() => {
                setOtpChallenge(null);
                setError(null);
              }}
            />
          ) : (
            <>
              <div className="mb-6">
                <h1 className="text-[24px] leading-8 font-medium text-[#111827]">Create account</h1>
                <p className="text-[14px] text-[#4b5565] mt-1">
                  Register for the PVPSIT facility portal
                </p>
              </div>

              <form className="space-y-4" onSubmit={handleSignup}>
                {error && (
                  <div className="bg-[#dc2626]/[0.06] border border-[#dc2626]/20 px-3.5 py-3 rounded-[8px] flex items-start gap-2.5">
                    <AlertCircle className="text-[#dc2626] shrink-0 mt-0.5" size={16} strokeWidth={1.5} />
                    <p className="text-[13px] text-[#dc2626] leading-5">{error}</p>
                  </div>
                )}

                <div>
                  <label htmlFor="signup-name" className="block text-[13px] font-medium text-[#111827] mb-1.5">
                    Full name
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <User size={16} strokeWidth={1.5} className="text-[#6b7487]" />
                    </div>
                    <input
                      id="signup-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="block w-full h-10 pl-9 pr-3 bg-white border border-[#111827]/[0.14] rounded-[8px] text-[14px] text-[#111827] focus:outline-none focus:border-[#111827] focus:ring-2 focus:ring-[#111827]/15 transition-[border-color,box-shadow] duration-150"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="signup-email" className="block text-[13px] font-medium text-[#111827] mb-1.5">
                    Email address
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <Mail size={16} strokeWidth={1.5} className="text-[#6b7487]" />
                    </div>
                    <input
                      id="signup-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="block w-full h-10 pl-9 pr-3 bg-white border border-[#111827]/[0.14] rounded-[8px] text-[14px] text-[#111827] focus:outline-none focus:border-[#111827] focus:ring-2 focus:ring-[#111827]/15 transition-[border-color,box-shadow] duration-150"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="signup-role" className="block text-[13px] font-medium text-[#111827] mb-1.5">
                    Role
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <Shield size={16} strokeWidth={1.5} className="text-[#6b7487]" />
                    </div>
                    <select
                      id="signup-role"
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                      style={{ WebkitAppearance: 'none', appearance: 'none' }}
                      className="w-full h-10 pl-9 pr-9 appearance-none bg-white border border-[#111827]/[0.14] rounded-[8px] text-[14px] text-[#111827] focus:outline-none focus:border-[#111827] focus:ring-2 focus:ring-[#111827]/15 transition-[border-color,box-shadow] duration-150 cursor-pointer"
                    >
                      <option value="Student">Student</option>
                      <option value="Faculty / Staff">Faculty / Staff</option>
                    </select>
                    <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
                      <ChevronDown size={15} strokeWidth={1.5} className="text-[#6b7487]" />
                    </div>
                  </div>
                </div>

                <div>
                  <label htmlFor="signup-password" className="block text-[13px] font-medium text-[#111827] mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <Lock size={16} strokeWidth={1.5} className="text-[#6b7487]" />
                    </div>
                    <input
                      id="signup-password"
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="block w-full h-10 pl-9 pr-3 bg-white border border-[#111827]/[0.14] rounded-[8px] text-[14px] text-[#111827] focus:outline-none focus:border-[#111827] focus:ring-2 focus:ring-[#111827]/15 transition-[border-color,box-shadow] duration-150"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-10 px-4 rounded-[8px] bg-[#111827] hover:bg-[#27272a] active:scale-[0.98] text-white text-[14px] font-medium flex items-center justify-center transition-[background-color,transform] duration-150 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111827]"
                >
                  {loading ? (
                    <span className="flex items-center gap-2">
                      <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                      Sending verification code
                    </span>
                  ) : (
                    'Create account'
                  )}
                </button>
              </form>

              <div className="mt-6 pt-5 border-t border-[#111827]/[0.08] flex items-center justify-between text-[13px]">
                <span className="text-[#6b7487]">Already registered?</span>
                <Link
                  to="/login"
                  className="font-medium text-[#111827] hover:underline transition-colors duration-150"
                >
                  Sign in
                </Link>
              </div>
            </>
          )}
        </div>
      </main>

      <footer className="w-full border-t border-[#111827]/[0.08] bg-white">
        <div className="max-w-[1360px] w-full mx-auto px-6 lg:px-12 py-4 text-[12px] text-[#6b7487] flex flex-wrap items-center justify-between gap-2">
          <span>Prasad V. Potluri Siddhartha Institute of Technology</span>
          <span className="font-mono tabular-nums">Vijayawada</span>
        </div>
      </footer>
    </div>
  );
};

export default Signup;
