import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Eye,
  EyeOff,
  Smartphone,
  ShieldCheck,
  ArrowLeft,
  CheckCircle2,
  Zap,
  Building2,
  Users,
  Layers,
  Lock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { authApi, companyAuthApi } from '../api/client';

export default function CompanyLoginPage() {
  const { user, login, logout } = useAuth('company');
  const navigate = useNavigate();
  const { slug } = useParams();
  const [searchParams] = useSearchParams();

  // Mode: 'login' | 'forgot_phone' | 'forgot_otp' | 'forgot_new_password' | 'forgot_success'
  const [mode, setMode] = useState('login');

  // Standard login state
  const [companyName, setCompanyName] = useState('');
  const [companyLogo, setCompanyLogo] = useState('');
  const [brandColor, setBrandColor] = useState('#F68713');
  const [email, setEmail] = useState(searchParams.get('email') || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loadingPortal, setLoadingPortal] = useState(Boolean(slug));

  // Forgot password flow state
  const [forgotMobile, setForgotMobile] = useState('');
  const [maskedPhone, setMaskedPhone] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [resendCountdown, setResendCountdown] = useState(0);
  const [validMinutesDisplay, setValidMinutesDisplay] = useState(10);
  const [verifyToken, setVerifyToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  // Common UI state
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [trialExpiredInfo, setTrialExpiredInfo] = useState(null);

  const [selectedRole, setSelectedRole] = useState('admin');
  const [availableRoles, setAvailableRoles] = useState([
    { id: 'admin', label: 'Admin' },
    { id: 'manager', label: 'Manager' },
  ]);

  // Hook 1: Load company portal info if slug is present
  useEffect(() => {
    if (!slug) {
      setLoadingPortal(false);
      authApi
        .companyRoles()
        .then((data) => {
          if (Array.isArray(data.roles) && data.roles.length > 0) setAvailableRoles(data.roles);
        })
        .catch(() => {});
      return;
    }

    setLoadingPortal(true);
    authApi
      .companyPortal(slug)
      .then((data) => {
        setCompanyName(data.company.name);
        if (data.company.logo_url) setCompanyLogo(data.company.logo_url);
        if (data.company.primary_color) setBrandColor(data.company.primary_color);
        if (data.company.admin_email) setEmail(data.company.admin_email);
        if (Array.isArray(data.roles) && data.roles.length > 0) {
          setAvailableRoles(data.roles);
        }
      })
      .catch((err) => setError(err.message || 'Company portal not found'))
      .finally(() => setLoadingPortal(false));
  }, [slug]);

  const handleEmailBlur = async () => {
    if (!slug && email && email.includes('@')) {
      try {
        const data = await authApi.companyRoles({ email: email.trim() });
        if (Array.isArray(data.roles) && data.roles.length > 0) {
          setAvailableRoles(data.roles);
        }
      } catch {}
    }
  };

  // Hook 2: OTP Resend countdown
  useEffect(() => {
    let timer;
    if (resendCountdown > 0) {
      timer = setInterval(() => {
        setResendCountdown((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [resendCountdown]);

  // If user is already holding a session of a different company, clear it so they can sign in to this company
  useEffect(() => {
    if (slug && user) {
      const activeUserSlug = user?.company?.slug || user?.company_slug;
      if (activeUserSlug && slug.toLowerCase() !== activeUserSlug.toLowerCase()) {
        logout();
      }
    }
  }, [slug, user, logout]);

  const activeUserSlug = user?.company?.slug || user?.company_slug;
  const isMismatch = Boolean(slug && activeUserSlug && slug.toLowerCase() !== activeUserSlug.toLowerCase());

  if (user && !isMismatch) {
    const targetSlug = slug || activeUserSlug;
    return <Navigate to={targetSlug ? `/${targetSlug}` : '/company'} replace />;
  }

  // Submit standard login
  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const loggedInUser = await login(email.trim(), password, selectedRole);
      const companySlug = slug || loggedInUser?.company?.slug || loggedInUser?.company_slug;
      navigate(companySlug ? `/${companySlug}` : '/company');
    } catch (err) {
      if (err.code === 'TRIAL_EXPIRED' || err.data?.code === 'TRIAL_EXPIRED') {
        setTrialExpiredInfo(err.data || { expired: true, message: err.message });
      } else {
        setError(err.message || 'Login failed. Please check your credentials.');
      }
    } finally {
      setBusy(false);
    }
  }

  // Step 1: Send OTP
  async function handleSendOtp(e) {
    if (e) e.preventDefault();
    if (resendCountdown > 0) return;
    setError('');
    setSuccessMsg('');
    if (!forgotMobile.trim()) {
      setError('Please enter your registered mobile number.');
      return;
    }

    setBusy(true);
    try {
      const res = await companyAuthApi.sendForgotOtp(forgotMobile.trim(), slug);
      setMaskedPhone(res.maskedPhone || forgotMobile);
      if (res.validMinutes) setValidMinutesDisplay(res.validMinutes);
      setResendCountdown(res.resendSeconds || 60);
      setSuccessMsg(res.message || `Verification code sent! Valid for ${res.validMinutes || 10} minutes.`);
      setMode('forgot_otp');
    } catch (err) {
      setError(err.message || 'Failed to send OTP. Please check your mobile number.');
    } finally {
      setBusy(false);
    }
  }

  // Step 2: Verify OTP
  async function handleVerifyOtp(e) {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (!forgotOtp.trim() || forgotOtp.trim().length !== 4) {
      setError('Please enter the complete 4-digit OTP.');
      return;
    }

    setBusy(true);
    try {
      const res = await companyAuthApi.verifyForgotOtp(forgotMobile.trim(), forgotOtp.trim(), slug);
      setVerifyToken(res.verifyToken);
      setSuccessMsg('OTP verified successfully! Please enter your new password.');
      setMode('forgot_new_password');
    } catch (err) {
      setError(err.message || 'Invalid or expired OTP. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  // Step 3: Reset Password
  async function handleResetPassword(e) {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (!newPassword || newPassword.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match. Please re-enter.');
      return;
    }

    setBusy(true);
    try {
      const res = await companyAuthApi.resetPassword(verifyToken, newPassword);
      setSuccessMsg(res.message || 'Password reset successfully!');
      setMode('forgot_success');
    } catch (err) {
      setError(err.message || 'Failed to reset password. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '100vh',
        backgroundColor: '#F6F7F9',
        fontFamily: "'Manrope', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        padding: '2.5rem 1.5rem',
      }}
      className="company-login-container"
    >
      <div
        style={{
          width: '100%',
          maxWidth: trialExpiredInfo ? '920px' : '440px',
          backgroundColor: '#FFFFFF',
          borderRadius: '16px',
          border: '1px solid #E6E9EE',
          padding: '2.25rem 2rem',
          boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.04), 0 8px 10px -6px rgba(0, 0, 0, 0.02)',
          boxSizing: 'border-box',
          transition: 'max-width 0.25s ease',
        }}
      >
        {/* TRIAL EXPIRED VIEW: Displays available subscription plans */}
        {trialExpiredInfo ? (
          <div>
            <div style={{ textAlign: 'center', marginBottom: '24px' }}>
              <div
                style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: '12px',
                  backgroundColor: '#FEF2F2',
                  color: '#DC2626',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: '12px',
                }}
              >
                <Lock size={24} />
              </div>
              <h2 style={{ fontSize: '1.45rem', fontWeight: 900, color: '#111827', margin: 0 }}>
                Trial Expired: {trialExpiredInfo.company_name || companyName || 'Company Portal'}
              </h2>
              <p style={{ margin: '8px auto 0', fontSize: '0.88rem', color: '#6B7280', maxWidth: '580px' }}>
                Your organization's free trial period has concluded. Admin Panel access is currently restricted.
                Choose a plan below to reactivate your sales team, customer leads, and WhatsApp communication hub.
              </p>
            </div>

            {/* Plans Grid */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                gap: '18px',
                marginBottom: '24px',
              }}
            >
              {/* Plan 1: Starter */}
              <div
                style={{
                  padding: '22px',
                  borderRadius: '14px',
                  border: '1px solid #E2E8F0',
                  backgroundColor: '#FAFBFC',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '12px', fontWeight: 800, color: '#07A96A', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      Starter Plan
                    </span>
                    <span style={{ padding: '2px 8px', borderRadius: '999px', backgroundColor: '#E8F8F0', color: '#07A96A', fontSize: '11px', fontWeight: 800 }}>
                      Monthly
                    </span>
                  </div>
                  <div style={{ fontSize: '26px', fontWeight: 900, color: '#0F172A', marginTop: '8px' }}>
                    ₹3,999 <span style={{ fontSize: '13px', fontWeight: 600, color: '#64748B' }}>+ 18% GST / mo</span>
                  </div>
                  <ul style={{ paddingLeft: '18px', margin: '16px 0', fontSize: '13px', color: '#334155', lineHeight: '1.6' }}>
                    <li><strong>2</strong> Sales Representative Seats</li>
                    <li><strong>5,000</strong> Lead Storage Capacity</li>
                    <li>Official Meta WhatsApp API Integration</li>
                    <li>Dedicated WhatsApp Chat Logs & Analytics</li>
                    <li>AI Voice Agent (Interaction Analysis & Reports)</li>
                  </ul>
                </div>
                <a
                  href={`mailto:billing@patronping.com?subject=Subscribe to Starter Plan - ${encodeURIComponent(trialExpiredInfo.company_name || 'My Company')}`}
                  style={{
                    display: 'block',
                    padding: '10px 0',
                    textAlign: 'center',
                    borderRadius: '8px',
                    backgroundColor: '#0F172A',
                    color: '#FFFFFF',
                    fontSize: '13px',
                    fontWeight: 700,
                    textDecoration: 'none',
                  }}
                >
                  Activate Starter Plan
                </a>
              </div>

              {/* Plan 2: Growth */}
              <div
                style={{
                  padding: '22px',
                  borderRadius: '14px',
                  border: '2px solid #07A96A',
                  backgroundColor: '#FFFFFF',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  boxShadow: '0 4px 12px rgba(7, 169, 106, 0.08)',
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '12px', fontWeight: 800, color: '#07A96A', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      Growth Plan
                    </span>
                    <span style={{ padding: '2px 8px', borderRadius: '999px', backgroundColor: '#07A96A', color: '#FFFFFF', fontSize: '11px', fontWeight: 800 }}>
                      4 Months
                    </span>
                  </div>
                  <div style={{ fontSize: '26px', fontWeight: 900, color: '#0F172A', marginTop: '8px' }}>
                    ₹11,999 <span style={{ fontSize: '13px', fontWeight: 600, color: '#64748B' }}>for 4 months</span>
                  </div>
                  <ul style={{ paddingLeft: '18px', margin: '16px 0', fontSize: '13px', color: '#334155', lineHeight: '1.6' }}>
                    <li><strong>5</strong> Sales Representative Seats</li>
                    <li><strong>15,000</strong> Lead Storage Capacity</li>
                    <li>Official Meta WhatsApp API Integration</li>
                    <li>Dedicated WhatsApp Chat Logs & Analytics</li>
                    <li>AI Voice Agent (Interaction Analysis & Reports)</li>
                  </ul>
                </div>
                <a
                  href={`mailto:billing@patronping.com?subject=Subscribe to Growth Plan - ${encodeURIComponent(trialExpiredInfo.company_name || 'My Company')}`}
                  style={{
                    display: 'block',
                    padding: '10px 0',
                    textAlign: 'center',
                    borderRadius: '8px',
                    background: 'linear-gradient(180deg, #07A96A 0%, #036F45 100%)',
                    color: '#FFFFFF',
                    fontSize: '13px',
                    fontWeight: 700,
                    textDecoration: 'none',
                  }}
                >
                  Activate Growth Plan
                </a>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', gap: '14px', alignItems: 'center' }}>
              <button
                type="button"
                onClick={() => setTrialExpiredInfo(null)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#64748B',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  textDecoration: 'underline',
                }}
              >
                ← Back to Login Credentials
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* 1. STANDARD LOGIN FORM */}
            {mode === 'login' && (
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
              <div>
                {/* Custom Company Logo or PatronPing Logo */}
                <div style={{ marginBottom: '14px', display: 'flex', alignItems: 'center' }}>
                  <img
                    src={companyLogo || '/patronping-logo.png'}
                    alt={companyName || 'PatronPing'}
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = '/patronping-logo.png';
                    }}
                    style={{ maxHeight: '42px', maxWidth: '180px', objectFit: 'contain' }}
                  />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '0.35rem' }}>
                  <div
                    style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: '6px',
                      backgroundColor: `${brandColor}18`,
                      color: brandColor,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Lock size={15} />
                  </div>
                  <h2 style={{ fontSize: '1.25rem', fontWeight: '800', color: '#111827', margin: 0, letterSpacing: '-0.02em' }}>
                    {companyName ? `${companyName} Admin` : 'Company Admin Sign In'}
                  </h2>
                </div>
                <p style={{ margin: 0, fontSize: '0.84rem', color: '#6B7280' }}>
                  Authorized access for company directors and sales managers.
                </p>
              </div>

              {loadingPortal && (
                <div style={{ fontSize: '0.78rem', color: '#2A9CB8', fontWeight: '600' }}>
                  Loading company portal details…
                </div>
              )}

              {error && (
                <div
                  style={{
                    padding: '0.75rem 0.9rem',
                    backgroundColor: '#FEE2E2',
                    border: '1px solid #FECACA',
                    borderRadius: '8px',
                    color: '#DC2626',
                    fontSize: '0.8rem',
                    fontWeight: '600',
                  }}
                >
                  {error}
                </div>
              )}

              {successMsg && (
                <div
                  style={{
                    padding: '0.75rem 0.9rem',
                    backgroundColor: '#DCFCE7',
                    border: '1px solid #BBF7D0',
                    borderRadius: '8px',
                    color: '#166534',
                    fontSize: '0.8rem',
                    fontWeight: '600',
                  }}
                >
                  {successMsg}
                </div>
              )}

              {/* Role Selector */}
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', color: '#374151', marginBottom: '6px' }}>
                  Select Your Role
                </label>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns:
                      availableRoles.length <= 2
                        ? 'repeat(2, 1fr)'
                        : availableRoles.length === 3
                        ? 'repeat(3, 1fr)'
                        : 'repeat(auto-fit, minmax(90px, 1fr))',
                    gap: '8px',
                  }}
                >
                  {availableRoles.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setSelectedRole(r.id)}
                      style={{
                        padding: '9px 10px',
                        borderRadius: '8px',
                        fontSize: '0.84rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        border: selectedRole === r.id ? '2px solid #059669' : '1px solid #E2E8F0',
                        backgroundColor: selectedRole === r.id ? '#ECFDF5' : '#FFFFFF',
                        color: selectedRole === r.id ? '#065F46' : '#64748B',
                        textAlign: 'center',
                        transition: 'all 0.15s ease',
                        boxShadow: selectedRole === r.id ? '0 1px 3px rgba(5, 150, 105, 0.15)' : 'none',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                      title={r.label}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Email */}
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', color: '#374151', marginBottom: '5px' }}>
                  Work Email Address
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onBlur={handleEmailBlur}
                  placeholder="admin@company.com"
                  autoComplete="username"
                  required
                  autoFocus={!email}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '9px 12px',
                    fontSize: '0.86rem',
                    color: '#111827',
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E6E9EE',
                    borderRadius: '8px',
                    outline: 'none',
                    transition: 'border-color 0.15s ease',
                  }}
                  onFocus={(e) => (e.target.style.borderColor = '#F68713')}
                  onBlur={(e) => (e.target.style.borderColor = '#E6E9EE')}
                />
              </div>

              {/* Password */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '5px' }}>
                  <label style={{ fontSize: '0.78rem', fontWeight: '700', color: '#374151' }}>
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot_phone');
                      setError('');
                      setSuccessMsg('');
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#2A9CB8',
                      fontSize: '0.76rem',
                      fontWeight: '700',
                      cursor: 'pointer',
                      padding: 0,
                    }}
                  >
                    Forgot password?
                  </button>
                </div>
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    required
                    autoFocus={!!email}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '9px 36px 9px 12px',
                      fontSize: '0.86rem',
                      color: '#111827',
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E6E9EE',
                      borderRadius: '8px',
                      outline: 'none',
                      transition: 'border-color 0.15s ease',
                    }}
                    onFocus={(e) => (e.target.style.borderColor = '#F68713')}
                    onBlur={(e) => (e.target.style.borderColor = '#E6E9EE')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    style={{
                      position: 'absolute',
                      right: '10px',
                      background: 'none',
                      border: 'none',
                      padding: '2px',
                      cursor: 'pointer',
                      color: '#9CA3AF',
                      display: 'flex',
                      alignItems: 'center',
                    }}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={busy}
                className="btn-primary-action"
                style={{ width: '100%', padding: '0.65rem 1rem', fontSize: '0.88rem', marginTop: '0.25rem' }}
              >
                {busy ? 'Authenticating…' : 'Sign In to Company Portal'}
              </button>

              <div style={{ textAlign: 'center', marginTop: '0.5rem' }}>
                <span style={{ fontSize: '0.74rem', color: '#9CA3AF' }}>
                  Are you a salesperson? <a href="/sales/login" style={{ color: '#F68713', fontWeight: '700' }}>Sales Login →</a>
                </span>
              </div>
            </form>
          )}

          {/* 2. FORGOT PASSWORD - ENTER MOBILE */}
          {mode === 'forgot_phone' && (
            <form onSubmit={handleSendOtp} style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '0.35rem' }}>
                  <div
                    style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: '6px',
                      backgroundColor: '#E8F6FA',
                      color: '#2A9CB8',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Smartphone size={15} />
                  </div>
                  <h2 style={{ fontSize: '1.25rem', fontWeight: '800', color: '#111827', margin: 0 }}>
                    Reset Admin Password
                  </h2>
                </div>
                <p style={{ margin: 0, fontSize: '0.84rem', color: '#6B7280' }}>
                  Enter your registered admin mobile number to receive a 4-digit verification code.
                </p>
              </div>

              {error && (
                <div style={{ padding: '0.75rem', backgroundColor: '#FEE2E2', border: '1px solid #FECACA', borderRadius: '8px', color: '#DC2626', fontSize: '0.8rem' }}>
                  {error}
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', color: '#374151', marginBottom: '5px' }}>
                  Registered Mobile Number
                </label>
                <input
                  type="tel"
                  value={forgotMobile}
                  onChange={(e) => setForgotMobile(e.target.value)}
                  placeholder="e.g. 9876543210"
                  required
                  autoFocus
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '9px 12px',
                    fontSize: '0.86rem',
                    border: '1px solid #E6E9EE',
                    borderRadius: '8px',
                    outline: 'none',
                  }}
                  onFocus={(e) => (e.target.style.borderColor = '#F68713')}
                  onBlur={(e) => (e.target.style.borderColor = '#E6E9EE')}
                />
              </div>

              <button
                type="submit"
                disabled={busy || !forgotMobile.trim()}
                className="btn-primary-action"
                style={{ width: '100%', padding: '0.65rem 1rem', fontSize: '0.88rem' }}
              >
                {busy ? 'Sending OTP…' : 'Send 4-Digit Code'}
              </button>

              <div style={{ textAlign: 'center' }}>
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError('');
                    setSuccessMsg('');
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#6B7280',
                    fontSize: '0.8rem',
                    fontWeight: '600',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <ArrowLeft size={13} /> Back to Sign in
                </button>
              </div>
            </form>
          )}

          {/* 3. FORGOT PASSWORD - ENTER OTP */}
          {mode === 'forgot_otp' && (
            <form onSubmit={handleVerifyOtp} style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '0.35rem' }}>
                  <div
                    style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: '6px',
                      backgroundColor: '#DCFCE7',
                      color: '#16A34A',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <ShieldCheck size={16} />
                  </div>
                  <h2 style={{ fontSize: '1.25rem', fontWeight: '800', color: '#111827', margin: 0 }}>
                    Enter Verification Code
                  </h2>
                </div>
                <p style={{ margin: 0, fontSize: '0.84rem', color: '#6B7280' }}>
                  Sent to <strong style={{ color: '#111827' }}>{maskedPhone || forgotMobile}</strong>. Valid for {validMinutesDisplay} minutes.
                </p>
              </div>

              {error && (
                <div style={{ padding: '0.75rem', backgroundColor: '#FEE2E2', border: '1px solid #FECACA', borderRadius: '8px', color: '#DC2626', fontSize: '0.8rem' }}>
                  {error}
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', color: '#374151', marginBottom: '5px' }}>
                  4-Digit OTP Code
                </label>
                <input
                  type="text"
                  maxLength={4}
                  value={forgotOtp}
                  onChange={(e) => setForgotOtp(e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="••••"
                  required
                  autoFocus
                  className="num"
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '8px 12px',
                    fontSize: '1.4rem',
                    letterSpacing: '0.75rem',
                    textAlign: 'center',
                    fontWeight: '800',
                    border: '1px solid #E6E9EE',
                    borderRadius: '8px',
                    outline: 'none',
                  }}
                  onFocus={(e) => (e.target.style.borderColor = '#F68713')}
                  onBlur={(e) => (e.target.style.borderColor = '#E6E9EE')}
                />
              </div>

              <button
                type="submit"
                disabled={busy || forgotOtp.length !== 4}
                className="btn-primary-action"
                style={{ width: '100%', padding: '0.65rem 1rem', fontSize: '0.88rem' }}
              >
                {busy ? 'Verifying…' : 'Verify Code'}
              </button>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem' }}>
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot_phone');
                    setForgotOtp('');
                    setError('');
                  }}
                  style={{ background: 'none', border: 'none', color: '#6B7280', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '3px' }}
                >
                  <ArrowLeft size={12} /> Change Number
                </button>

                <button
                  type="button"
                  onClick={handleSendOtp}
                  disabled={busy || resendCountdown > 0}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: resendCountdown > 0 ? '#9CA3AF' : '#2A9CB8',
                    fontWeight: '700',
                    cursor: resendCountdown > 0 ? 'not-allowed' : 'pointer',
                  }}
                >
                  {resendCountdown > 0 ? `Resend (${resendCountdown}s)` : 'Resend Code'}
                </button>
              </div>
            </form>
          )}

          {/* 4. FORGOT PASSWORD - NEW PASSWORD */}
          {mode === 'forgot_new_password' && (
            <form onSubmit={handleResetPassword} style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
              <div>
                <h2 style={{ fontSize: '1.25rem', fontWeight: '800', color: '#111827', margin: 0 }}>
                  Create New Password
                </h2>
                <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.84rem', color: '#6B7280' }}>
                  Set a new secure password for your company admin account.
                </p>
              </div>

              {error && (
                <div style={{ padding: '0.75rem', backgroundColor: '#FEE2E2', border: '1px solid #FECACA', borderRadius: '8px', color: '#DC2626', fontSize: '0.8rem' }}>
                  {error}
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', color: '#374151', marginBottom: '5px' }}>
                  New Password
                </label>
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    required
                    autoFocus
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '9px 36px 9px 12px',
                      fontSize: '0.86rem',
                      border: '1px solid #E6E9EE',
                      borderRadius: '8px',
                      outline: 'none',
                    }}
                    onFocus={(e) => (e.target.style.borderColor = '#F68713')}
                    onBlur={(e) => (e.target.style.borderColor = '#E6E9EE')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((p) => !p)}
                    style={{ position: 'absolute', right: '10px', background: 'none', border: 'none', color: '#9CA3AF', cursor: 'pointer', padding: 0 }}
                  >
                    {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', color: '#374151', marginBottom: '5px' }}>
                  Confirm Password
                </label>
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  required
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '9px 12px',
                    fontSize: '0.86rem',
                    border: '1px solid #E6E9EE',
                    borderRadius: '8px',
                    outline: 'none',
                  }}
                  onFocus={(e) => (e.target.style.borderColor = '#F68713')}
                  onBlur={(e) => (e.target.style.borderColor = '#E6E9EE')}
                />
              </div>

              <button
                type="submit"
                disabled={busy || !newPassword || !confirmPassword}
                className="btn-primary-action"
                style={{ width: '100%', padding: '0.65rem 1rem', fontSize: '0.88rem' }}
              >
                {busy ? 'Updating Password…' : 'Save New Password'}
              </button>
            </form>
          )}

          {/* 5. FORGOT PASSWORD - SUCCESS */}
          {mode === 'forgot_success' && (
            <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '1rem', padding: '1rem 0' }}>
              <div
                style={{
                  width: '52px',
                  height: '52px',
                  borderRadius: '50%',
                  backgroundColor: '#DCFCE7',
                  color: '#16A34A',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto',
                }}
              >
                <CheckCircle2 size={30} />
              </div>
              <div>
                <h2 style={{ fontSize: '1.25rem', fontWeight: '800', color: '#111827', margin: '0 0 0.35rem 0' }}>
                  Password Reset Complete
                </h2>
                <p style={{ margin: 0, fontSize: '0.84rem', color: '#6B7280' }}>
                  Your admin password has been updated. You can now sign in.
                </p>
              </div>

              <button
                type="button"
                className="btn-primary-action"
                style={{ width: '100%', padding: '0.65rem 1rem', fontSize: '0.88rem' }}
                onClick={() => {
                  setMode('login');
                  setPassword('');
                  setError('');
                  setSuccessMsg('Password updated! Please enter your new password to sign in.');
                }}
              >
                Return to Sign In
              </button>
            </div>
          )}
        </>
      )}
    </div>
  </div>
);
}
