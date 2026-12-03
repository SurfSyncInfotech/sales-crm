import { useEffect, useState, useRef } from 'react';
import { companyPortalApi, getBackendMediaUrl, applyBrandTheme } from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  User,
  Mail,
  Lock,
  Shield,
  CheckCircle2,
  AlertCircle,
  Save,
  Palette,
  Image as ImageIcon,
  Upload,
  RefreshCw,
  Sparkles,
  Check,
  Eye,
  Trash2,
} from 'lucide-react';

const PRESET_COLORS = [
  { name: 'PatronPing Amber', hex: '#F68713', bg: '#FFF7ED' },
  { name: 'Emerald Green', hex: '#0F766E', bg: '#F0FDFA' },
  { name: 'Corporate Blue', hex: '#2563EB', bg: '#EFF6FF' },
  { name: 'Royal Purple', hex: '#7C3AED', bg: '#F5F3FF' },
  { name: 'Crimson Rose', hex: '#E11D48', bg: '#FFF1F2' },
  { name: 'Midnight Slate', hex: '#334155', bg: '#F8FAFC' },
];

export default function CompanySettingsPage() {
  const { user, setUser, updateCompanyData } = useAuth('company');
  const fileInputRef = useRef(null);

  // Profile Form States
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [companyInfo, setCompanyInfo] = useState(null);

  // Branding States
  const [primaryColor, setPrimaryColor] = useState('#F68713');
  const [logoPreview, setLogoPreview] = useState('');
  const [logoBase64, setLogoBase64] = useState('');
  const [logoFilename, setLogoFilename] = useState('');
  const [logoCleared, setLogoCleared] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [brandingSaving, setBrandingSaving] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');
  const [brandingSuccess, setBrandingSuccess] = useState('');
  const [brandingError, setBrandingError] = useState('');

  useEffect(() => {
    async function fetchProfile() {
      try {
        setLoading(true);
        const data = await companyPortalApi.getProfile();
        if (data.user) {
          setName(data.user.name || '');
          setEmail(data.user.email || '');
        }
        if (data.company) {
          setCompanyInfo(data.company);
          const color = data.company.primary_color || '#F68713';
          setPrimaryColor(color);
          setLogoPreview(data.company.logo_url || '');
          applyBrandTheme(color);
        }
      } catch (err) {
        setError(err.message || 'Failed to load profile');
      } finally {
        setLoading(false);
      }
    }
    fetchProfile();
  }, []);

  function handleLogoFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2.5 * 1024 * 1024) {
      setBrandingError('Logo file size must be less than 2.5MB');
      return;
    }

    setBrandingError('');
    setLogoCleared(false);
    const reader = new FileReader();
    reader.onload = () => {
      setLogoBase64(reader.result);
      setLogoFilename(file.name);
      setLogoPreview(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function handleResetLogo() {
    setLogoPreview('');
    setLogoBase64('');
    setLogoFilename('');
    setLogoCleared(true);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function handleSelectColor(hex) {
    setPrimaryColor(hex);
    applyBrandTheme(hex);
  }

  async function handleBrandingSubmit(e) {
    e.preventDefault();
    setBrandingError('');
    setBrandingSuccess('');
    setBrandingSaving(true);

    try {
      const payload = {
        primary_color: primaryColor.trim() || '#F68713',
        logo_url: logoBase64 ? undefined : (logoCleared ? '' : (logoPreview ? logoPreview.trim() : undefined)),
        logo_base64: logoBase64 || undefined,
        logo_filename: logoFilename || undefined,
      };

      const res = await companyPortalApi.updateBranding(payload);

      if (res.company) {
        setCompanyInfo((prev) => ({ ...prev, ...res.company }));
        const updatedColor = res.company.primary_color || '#F68713';
        setPrimaryColor(updatedColor);
        setLogoPreview(res.company.logo_url || '');
        setLogoBase64('');
        setLogoCleared(false);

        if (updateCompanyData) {
          updateCompanyData(res.company);
        }

        applyBrandTheme(updatedColor);
      }

      setBrandingSuccess('Brand identity & color theme updated! Changes are now live across both Admin and Sales panels.');
      setTimeout(() => setBrandingSuccess(''), 6000);
    } catch (err) {
      setBrandingError(err.message || 'Failed to save branding settings');
    } finally {
      setBrandingSaving(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!name.trim()) {
      setError('Admin name is required');
      return;
    }
    if (!email.trim()) {
      setError('Admin email is required');
      return;
    }

    if (password) {
      if (password.length < 6) {
        setError('New password must be at least 6 characters long');
        return;
      }
      if (password !== confirmPassword) {
        setError('New password and confirmation do not match');
        return;
      }
    }

    try {
      setSaving(true);
      const res = await companyPortalApi.updateProfile({
        name: name.trim(),
        email: email.trim(),
        password: password ? password : undefined,
      });

      if (res.user && setUser) {
        setUser((prev) => ({ ...prev, ...res.user }));
      }

      setSuccess('Profile and credentials updated successfully!');
      setPassword('');
      setConfirmPassword('');
      setTimeout(() => setSuccess(''), 5000);
    } catch (err) {
      setError(err.message || 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{ maxWidth: '820px', margin: '0 auto', padding: '1.5rem 1rem' }}>
      {/* Header */}
      <div style={{ marginBottom: '1.75rem' }}>
        <h1 style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0F172A', margin: 0, fontFamily: 'Manrope, sans-serif' }}>
          Company Settings & Branding
        </h1>
        <p style={{ fontSize: '0.88rem', color: '#64748B', marginTop: '4px' }}>
          Customize your custom company logo, color theme, and manage admin credentials.
        </p>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '3rem', color: '#94A3B8' }}>
          Loading company settings...
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem' }}>
          {/* Company Details Badge */}
          {companyInfo && (
            <div style={{
              backgroundColor: '#F8FAFC',
              border: '1px solid #E2E8F0',
              borderRadius: '12px',
              padding: '14px 20px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '12px',
            }}>
              <div>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', color: '#64748B', letterSpacing: '0.05em' }}>
                  Company Name & Identifier
                </span>
                <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span>{companyInfo.name}</span>
                  <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#64748B' }}>
                    (/{companyInfo.slug})
                  </span>
                </div>
              </div>
              <span style={{
                fontSize: '0.75rem',
                backgroundColor: '#ECFDF5',
                color: '#059669',
                padding: '5px 12px',
                borderRadius: '999px',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
              }}>
                <Shield size={13} /> Active Subscription
              </span>
            </div>
          )}

          {/* 1. BRAND IDENTITY & THEME CARD */}
          <div style={{
            backgroundColor: '#FFFFFF',
            border: '1px solid #E2E8F0',
            borderRadius: '14px',
            padding: '24px',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
            display: 'flex',
            flexDirection: 'column',
            gap: '20px',
          }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', paddingBottom: '14px', borderBottom: '1px solid #F1F5F9' }}>
              <div>
                <h2 style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0F172A', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Palette size={18} color={primaryColor} /> Brand Logo & Color Theme
                </h2>
                <p style={{ fontSize: '0.82rem', color: '#64748B', margin: '4px 0 0 0' }}>
                  Configure your company's custom branding. The selected logo and theme will immediately reflect across both <strong>Company Admin</strong> and <strong>Sales Rep</strong> portals.
                </p>
              </div>
            </div>

            {brandingError && (
              <div style={{
                backgroundColor: '#FEF2F2',
                border: '1px solid #FECACA',
                color: '#B91C1C',
                padding: '10px 14px',
                borderRadius: '8px',
                fontSize: '0.86rem',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}>
                <AlertCircle size={16} />
                <span>{brandingError}</span>
              </div>
            )}

            {brandingSuccess && (
              <div style={{
                backgroundColor: '#F0FDF4',
                border: '1px solid #BBF7D0',
                color: '#15803D',
                padding: '10px 14px',
                borderRadius: '8px',
                fontSize: '0.86rem',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}>
                <CheckCircle2 size={16} />
                <span>{brandingSuccess}</span>
              </div>
            )}

            <form onSubmit={handleBrandingSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
              {/* Logo Management */}
              <div>
                <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#334155', marginBottom: '8px' }}>
                  Company Logo
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '20px', flexWrap: 'wrap' }}>
                  <div style={{
                    width: '180px',
                    height: '64px',
                    backgroundColor: '#F8FAFC',
                    border: '1px dashed #CBD5E1',
                    borderRadius: '10px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '8px',
                    overflow: 'hidden',
                  }}>
                    {logoPreview ? (
                      <img
                        src={logoBase64 || getBackendMediaUrl(logoPreview)}
                        alt="Company Logo Preview"
                        style={{ maxHeight: '48px', maxWidth: '160px', objectFit: 'contain' }}
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = '/patronping-logo.png';
                        }}
                      />
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
                        <img src="/patronping-logo.png" alt="Default PatronPing" style={{ height: '24px', opacity: 0.55 }} />
                        <span style={{ fontSize: '0.68rem', color: '#94A3B8', fontWeight: 600 }}>Default Logo</span>
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png, image/jpeg, image/svg+xml, image/webp"
                      onChange={handleLogoFileChange}
                      style={{ display: 'none' }}
                    />
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '8px 14px',
                          borderRadius: '8px',
                          backgroundColor: '#F1F5F9',
                          border: '1px solid #CBD5E1',
                          color: '#334155',
                          fontSize: '0.82rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        <Upload size={14} /> Upload Custom Logo
                      </button>

                      {logoPreview && (
                        <button
                          type="button"
                          onClick={handleResetLogo}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            padding: '8px 12px',
                            borderRadius: '8px',
                            backgroundColor: '#FFFFFF',
                            border: '1px solid #E2E8F0',
                            color: '#EF4444',
                            fontSize: '0.82rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          <Trash2 size={13} /> Reset to Default
                        </button>
                      )}
                    </div>
                    <span style={{ fontSize: '0.74rem', color: '#64748B' }}>
                      Recommended: Transparent PNG or SVG (height ~40-60px, max 2.5MB).
                    </span>
                  </div>
                </div>
              </div>

              {/* Color Theme Swatches */}
              <div>
                <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#334155', marginBottom: '8px' }}>
                  Brand Color Theme
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: '10px', marginBottom: '14px' }}>
                  {PRESET_COLORS.map((c) => {
                    const isSelected = primaryColor.toLowerCase() === c.hex.toLowerCase();
                    return (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() => handleSelectColor(c.hex)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          padding: '8px 10px',
                          borderRadius: '8px',
                          border: isSelected ? `2px solid ${c.hex}` : '1px solid #E2E8F0',
                          backgroundColor: isSelected ? '#FFFFFF' : '#F8FAFC',
                          boxShadow: isSelected ? `0 2px 8px ${c.hex}25` : 'none',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease',
                          textAlign: 'left',
                        }}
                      >
                        <span
                          style={{
                            width: '20px',
                            height: '20px',
                            borderRadius: '50%',
                            backgroundColor: c.hex,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: '#FFFFFF',
                            flexShrink: 0,
                          }}
                        >
                          {isSelected && <Check size={12} strokeWidth={3} />}
                        </span>
                        <span style={{ fontSize: '0.76rem', fontWeight: isSelected ? 800 : 600, color: isSelected ? '#0F172A' : '#64748B' }}>
                          {c.name}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Custom Color Input */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span style={{ fontSize: '0.80rem', fontWeight: 600, color: '#64748B' }}>Custom Hex Color:</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <input
                      type="color"
                      value={primaryColor}
                      onChange={(e) => handleSelectColor(e.target.value)}
                      style={{
                        width: '34px',
                        height: '34px',
                        padding: 0,
                        border: '1px solid #CBD5E1',
                        borderRadius: '6px',
                        cursor: 'pointer',
                      }}
                    />
                    <input
                      type="text"
                      value={primaryColor}
                      onChange={(e) => handleSelectColor(e.target.value)}
                      placeholder="#F68713"
                      maxLength={7}
                      style={{
                        width: '90px',
                        height: '34px',
                        padding: '0 8px',
                        fontSize: '0.82rem',
                        fontFamily: 'monospace',
                        fontWeight: 700,
                        borderRadius: '6px',
                        border: '1px solid #CBD5E1',
                        outline: 'none',
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Live Preview Strip */}
              <div style={{
                backgroundColor: '#F8FAFC',
                border: '1px solid #E2E8F0',
                borderRadius: '10px',
                padding: '14px 18px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.76rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  <Eye size={13} /> Live Preview on CRM Elements
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
                  {/* Simulated Nav Pill */}
                  <div style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '8px 14px',
                    borderRadius: '10px',
                    backgroundColor: `${primaryColor}18`,
                    color: primaryColor,
                    fontWeight: 800,
                    fontSize: '0.84rem',
                    borderLeft: `4px solid ${primaryColor}`,
                  }}>
                    <span>Leads Management</span>
                    <span style={{
                      backgroundColor: primaryColor,
                      color: '#FFFFFF',
                      fontSize: '0.68rem',
                      fontWeight: 800,
                      padding: '1px 6px',
                      borderRadius: '999px',
                    }}>
                      42
                    </span>
                  </div>

                  {/* Simulated Button */}
                  <div style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 16px',
                    borderRadius: '8px',
                    backgroundColor: primaryColor,
                    color: '#FFFFFF',
                    fontWeight: 700,
                    fontSize: '0.84rem',
                    boxShadow: `0 2px 6px ${primaryColor}40`,
                  }}>
                    + Create Lead
                  </div>

                  {/* Simulated Badge */}
                  <div style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    padding: '4px 10px',
                    borderRadius: '6px',
                    backgroundColor: `${primaryColor}20`,
                    color: primaryColor,
                    fontWeight: 700,
                    fontSize: '0.74rem',
                  }}>
                    ● Connected
                  </div>
                </div>
              </div>

              {/* Save Branding Action */}
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="submit"
                  disabled={brandingSaving}
                  style={{
                    backgroundColor: primaryColor,
                    color: '#FFFFFF',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '11px 22px',
                    fontSize: '0.90rem',
                    fontWeight: 700,
                    cursor: brandingSaving ? 'not-allowed' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    boxShadow: `0 2px 8px ${primaryColor}35`,
                    transition: 'all 0.15s ease',
                  }}
                >
                  <Save size={15} />
                  <span>{brandingSaving ? 'Updating Brand Theme...' : 'Save Brand & Theme'}</span>
                </button>
              </div>
            </form>
          </div>

          {/* 2. ADMIN PROFILE CARD */}
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {error && (
              <div style={{
                backgroundColor: '#FEF2F2',
                border: '1px solid #FECACA',
                color: '#B91C1C',
                padding: '12px 16px',
                borderRadius: '8px',
                fontSize: '0.88rem',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}>
                <AlertCircle size={18} />
                <span>{error}</span>
              </div>
            )}

            {success && (
              <div style={{
                backgroundColor: '#F0FDF4',
                border: '1px solid #BBF7D0',
                color: '#15803D',
                padding: '12px 16px',
                borderRadius: '8px',
                fontSize: '0.88rem',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}>
                <CheckCircle2 size={18} />
                <span>{success}</span>
              </div>
            )}

            <div style={{
              backgroundColor: '#FFFFFF',
              border: '1px solid #E2E8F0',
              borderRadius: '12px',
              padding: '24px',
              boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
              display: 'flex',
              flexDirection: 'column',
              gap: '18px',
            }}>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: '#1E293B', margin: 0, paddingBottom: '12px', borderBottom: '1px solid #F1F5F9' }}>
                Admin Profile Information
              </h2>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
                  Administrator Name
                </label>
                <div style={{ position: 'relative' }}>
                  <User size={16} color="#94A3B8" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. SurfSync Admin"
                    required
                    style={{
                      width: '100%',
                      padding: '10px 12px 10px 38px',
                      fontSize: '0.9rem',
                      borderRadius: '8px',
                      border: '1px solid #CBD5E1',
                      outline: 'none',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
                  Administrator Email Address (Login Username)
                </label>
                <div style={{ position: 'relative' }}>
                  <Mail size={16} color="#94A3B8" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@surfsync.in"
                    required
                    style={{
                      width: '100%',
                      padding: '10px 12px 10px 38px',
                      fontSize: '0.9rem',
                      borderRadius: '8px',
                      border: '1px solid #CBD5E1',
                      outline: 'none',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
              </div>
            </div>

            {/* 3. SECURITY & PASSWORD CARD */}
            <div style={{
              backgroundColor: '#FFFFFF',
              border: '1px solid #E2E8F0',
              borderRadius: '12px',
              padding: '24px',
              boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
              display: 'flex',
              flexDirection: 'column',
              gap: '18px',
            }}>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: '#1E293B', margin: 0, paddingBottom: '12px', borderBottom: '1px solid #F1F5F9' }}>
                Security & Password
              </h2>
              <p style={{ fontSize: '0.8rem', color: '#64748B', margin: '-6px 0 6px' }}>
                Leave blank if you do not want to change your current password.
              </p>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
                  New Password
                </label>
                <div style={{ position: 'relative' }}>
                  <Lock size={16} color="#94A3B8" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter new password (min. 6 characters)"
                    minLength={6}
                    style={{
                      width: '100%',
                      padding: '10px 12px 10px 38px',
                      fontSize: '0.9rem',
                      borderRadius: '8px',
                      border: '1px solid #CBD5E1',
                      outline: 'none',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
                  Confirm New Password
                </label>
                <div style={{ position: 'relative' }}>
                  <Lock size={16} color="#94A3B8" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    minLength={6}
                    style={{
                      width: '100%',
                      padding: '10px 12px 10px 38px',
                      fontSize: '0.9rem',
                      borderRadius: '8px',
                      border: '1px solid #CBD5E1',
                      outline: 'none',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Submit Action */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '4px' }}>
              <button
                type="submit"
                disabled={saving}
                style={{
                  backgroundColor: '#0F172A',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '12px 24px',
                  fontSize: '0.92rem',
                  fontWeight: 700,
                  cursor: saving ? 'not-allowed' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  opacity: saving ? 0.7 : 1,
                  boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
                }}
              >
                <Save size={16} />
                <span>{saving ? 'Saving Changes...' : 'Save Profile Changes'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
