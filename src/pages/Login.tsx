import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import type { OtpChallengeResult } from '../context/AuthContext';
import OtpVerificationForm from '../components/OtpVerificationForm';
import ForgotPasswordForm from '../components/ForgotPasswordForm';
import { DoorOpen, Mail, Lock, AlertCircle, CheckCircle2 } from 'lucide-react';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [otpChallenge, setOtpChallenge] = useState<OtpChallengeResult | null>(null);
  const [forgotMode, setForgotMode] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const navigate = useNavigate();
  const location = useLocation();
  const { login, verifyOtp, resendOtp } = useAuth();
  const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || '/';
  const isDeletedRedirect = new URLSearchParams(location.search).get('error') === 'account_deleted';
  const [error, setError] = useState<string | null>(
    isDeletedRedirect ? 'Access denied: your account has been deactivated by an administrator.' : null
  );

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const result = await login(email, password);
      if (!result.otpRequired) {
        navigate(from, { replace: true });
        return;
      }
      setOtpChallenge(result);
      setLoading(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Sign-in failed. Verify your email and password.');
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
            to="/signup"
            className="h-9 px-4 rounded-full border border-[#111827]/[0.12] bg-white hover:bg-[#f5f7fa] text-[#111827] text-[13px] font-medium inline-flex items-center justify-center transition-colors duration-150"
          >
            Sign up
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="surface-card rounded-[16px] p-6 sm:p-8 max-w-md w-full animate-page-enter">
          {forgotMode ? (
            <ForgotPasswordForm
              initialEmail={email}
              onBack={() => {
                setForgotMode(false);
                setError(null);
              }}
              onSuccess={(resetEmail, message) => {
                setForgotMode(false);
                setEmail(resetEmail);
                setPassword('');
                setError(null);
                setSuccessMessage(message);
              }}
            />
          ) : otpChallenge?.challengeToken ? (
            <OtpVerificationForm
              email={otpChallenge.email || email}
              initialCooldown={otpChallenge.resendCooldownSeconds ?? 30}
              submitLabel="Verify and sign in"
              onVerify={async (code) => {
                await verifyOtp(otpChallenge.challengeToken!, code);
                navigate(from, { replace: true });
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
                <h1 className="text-[24px] leading-8 font-medium text-[#111827]">Sign in</h1>
                <p className="text-[14px] text-[#4b5565] mt-1">
                  Use your PVPSIT institutional email
                </p>
              </div>

              <form className="space-y-4" onSubmit={handleLogin}>
                {error && (
                  <div className="bg-[#dc2626]/[0.06] border border-[#dc2626]/20 px-3.5 py-3 rounded-[8px] flex items-start gap-2.5">
                    <AlertCircle className="text-[#dc2626] shrink-0 mt-0.5" size={16} strokeWidth={1.5} />
                    <p className="text-[13px] text-[#dc2626] leading-5">{error}</p>
                  </div>
                )}

                {successMessage && (
                  <div className="bg-[#16a34a]/[0.06] border border-[#16a34a]/20 px-3.5 py-3 rounded-[8px] flex items-start gap-2.5">
                    <CheckCircle2 className="text-[#16a34a] shrink-0 mt-0.5" size={16} strokeWidth={1.5} />
                    <p className="text-[13px] text-[#15803d] leading-5">{successMessage}</p>
                  </div>
                )}

                <div>
                  <label htmlFor="login-email" className="block text-[13px] font-medium text-[#111827] mb-1.5">
                    Email address
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <Mail size={16} strokeWidth={1.5} className="text-[#6b7487]" />
                    </div>
                    <input
                      id="login-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="block w-full h-10 pl-9 pr-3 bg-white border border-[#111827]/[0.14] rounded-[8px] text-[14px] text-[#111827] placeholder-[#6b7487] focus:outline-none focus:border-[#111827] focus:ring-2 focus:ring-[#111827]/15 transition-[border-color,box-shadow] duration-150"
                      placeholder="name@pvpsit.edu"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="login-password" className="block text-[13px] font-medium text-[#111827]">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setForgotMode(true);
                        setError(null);
                        setSuccessMessage(null);
                      }}
                      className="text-[12px] font-medium text-[#4b5565] hover:text-[#111827] hover:underline transition-colors cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <Lock size={16} strokeWidth={1.5} className="text-[#6b7487]" />
                    </div>
                    <input
                      id="login-password"
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="block w-full h-10 pl-9 pr-3 bg-white border border-[#111827]/[0.14] rounded-[8px] text-[14px] text-[#111827] placeholder-[#6b7487] focus:outline-none focus:border-[#111827] focus:ring-2 focus:ring-[#111827]/15 transition-[border-color,box-shadow] duration-150"
                      placeholder="Enter password"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <label htmlFor="remember-me" className="flex items-center gap-2 text-[13px] text-[#4b5565] cursor-pointer">
                    <input
                      id="remember-me"
                      name="remember-me"
                      type="checkbox"
                      className="h-4 w-4 text-[#111827] focus:ring-[#111827] border-[#111827]/20 rounded-[4px]"
                    />
                    Remember this device
                  </label>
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
                    'Continue'
                  )}
                </button>
              </form>

              <div className="mt-6 pt-5 border-t border-[#111827]/[0.08] flex items-center justify-between text-[13px]">
                <span className="text-[#6b7487]">New to the portal?</span>
                <Link
                  to="/signup"
                  className="font-medium text-[#111827] hover:underline transition-colors duration-150"
                >
                  Create an account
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

export default Login;
