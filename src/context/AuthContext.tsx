import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { api } from '../lib/api';
import type { ApiUser } from '../lib/types';

export interface AppUser {
  id: string;
  email: string;
  user_metadata: {
    role: string;
    full_name: string;
    avatar_url?: string;
  };
}

export interface OtpChallengeResult {
  otpRequired: boolean;
  challengeToken?: string;
  email?: string;
  purpose?: string;
  expiresInSeconds?: number;
  resendCooldownSeconds?: number;
  message?: string;
}

interface AuthResponse {
  otpRequired?: boolean;
  token?: string;
  user?: ApiUser;
  challengeToken?: string;
  email?: string;
  purpose?: string;
  expiresInSeconds?: number;
  resendCooldownSeconds?: number;
  message?: string;
}

interface ResendOtpResponse {
  message?: string;
  expiresInSeconds?: number;
  resendCooldownSeconds?: number;
}

interface AuthContextType {
  user: AppUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<OtpChallengeResult>;
  signup: (email: string, password: string, fullName: string, role: string) => Promise<OtpChallengeResult>;
  verifyOtp: (challengeToken: string, otp: string) => Promise<void>;
  resendOtp: (challengeToken: string) => Promise<ResendOtpResponse>;
  forgotPassword: (email: string) => Promise<OtpChallengeResult>;
  resetPassword: (challengeToken: string, otp: string, newPassword: string) => Promise<{ message?: string }>;
  signOut: () => Promise<void>;
  updateUser: (updatedUser: AppUser) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function mapBackendUser(backendUser: ApiUser): AppUser {
  return {
    id: String(backendUser.id),
    email: backendUser.email,
    user_metadata: {
      role: backendUser.role,
      full_name: backendUser.fullName,
      avatar_url: backendUser.avatarUrl || backendUser.avatar_url || '',
    },
  };
}

function getInitialUser(): AppUser | null {
  const token = localStorage.getItem('jwt_token');
  const storedUser = localStorage.getItem('app_user');
  if (!token || !storedUser) return null;
  try {
    return JSON.parse(storedUser) as AppUser;
  } catch (e) {
    console.error('Failed to parse user from local storage', e);
    return null;
  }
}

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<AppUser | null>(getInitialUser);
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem('jwt_token')));

  useEffect(() => {
    const token = localStorage.getItem('jwt_token');
    if (!token) return;

    let cancelled = false;
    api.get<ApiUser>('/auth/profile').then((profile) => {
      if (cancelled) return;
      const mapped = mapBackendUser(profile);
      setUser(mapped);
      localStorage.setItem('app_user', JSON.stringify(mapped));
    }).catch((err: unknown) => {
      if (cancelled) return;
      const status = (err as { status?: number } | null)?.status;
      if (status === 401 || status === 403) {
        localStorage.removeItem('jwt_token');
        localStorage.removeItem('app_user');
        setUser(null);
      }
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const setAuthData = (token: string, userData: ApiUser) => {
    localStorage.setItem('jwt_token', token);
    const mappedUser = mapBackendUser(userData);
    localStorage.setItem('app_user', JSON.stringify(mappedUser));
    setUser(mappedUser);
  };

  const login = async (email: string, password: string): Promise<OtpChallengeResult> => {
    const response = await api.post<AuthResponse>('/auth/login', { email, password });
    if (!response.otpRequired && response.token && response.user) {
      setAuthData(response.token, response.user);
      return { otpRequired: false };
    }
    return {
      otpRequired: true,
      challengeToken: response.challengeToken,
      email: response.email || email,
      purpose: response.purpose || 'LOGIN',
      expiresInSeconds: response.expiresInSeconds,
      resendCooldownSeconds: response.resendCooldownSeconds,
      message: response.message,
    };
  };

  const signup = async (email: string, password: string, fullName: string, role: string): Promise<OtpChallengeResult> => {
    const response = await api.post<AuthResponse>('/auth/signup', { email, password, fullName, role });
    if (!response.otpRequired && response.token && response.user) {
      setAuthData(response.token, response.user);
      return { otpRequired: false };
    }
    return {
      otpRequired: true,
      challengeToken: response.challengeToken,
      email: response.email || email,
      purpose: response.purpose || 'SIGNUP',
      expiresInSeconds: response.expiresInSeconds,
      resendCooldownSeconds: response.resendCooldownSeconds,
      message: response.message,
    };
  };

  const verifyOtp = async (challengeToken: string, otp: string): Promise<void> => {
    const response = await api.post<AuthResponse>('/auth/verify-otp', { challengeToken, otp });
    if (!response.token || !response.user) {
      throw new Error('Verification succeeded without an access token.');
    }
    setAuthData(response.token, response.user);
  };

  const resendOtp = async (challengeToken: string): Promise<ResendOtpResponse> => {
    return api.post<ResendOtpResponse>('/auth/resend-otp', { challengeToken });
  };

  const forgotPassword = async (email: string): Promise<OtpChallengeResult> => {
    const response = await api.post<AuthResponse>('/auth/forgot-password', { email });
    return {
      otpRequired: true,
      challengeToken: response.challengeToken,
      email: response.email || email,
      purpose: response.purpose || 'PASSWORD_RESET',
      expiresInSeconds: response.expiresInSeconds,
      resendCooldownSeconds: response.resendCooldownSeconds,
      message: response.message,
    };
  };

  const resetPassword = async (
    challengeToken: string,
    otp: string,
    newPassword: string
  ): Promise<{ message?: string }> => {
    return api.post<{ message?: string }>('/auth/reset-password', {
      challengeToken,
      otp,
      newPassword,
    });
  };

  const signOut = async () => {
    localStorage.removeItem('jwt_token');
    localStorage.removeItem('app_user');
    setUser(null);
  };

  const updateUser = (updatedUser: AppUser) => {
    localStorage.setItem('app_user', JSON.stringify(updatedUser));
    setUser(updatedUser);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        signup,
        verifyOtp,
        resendOtp,
        forgotPassword,
        resetPassword,
        signOut,
        updateUser,
      }}
    >
      {!loading && children}
    </AuthContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
