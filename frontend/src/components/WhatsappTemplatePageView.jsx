import React, { useState, useRef, useMemo } from 'react';
import EmojiPickerPopover from './EmojiPickerPopover';
import {
  ArrowLeft,
  Plus,
  Trash2,
  ExternalLink,
  Phone,
  Image as ImageIcon,
  FileText,
  Video,
  MapPin,
  Smile,
  CheckCheck,
  AlertCircle,
  MessageSquare,
  Sparkles,
  Check,
  Clock,
  ShieldCheck,
  Upload,
  Link as LinkIcon,
  X,
} from 'lucide-react';

export default function WhatsappTemplatePageView({
  onBack,
  onSaveSuccess,
  apiSaveFunction,
}) {
  const [templateName, setTemplateName] = useState('');
  const [category, setCategory] = useState('');
  const [language, setLanguage] = useState('English');
  const [headerType, setHeaderType] = useState('none'); // none | text | media
  const [headerMediaFormat, setHeaderMediaFormat] = useState('IMAGE'); // IMAGE | VIDEO | DOCUMENT | LOCATION
  const [headerText, setHeaderText] = useState('');
  const [headerMediaUrl, setHeaderMediaUrl] = useState('');
  const [headerMediaFileName, setHeaderMediaFileName] = useState('');
  const [mediaUploadMode, setMediaUploadMode] = useState('file'); // 'file' | 'url'
  const [bodyText, setBodyText] = useState('');
  const [footerText, setFooterText] = useState('');
  const [buttons, setButtons] = useState([]);
  const [customValidity, setCustomValidity] = useState(false);
  const [validityHours, setValidityHours] = useState('24');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);

  const bodyRef = useRef(null);
  const fileInputRef = useRef(null);

  // Handle media file upload
  const handleMediaFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 16 * 1024 * 1024) {
      setErrorMsg('Media file size must be less than 16 MB.');
      return;
    }
    setErrorMsg('');
    setHeaderMediaFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      setHeaderMediaUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  // Template name validator: lowercase alphanumeric and underscore
  const handleNameChange = (e) => {
    const val = e.target.value.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '');
    setTemplateName(val);
  };

  // Insert emoji at cursor position
  const handleInsertEmoji = (emoji) => {
    const textarea = bodyRef.current;
    if (!textarea) {
      setBodyText((prev) => prev + emoji);
      return;
    }
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const newText = bodyText.substring(0, start) + emoji + bodyText.substring(end);
    setBodyText(newText);
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + emoji.length, start + emoji.length);
    }, 50);
  };

  // Insert formatting into body
  const insertFormatting = (prefix, suffix = prefix) => {
    const textarea = bodyRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = bodyText.substring(start, end);
    const replacement = `${prefix}${selected || 'text'}${suffix}`;
    const newText = bodyText.substring(0, start) + replacement + bodyText.substring(end);
    setBodyText(newText);
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + prefix.length, start + prefix.length + (selected.length || 4));
    }, 50);
  };

  // Add variable {{1}}, {{2}} to body
  const handleAddBodyVariable = () => {
    const textarea = bodyRef.current;
    const matches = bodyText.match(/\{\{(\d+)\}\}/g) || [];
    const nextVarNum = matches.length + 1;
    const varTag = `{{${nextVarNum}}}`;

    if (!textarea) {
      setBodyText((prev) => prev + (prev.endsWith(' ') || prev === '' ? '' : ' ') + varTag);
      return;
    }

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const newText = bodyText.substring(0, start) + varTag + bodyText.substring(end);
    setBodyText(newText);
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + varTag.length, start + varTag.length);
    }, 50);
  };

  // Add variable {{1}} to header text
  const handleAddHeaderVariable = () => {
    if (headerText.includes('{{1}}')) return;
    setHeaderText((prev) => prev + (prev.endsWith(' ') || prev === '' ? '' : ' ') + '{{1}}');
  };

  // Add Button handler
  const handleAddButton = () => {
    if (buttons.length >= 3) {
      setErrorMsg('Maximum 3 buttons allowed per WhatsApp template policy.');
      return;
    }
    setErrorMsg('');
    setButtons([
      ...buttons,
      {
        id: Date.now(),
        type: 'QUICK_REPLY',
        text: '',
        url: '',
        phone_number: '',
        url_type: 'static',
      },
    ]);
  };

  const handleRemoveButton = (id) => {
    setButtons(buttons.filter((b) => b.id !== id));
  };

  const handleUpdateButton = (id, field, value) => {
    setButtons(
      buttons.map((b) => (b.id === id ? { ...b, [field]: value } : b))
    );
  };

  // Reset form
  const handleResetForm = () => {
    setTemplateName('');
    setCategory('');
    setLanguage('English');
    setHeaderType('none');
    setHeaderMediaFormat('IMAGE');
    setHeaderText('');
    setBodyText('');
    setFooterText('');
    setButtons([]);
    setCustomValidity(false);
    setValidityHours('24');
    setErrorMsg('');
    setSuccessMsg('');
  };

  // Validation & Submit
  const handleSubmit = async (andAddNew = false) => {
    setErrorMsg('');
    setSuccessMsg('');

    if (!templateName.trim()) {
      setErrorMsg('Please enter a Template Name.');
      return;
    }
    if (!/^[a-z0-9_]+$/.test(templateName)) {
      setErrorMsg('Template name can only contain lowercase alphanumeric characters and underscores (_).');
      return;
    }
    if (!category) {
      setErrorMsg('Please select a Category (MARKETING, UTILITY, or AUTHENTICATION).');
      return;
    }
    if (!bodyText.trim()) {
      setErrorMsg('Body message text is required.');
      return;
    }

    setIsSubmitting(true);

    try {
      const langMap = {
        'English': 'en',
        'English (UK)': 'en_GB',
        'English (US)': 'en_US',
        'Hindi': 'hi',
        'Bengali': 'bn',
        'Gujarati': 'gu',
        'Marathi': 'mr',
        'Tamil': 'ta',
        'Telugu': 'te',
        'Urdu': 'ur',
      };

      const payload = {
        name: templateName.trim(),
        category: category.trim(),
        language: langMap[language] || 'en',
        header_format: headerType === 'none' ? 'NONE' : headerType === 'text' ? 'TEXT' : headerMediaFormat,
        header_text: headerType === 'text' ? headerText.trim() : null,
        header_media_url: headerType === 'media' ? (headerMediaUrl || null) : null,
        body_text: bodyText.trim(),
        footer_text: footerText.trim() || null,
        buttons: buttons.map((b) => {
          if (b.type === 'QUICK_REPLY') {
            return { type: 'QUICK_REPLY', text: b.text.trim() };
          }
          if (b.type === 'PHONE_NUMBER') {
            return {
              type: 'PHONE_NUMBER',
              text: b.text.trim(),
              phone_number: b.phone_number.trim(),
            };
          }
          if (b.type === 'URL') {
            return {
              type: 'URL',
              text: b.text.trim(),
              url: b.url.trim(),
            };
          }
          return b;
        }),
        validity_period: customValidity ? parseInt(validityHours, 10) : null,
      };

      if (typeof apiSaveFunction === 'function') {
        const res = await apiSaveFunction(payload);
        setSuccessMsg(`Template '${templateName}' submitted successfully for Meta approval!`);
        if (onSaveSuccess) onSaveSuccess(res?.template || { name: templateName });

        if (andAddNew) {
          handleResetForm();
          setSuccessMsg(`Template '${templateName}' saved! You can now create another template.`);
        }
      } else {
        setSuccessMsg('Template saved locally!');
      }
    } catch (err) {
      console.error('Template submission error:', err);
      setErrorMsg(err.message || 'Failed to submit template to Meta API');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Preview body with styled parameters
  const renderedPreviewBody = useMemo(() => {
    if (!bodyText) return 'Enter body message text to see live preview...';
    let formatted = bodyText;
    const parts = [];
    const regex = /(\{\{\d+\}\})/g;
    let lastIndex = 0;
    let match;

    while ((match = regex.exec(formatted)) !== null) {
      if (match.index > lastIndex) {
        parts.push(formatted.substring(lastIndex, match.index));
      }
      parts.push(
        <span
          key={match.index}
          style={{
            backgroundColor: '#FED7AA',
            color: '#9A3412',
            padding: '1px 5px',
            borderRadius: '4px',
            fontWeight: 700,
            fontSize: '0.85em',
            margin: '0 1px',
          }}
        >
          {match[0]}
        </span>
      );
      lastIndex = regex.lastIndex;
    }
    if (lastIndex < formatted.length) {
      parts.push(formatted.substring(lastIndex));
    }
    return parts;
  }, [bodyText]);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '18px',
        width: '100%',
        fontFamily: "'Manrope', -apple-system, BlinkMacSystemFont, sans-serif",
      }}
    >
      {/* 1. Header & Navigation Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          backgroundColor: '#FFFFFF',
          borderRadius: '12px',
          padding: '14px 20px',
          border: '1px solid #E2E8F0',
          boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <button
            type="button"
            onClick={onBack}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 14px',
              backgroundColor: '#F8FAFC',
              border: '1px solid #CBD5E1',
              borderRadius: '8px',
              color: '#334155',
              fontSize: '0.82rem',
              fontWeight: '700',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = '#F1F5F9';
              e.currentTarget.style.borderColor = '#94A3B8';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = '#F8FAFC';
              e.currentTarget.style.borderColor = '#CBD5E1';
            }}
          >
            <ArrowLeft size={15} />
            <span>Back to Templates</span>
          </button>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.75rem', color: '#64748B', fontWeight: '600' }}>
              <span>Official WhatsApp API</span>
              <span>/</span>
              <span>Templates</span>
              <span>/</span>
              <span style={{ color: '#F68713', fontWeight: '700' }}>Create Template</span>
            </div>
            <h2 style={{ margin: '2px 0 0 0', fontSize: '1.2rem', fontWeight: '800', color: '#0F172A', letterSpacing: '-0.02em' }}>
              Create WhatsApp Template
            </h2>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            onClick={onBack}
            style={{
              padding: '8px 16px',
              backgroundColor: '#FFFFFF',
              border: '1px solid #CBD5E1',
              borderRadius: '8px',
              color: '#475569',
              fontSize: '0.82rem',
              fontWeight: '600',
              cursor: 'pointer',
            }}
          >
            Cancel
          </button>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => handleSubmit(false)}
            style={{
              padding: '8px 20px',
              backgroundColor: 'var(--company-brand-color, #F68713)',
              border: 'none',
              borderRadius: '8px',
              color: '#FFFFFF',
              fontSize: '0.82rem',
              fontWeight: '700',
              cursor: isSubmitting ? 'not-allowed' : 'pointer',
              boxShadow: '0 1px 2px var(--company-brand-border, rgba(246,135,19,0.3))',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              opacity: isSubmitting ? 0.7 : 1,
            }}
          >
            <Check size={15} />
            <span>{isSubmitting ? 'Submitting…' : 'Save & Submit Template'}</span>
          </button>
        </div>
      </div>

      {/* 2. Notification Banners */}
      {errorMsg && (
        <div
          style={{
            padding: '12px 18px',
            backgroundColor: '#FEF2F2',
            border: '1px solid #FCA5A5',
            borderRadius: '10px',
            color: '#B91C1C',
            fontSize: '0.84rem',
            fontWeight: '600',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <AlertCircle size={18} />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div
          style={{
            padding: '12px 18px',
            backgroundColor: '#F0FDF4',
            border: '1px solid #86EFAC',
            borderRadius: '10px',
            color: '#15803D',
            fontSize: '0.84rem',
            fontWeight: '600',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <CheckCheck size={18} />
          <span>{successMsg}</span>
        </div>
      )}

      {/* 3. Main 2-Column Content Layout (Form on Left, Live Preview on Right) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1.55fr) minmax(320px, 1fr)',
          gap: '24px',
          alignItems: 'start',
        }}
      >
        {/* ==================== LEFT COLUMN: FORM ==================== */}
        <div
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '14px',
            border: '1px solid #E2E8F0',
            padding: '24px',
            boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
            display: 'flex',
            flexDirection: 'column',
            gap: '22px',
          }}
        >
          {/* Section: Basic Details */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px', borderBottom: '1px solid #F1F5F9', paddingBottom: '10px' }}>
              <span style={{ fontSize: '0.92rem', fontWeight: '800', color: '#0F172A' }}>
                1. Template Information
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '16px' }}>
              {/* Template Name */}
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: '700', color: '#334155', marginBottom: '5px' }}>
                  Template Name <span style={{ color: '#EF4444' }}>*</span>
                </label>
                <input
                  type="text"
                  value={templateName}
                  onChange={handleNameChange}
                  placeholder="e.g. order_booking_confirmation"
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: '8px',
                    border: '1px solid #CBD5E1',
                    fontSize: '0.85rem',
                    outline: 'none',
                    backgroundColor: '#FFFFFF',
                    color: '#0F172A',
                    boxSizing: 'border-box',
                  }}
                />
                <span style={{ display: 'block', fontSize: '0.72rem', color: '#64748B', marginTop: '4px' }}>
                  Use lowercase alphanumeric characters and underscores only (<code style={{ color: '#F68713' }}>order_status_update</code>).
                </span>
              </div>

              {/* Category & Language Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: '700', color: '#334155', marginBottom: '5px' }}>
                    Category <span style={{ color: '#EF4444' }}>*</span>
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: '1px solid #CBD5E1',
                      fontSize: '0.85rem',
                      outline: 'none',
                      backgroundColor: '#FFFFFF',
                      color: '#0F172A',
                      boxSizing: 'border-box',
                    }}
                  >
                    <option value="">-- Select Category --</option>
                    <option value="MARKETING">MARKETING (Offers, updates, broadcasts)</option>
                    <option value="UTILITY">UTILITY (Order alerts, billing notifications)</option>
                    <option value="AUTHENTICATION">AUTHENTICATION (OTPs, login verification)</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: '700', color: '#334155', marginBottom: '5px' }}>
                    Language <span style={{ color: '#EF4444' }}>*</span>
                  </label>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: '1px solid #CBD5E1',
                      fontSize: '0.85rem',
                      outline: 'none',
                      backgroundColor: '#FFFFFF',
                      color: '#0F172A',
                      boxSizing: 'border-box',
                    }}
                  >
                    <option value="English">English</option>
                    <option value="English (US)">English (US)</option>
                    <option value="English (UK)">English (UK)</option>
                    <option value="Hindi">Hindi</option>
                    <option value="Marathi">Marathi</option>
                    <option value="Gujarati">Gujarati</option>
                    <option value="Bengali">Bengali</option>
                    <option value="Tamil">Tamil</option>
                    <option value="Telugu">Telugu</option>
                    <option value="Urdu">Urdu</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Section: Header (Optional) */}
          <div style={{ borderTop: '1px solid #F1F5F9', paddingTop: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <span style={{ fontSize: '0.92rem', fontWeight: '800', color: '#0F172A' }}>
                2. Header (Optional)
              </span>
            </div>
            <p style={{ margin: '0 0 10px 0', fontSize: '0.76rem', color: '#64748B' }}>
              Add a title text or media header (image, video, document) to make your message stand out.
            </p>

            <div style={{ display: 'flex', gap: '10px', marginBottom: '12px' }}>
              {[
                { id: 'none', label: 'None' },
                { id: 'text', label: 'Text Title' },
                { id: 'media', label: 'Media (Image/Video/Doc)' },
              ].map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => setHeaderType(h.id)}
                  style={{
                    padding: '7px 16px',
                    borderRadius: '8px',
                    fontSize: '0.8rem',
                    fontWeight: headerType === h.id ? '700' : '600',
                    backgroundColor: headerType === h.id ? '#FFF3E6' : '#F8FAFC',
                    color: headerType === h.id ? '#F68713' : '#475569',
                    border: headerType === h.id ? '1.5px solid #F68713' : '1px solid #E2E8F0',
                    cursor: 'pointer',
                  }}
                >
                  {h.label}
                </button>
              ))}
            </div>

            {headerType === 'text' && (
              <div style={{ marginTop: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: '700', color: '#334155' }}>
                    Header Text
                  </label>
                  <button
                    type="button"
                    onClick={handleAddHeaderVariable}
                    style={{
                      padding: '3px 8px',
                      fontSize: '0.72rem',
                      fontWeight: '700',
                      backgroundColor: '#FFF3E6',
                      border: '1px solid #FED7AA',
                      borderRadius: '5px',
                      color: '#C2410C',
                      cursor: 'pointer',
                    }}
                  >
                    + Add variable
                  </button>
                </div>
                <input
                  type="text"
                  maxLength={60}
                  value={headerText}
                  onChange={(e) => setHeaderText(e.target.value)}
                  placeholder="e.g. Exclusive Offer for {{1}}"
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    border: '1px solid #CBD5E1',
                    fontSize: '0.84rem',
                    boxSizing: 'border-box',
                  }}
                />
                <div style={{ textAlign: 'right', fontSize: '0.72rem', color: '#94A3B8', marginTop: '3px' }}>
                  {headerText.length} / 60 characters
                </div>
              </div>
            )}

            {headerType === 'media' && (
              <div style={{ marginTop: '12px' }}>
                <div style={{ display: 'flex', gap: '8px', marginBottom: '14px' }}>
                  {['IMAGE', 'VIDEO', 'DOCUMENT', 'LOCATION'].map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => {
                        setHeaderMediaFormat(fmt);
                        setHeaderMediaUrl('');
                        setHeaderMediaFileName('');
                        if (fileInputRef.current) fileInputRef.current.value = '';
                      }}
                      style={{
                        padding: '6px 14px',
                        borderRadius: '6px',
                        fontSize: '0.78rem',
                        fontWeight: headerMediaFormat === fmt ? '700' : '600',
                        backgroundColor: headerMediaFormat === fmt ? '#0F172A' : '#F8FAFC',
                        color: headerMediaFormat === fmt ? '#FFFFFF' : '#475569',
                        border: '1px solid #CBD5E1',
                        cursor: 'pointer',
                      }}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>

                {headerMediaFormat !== 'LOCATION' ? (
                  <div
                    style={{
                      border: '1px solid #E2E8F0',
                      borderRadius: '8px',
                      padding: '14px',
                      backgroundColor: '#FAFAFA',
                    }}
                  >
                    {/* Upload Mode Switcher */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                      <span style={{ fontSize: '0.8rem', fontWeight: '700', color: '#1E293B' }}>
                        Sample {headerMediaFormat === 'IMAGE' ? 'Image' : headerMediaFormat === 'VIDEO' ? 'Video' : 'Document'} Header <span style={{ color: '#EF4444' }}>*</span>
                      </span>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={() => setMediaUploadMode('file')}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '4px 10px',
                            borderRadius: '5px',
                            fontSize: '0.74rem',
                            fontWeight: '600',
                            cursor: 'pointer',
                            backgroundColor: mediaUploadMode === 'file' ? '#0F172A' : '#FFFFFF',
                            color: mediaUploadMode === 'file' ? '#FFFFFF' : '#64748B',
                            border: '1px solid #CBD5E1',
                          }}
                        >
                          <Upload size={12} />
                          Upload File
                        </button>
                        <button
                          type="button"
                          onClick={() => setMediaUploadMode('url')}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '4px 10px',
                            borderRadius: '5px',
                            fontSize: '0.74rem',
                            fontWeight: '600',
                            cursor: 'pointer',
                            backgroundColor: mediaUploadMode === 'url' ? '#0F172A' : '#FFFFFF',
                            color: mediaUploadMode === 'url' ? '#FFFFFF' : '#64748B',
                            border: '1px solid #CBD5E1',
                          }}
                        >
                          <LinkIcon size={12} />
                          Enter Direct URL
                        </button>
                      </div>
                    </div>

                    {/* Mode 1: File Upload */}
                    {mediaUploadMode === 'file' && (
                      <div>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept={
                            headerMediaFormat === 'IMAGE'
                              ? 'image/png,image/jpeg,image/jpg,image/webp'
                              : headerMediaFormat === 'VIDEO'
                              ? 'video/mp4'
                              : '.pdf,.doc,.docx'
                          }
                          style={{ display: 'none' }}
                          onChange={handleMediaFileChange}
                        />

                        {!headerMediaUrl ? (
                          <div
                            onClick={() => fileInputRef.current?.click()}
                            style={{
                              border: '2px dashed #CBD5E1',
                              borderRadius: '8px',
                              padding: '24px 16px',
                              backgroundColor: '#FFFFFF',
                              textAlign: 'center',
                              cursor: 'pointer',
                              transition: 'all 0.15s ease',
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.borderColor = '#F68713';
                              e.currentTarget.style.backgroundColor = '#FFFBF5';
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.borderColor = '#CBD5E1';
                              e.currentTarget.style.backgroundColor = '#FFFFFF';
                            }}
                          >
                            <div
                              style={{
                                width: '42px',
                                height: '42px',
                                borderRadius: '50%',
                                backgroundColor: '#FFF3E6',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                marginBottom: '8px',
                              }}
                            >
                              <Upload size={20} color="#F68713" />
                            </div>
                            <div style={{ fontSize: '0.84rem', fontWeight: '700', color: '#0F172A' }}>
                              Click to choose and upload sample {headerMediaFormat.toLowerCase()}
                            </div>
                            <div style={{ fontSize: '0.74rem', color: '#64748B', marginTop: '3px' }}>
                              {headerMediaFormat === 'IMAGE' && 'PNG, JPG, JPEG, WEBP up to 16 MB. Preview updates instantly in WhatsApp bubble.'}
                              {headerMediaFormat === 'VIDEO' && 'MP4 up to 16 MB.'}
                              {headerMediaFormat === 'DOCUMENT' && 'PDF, DOC, DOCX up to 16 MB.'}
                            </div>
                          </div>
                        ) : (
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '10px 14px',
                              backgroundColor: '#FFFFFF',
                              borderRadius: '8px',
                              border: '1px solid #E2E8F0',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                              {headerMediaFormat === 'IMAGE' && (
                                <img
                                  src={headerMediaUrl}
                                  alt="Thumbnail"
                                  style={{
                                    width: '46px',
                                    height: '46px',
                                    borderRadius: '6px',
                                    objectFit: 'cover',
                                    border: '1px solid #CBD5E1',
                                  }}
                                />
                              )}
                              {headerMediaFormat === 'VIDEO' && (
                                <div style={{ width: '46px', height: '46px', borderRadius: '6px', backgroundColor: '#0F172A', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFF' }}>
                                  <Video size={22} />
                                </div>
                              )}
                              {headerMediaFormat === 'DOCUMENT' && (
                                <div style={{ width: '46px', height: '46px', borderRadius: '6px', backgroundColor: '#FEE2E2', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#DC2626' }}>
                                  <FileText size={22} />
                                </div>
                              )}
                              <div>
                                <div style={{ fontSize: '0.82rem', fontWeight: '700', color: '#0F172A' }}>
                                  {headerMediaFileName || 'uploaded_sample_media'}
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.72rem', color: '#16A34A', marginTop: '2px' }}>
                                  <Check size={12} />
                                  <span>Sample ready for Meta Template Review</span>
                                </div>
                              </div>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                style={{
                                  padding: '5px 10px',
                                  borderRadius: '6px',
                                  fontSize: '0.74rem',
                                  fontWeight: '600',
                                  backgroundColor: '#F1F5F9',
                                  color: '#334155',
                                  border: '1px solid #CBD5E1',
                                  cursor: 'pointer',
                                }}
                              >
                                Change
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setHeaderMediaUrl('');
                                  setHeaderMediaFileName('');
                                  if (fileInputRef.current) fileInputRef.current.value = '';
                                }}
                                style={{
                                  padding: '5px 8px',
                                  borderRadius: '6px',
                                  fontSize: '0.74rem',
                                  backgroundColor: '#FEE2E2',
                                  color: '#DC2626',
                                  border: '1px solid #FCA5A5',
                                  cursor: 'pointer',
                                }}
                                title="Remove sample media"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Mode 2: Direct URL */}
                    {mediaUploadMode === 'url' && (
                      <div>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <input
                            type="url"
                            value={headerMediaUrl.startsWith('data:') ? '' : headerMediaUrl}
                            onChange={(e) => {
                              const val = e.target.value;
                              setHeaderMediaUrl(val);
                              setHeaderMediaFileName(val.split('/').pop() || 'sample_media');
                            }}
                            placeholder="https://yourdomain.com/assets/sample-header.jpg"
                            style={{
                              flex: 1,
                              padding: '8px 12px',
                              borderRadius: '7px',
                              border: '1px solid #CBD5E1',
                              fontSize: '0.84rem',
                              boxSizing: 'border-box',
                            }}
                          />
                          {headerMediaUrl && !headerMediaUrl.startsWith('data:') && (
                            <button
                              type="button"
                              onClick={() => {
                                setHeaderMediaUrl('');
                                setHeaderMediaFileName('');
                              }}
                              style={{
                                padding: '6px 10px',
                                borderRadius: '6px',
                                border: '1px solid #CBD5E1',
                                backgroundColor: '#F8FAFC',
                                color: '#64748B',
                                cursor: 'pointer',
                              }}
                            >
                              <X size={14} />
                            </button>
                          )}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#64748B', marginTop: '4px' }}>
                          Meta requires a publicly accessible HTTPS URL to inspect your sample media during verification.
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div
                    style={{
                      border: '1px solid #E2E8F0',
                      borderRadius: '8px',
                      padding: '12px 14px',
                      backgroundColor: '#F8FAFC',
                      fontSize: '0.78rem',
                      color: '#475569',
                    }}
                  >
                    <strong>Location Header:</strong> WhatsApp dynamically attaches real-time GPS coordinates, venue title, and address when sending broadcasts.
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Section: Body Message (Required) */}
          <div style={{ borderTop: '1px solid #F1F5F9', paddingTop: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <div>
                <span style={{ fontSize: '0.92rem', fontWeight: '800', color: '#0F172A' }}>
                  3. Body Message <span style={{ color: '#EF4444' }}>*</span>
                </span>
                <p style={{ margin: '2px 0 0 0', fontSize: '0.76rem', color: '#64748B' }}>
                  Main message content. Insert sequential parameters like <code style={{ color: '#F68713' }}>&#123;&#123;1&#125;&#125;</code>, <code style={{ color: '#F68713' }}>&#123;&#123;2&#125;&#125;</code> for customer name, order ID, etc.
                </p>
              </div>

              <button
                type="button"
                onClick={handleAddBodyVariable}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '6px 14px',
                  borderRadius: '7px',
                  backgroundColor: '#FFF3E6',
                  border: '1px solid #FED7AA',
                  color: '#C2410C',
                  fontSize: '0.78rem',
                  fontWeight: '700',
                  cursor: 'pointer',
                  boxShadow: '0 1px 2px rgba(246, 135, 19, 0.1)',
                }}
              >
                <Plus size={14} />
                <span>Add variable</span>
              </button>
            </div>

            {/* Rich formatting bar */}
            <div
              style={{
                position: 'relative',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 10px',
                backgroundColor: '#F8FAFC',
                border: '1px solid #E2E8F0',
                borderBottom: 'none',
                borderRadius: '8px 8px 0 0',
                marginTop: '10px',
              }}
            >
              <button
                type="button"
                onClick={() => insertFormatting('*')}
                title="Bold"
                style={{
                  width: '26px',
                  height: '26px',
                  borderRadius: '4px',
                  border: '1px solid #CBD5E1',
                  backgroundColor: '#FFFFFF',
                  fontWeight: '800',
                  fontSize: '0.78rem',
                  cursor: 'pointer',
                  color: '#1E293B',
                }}
              >
                B
              </button>
              <button
                type="button"
                onClick={() => insertFormatting('_')}
                title="Italic"
                style={{
                  width: '26px',
                  height: '26px',
                  borderRadius: '4px',
                  border: '1px solid #CBD5E1',
                  backgroundColor: '#FFFFFF',
                  fontStyle: 'italic',
                  fontSize: '0.78rem',
                  cursor: 'pointer',
                  color: '#1E293B',
                }}
              >
                I
              </button>
              <button
                type="button"
                onClick={() => insertFormatting('~')}
                title="Strikethrough"
                style={{
                  width: '26px',
                  height: '26px',
                  borderRadius: '4px',
                  border: '1px solid #CBD5E1',
                  backgroundColor: '#FFFFFF',
                  textDecoration: 'line-through',
                  fontSize: '0.78rem',
                  cursor: 'pointer',
                  color: '#1E293B',
                }}
              >
                S
              </button>
              <button
                type="button"
                onClick={() => insertFormatting('```')}
                title="Monospace"
                style={{
                  width: '26px',
                  height: '26px',
                  borderRadius: '4px',
                  border: '1px solid #CBD5E1',
                  backgroundColor: '#FFFFFF',
                  fontFamily: 'monospace',
                  fontSize: '0.75rem',
                  cursor: 'pointer',
                  color: '#1E293B',
                }}
              >
                M
              </button>
              <button
                type="button"
                onClick={() => setShowEmojiPicker((prev) => !prev)}
                title="Choose Emojis"
                style={{
                  width: '26px',
                  height: '26px',
                  borderRadius: '4px',
                  border: showEmojiPicker ? '1.5px solid #F68713' : '1px solid #CBD5E1',
                  backgroundColor: showEmojiPicker ? '#FFF3E6' : '#FFFFFF',
                  fontSize: '0.85rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                😊
              </button>

              {/* Emoji Picker Popover */}
              <EmojiPickerPopover
                isOpen={showEmojiPicker}
                onClose={() => setShowEmojiPicker(false)}
                onSelectEmoji={(emoji) => {
                  handleInsertEmoji(emoji);
                }}
              />
            </div>

            <textarea
              ref={bodyRef}
              rows={6}
              maxLength={1024}
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value)}
              placeholder="Hi {{1}}, your order #{{2}} for {{3}} has been confirmed. Track your status here: {{4}}"
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '0 0 8px 8px',
                border: '1px solid #CBD5E1',
                fontSize: '0.86rem',
                lineHeight: 1.5,
                outline: 'none',
                fontFamily: 'inherit',
                boxSizing: 'border-box',
                backgroundColor: '#FFFFFF',
                color: '#0F172A',
              }}
            />
            <div style={{ textAlign: 'right', fontSize: '0.72rem', color: '#94A3B8', marginTop: '4px' }}>
              {bodyText.length} / 1024 characters
            </div>
          </div>

          {/* Section: Footer (Optional) */}
          <div style={{ borderTop: '1px solid #F1F5F9', paddingTop: '16px' }}>
            <span style={{ fontSize: '0.92rem', fontWeight: '800', color: '#0F172A' }}>
              4. Footer (Optional)
            </span>
            <p style={{ margin: '2px 0 8px 0', fontSize: '0.76rem', color: '#64748B' }}>
              Add a brief disclaimer or brand signature at the bottom (e.g. Reply STOP to opt-out).
            </p>
            <input
              type="text"
              maxLength={60}
              value={footerText}
              onChange={(e) => setFooterText(e.target.value)}
              placeholder="e.g. SurfSync Infotech Pvt. Ltd."
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: '8px',
                border: '1px solid #CBD5E1',
                fontSize: '0.84rem',
                boxSizing: 'border-box',
              }}
            />
            <div style={{ textAlign: 'right', fontSize: '0.72rem', color: '#94A3B8', marginTop: '3px' }}>
              {footerText.length} / 60 characters
            </div>
          </div>

          {/* Section: Buttons (Optional) */}
          <div style={{ borderTop: '1px solid #F1F5F9', paddingTop: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <div>
                <span style={{ fontSize: '0.92rem', fontWeight: '800', color: '#0F172A' }}>
                  5. Action Buttons (Optional)
                </span>
                <p style={{ margin: '2px 0 0 0', fontSize: '0.76rem', color: '#64748B' }}>
                  Add Quick Reply options or Call-to-Action (Website URL / Phone Number) buttons.
                </p>
              </div>

              <button
                type="button"
                onClick={handleAddButton}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '6px 14px',
                  borderRadius: '7px',
                  backgroundColor: '#0F172A',
                  color: '#FFFFFF',
                  fontSize: '0.78rem',
                  fontWeight: '700',
                  border: 'none',
                  cursor: 'pointer',
                }}
              >
                <Plus size={14} />
                <span>Add Button</span>
              </button>
            </div>

            {buttons.length === 0 ? (
              <div
                style={{
                  padding: '16px',
                  borderRadius: '8px',
                  backgroundColor: '#F8FAFC',
                  border: '1px dashed #CBD5E1',
                  textAlign: 'center',
                  color: '#64748B',
                  fontSize: '0.8rem',
                  marginTop: '10px',
                }}
              >
                No buttons added yet. Click "+ Add Button" to attach interactive quick replies or website links.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '12px' }}>
                {buttons.map((b, idx) => (
                  <div
                    key={b.id}
                    style={{
                      padding: '14px',
                      borderRadius: '8px',
                      backgroundColor: '#F8FAFC',
                      border: '1px solid #E2E8F0',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontSize: '0.8rem', fontWeight: '800', color: '#0F172A' }}>
                          Button #{idx + 1}
                        </span>
                        <select
                          value={b.type}
                          onChange={(e) => handleUpdateButton(b.id, 'type', e.target.value)}
                          style={{
                            fontSize: '0.78rem',
                            padding: '4px 8px',
                            borderRadius: '6px',
                            border: '1px solid #CBD5E1',
                            backgroundColor: '#FFFFFF',
                            outline: 'none',
                          }}
                        >
                          <option value="QUICK_REPLY">Quick Reply</option>
                          <option value="URL">Visit Website (URL)</option>
                          <option value="PHONE_NUMBER">Call Phone Number</option>
                        </select>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveButton(b.id)}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#EF4444',
                          cursor: 'pointer',
                          padding: '4px',
                        }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: b.type === 'QUICK_REPLY' ? '1fr' : '1fr 1.4fr', gap: '10px' }}>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.74rem', color: '#475569', marginBottom: '3px', fontWeight: '600' }}>
                          Button Text
                        </label>
                        <input
                          type="text"
                          maxLength={25}
                          value={b.text}
                          onChange={(e) => handleUpdateButton(b.id, 'text', e.target.value)}
                          placeholder="e.g. Chat with Us"
                          style={{
                            width: '100%',
                            padding: '6px 10px',
                            borderRadius: '6px',
                            border: '1px solid #CBD5E1',
                            fontSize: '0.8rem',
                            boxSizing: 'border-box',
                          }}
                        />
                      </div>

                      {b.type === 'PHONE_NUMBER' && (
                        <div>
                          <label style={{ display: 'block', fontSize: '0.74rem', color: '#475569', marginBottom: '3px', fontWeight: '600' }}>
                            Phone Number (with Country Code)
                          </label>
                          <input
                            type="text"
                            value={b.phone_number}
                            onChange={(e) => handleUpdateButton(b.id, 'phone_number', e.target.value)}
                            placeholder="+919876543210"
                            style={{
                              width: '100%',
                              padding: '6px 10px',
                              borderRadius: '6px',
                              border: '1px solid #CBD5E1',
                              fontSize: '0.8rem',
                              boxSizing: 'border-box',
                            }}
                          />
                        </div>
                      )}

                      {b.type === 'URL' && (
                        <div>
                          <label style={{ display: 'block', fontSize: '0.74rem', color: '#475569', marginBottom: '3px', fontWeight: '600' }}>
                            Destination URL
                          </label>
                          <input
                            type="text"
                            value={b.url}
                            onChange={(e) => handleUpdateButton(b.id, 'url', e.target.value)}
                            placeholder="https://surfsyncinfotech.in"
                            style={{
                              width: '100%',
                              padding: '6px 10px',
                              borderRadius: '6px',
                              border: '1px solid #CBD5E1',
                              fontSize: '0.8rem',
                              boxSizing: 'border-box',
                            }}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section: Advanced Validity Period */}
          <div style={{ borderTop: '1px solid #F1F5F9', paddingTop: '16px' }}>
            <span style={{ fontSize: '0.92rem', fontWeight: '800', color: '#0F172A' }}>
              6. Advanced Settings
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '8px' }}>
              <input
                type="checkbox"
                id="pgValidityCheckbox"
                checked={customValidity}
                onChange={(e) => setCustomValidity(e.target.checked)}
              />
              <label htmlFor="pgValidityCheckbox" style={{ fontSize: '0.8rem', color: '#334155', cursor: 'pointer', fontWeight: '600' }}>
                Set custom message delivery validity period
              </label>
            </div>

            {customValidity && (
              <div style={{ marginTop: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input
                  type="number"
                  min="1"
                  max="720"
                  value={validityHours}
                  onChange={(e) => setValidityHours(e.target.value)}
                  style={{
                    width: '90px',
                    padding: '6px 10px',
                    borderRadius: '6px',
                    border: '1px solid #CBD5E1',
                    fontSize: '0.8rem',
                  }}
                />
                <span style={{ fontSize: '0.8rem', color: '#64748B' }}>Hours (Default: Marketing 24h, Utility 12h)</span>
              </div>
            )}
          </div>

          {/* Action Footer Bar */}
          <div
            style={{
              borderTop: '1px solid #F1F5F9',
              paddingTop: '18px',
              display: 'flex',
              justifyContent: 'flex-end',
              alignItems: 'center',
              gap: '12px',
              flexWrap: 'wrap',
            }}
          >
            <button
              type="button"
              onClick={onBack}
              style={{
                padding: '9px 18px',
                backgroundColor: '#FFFFFF',
                border: '1px solid #CBD5E1',
                borderRadius: '8px',
                color: '#475569',
                fontSize: '0.84rem',
                fontWeight: '600',
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => handleSubmit(true)}
              style={{
                padding: '9px 20px',
                backgroundColor: '#0F172A',
                border: 'none',
                borderRadius: '8px',
                color: '#FFFFFF',
                fontSize: '0.84rem',
                fontWeight: '700',
                cursor: isSubmitting ? 'not-allowed' : 'pointer',
              }}
            >
              Save &amp; Add Another
            </button>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => handleSubmit(false)}
              style={{
                padding: '9px 24px',
                backgroundColor: 'var(--company-brand-color, #F68713)',
                border: 'none',
                borderRadius: '8px',
                color: '#FFFFFF',
                fontSize: '0.84rem',
                fontWeight: '800',
                cursor: isSubmitting ? 'not-allowed' : 'pointer',
                boxShadow: '0 2px 4px var(--company-brand-border, rgba(246,135,19,0.3))',
              }}
            >
              {isSubmitting ? 'Submitting to Meta…' : 'Save & Submit Template'}
            </button>
          </div>
        </div>

        {/* ==================== RIGHT COLUMN: LIVE WHATSAPP PREVIEW ==================== */}
        <div
          style={{
            position: 'sticky',
            top: '80px',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
          }}
        >
          <div
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: '16px',
              overflow: 'hidden',
              border: '1px solid #E2E8F0',
              boxShadow: '0 4px 20px -2px rgba(15, 23, 42, 0.08)',
            }}
          >
            {/* Top Bar matching PatronPing theme */}
            <div
              style={{
                backgroundColor: '#0F172A',
                color: '#FFFFFF',
                padding: '14px 18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <MessageSquare size={16} color="#F68713" />
                <span style={{ fontSize: '0.86rem', fontWeight: '800', letterSpacing: '-0.01em' }}>
                  Live Message Preview
                </span>
              </div>
              <span
                style={{
                  fontSize: '0.68rem',
                  fontWeight: '700',
                  padding: '2px 8px',
                  borderRadius: '9999px',
                  backgroundColor: '#FFF3E6',
                  color: '#C2410C',
                }}
              >
                Meta HSM Compliant
              </span>
            </div>

            {/* Simulated WhatsApp Wallpaper */}
            <div
              style={{
                backgroundColor: '#ECE5DD',
                backgroundImage: 'radial-gradient(#D4CBC0 1px, transparent 1px)',
                backgroundSize: '16px 16px',
                padding: '22px 16px',
                minHeight: '380px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'flex-start',
              }}
            >
              {/* WhatsApp Message Bubble */}
              <div
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: '10px',
                  padding: '10px 12px',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.12)',
                  maxWidth: '100%',
                }}
              >
                {/* Media Header */}
                {headerType === 'media' && (
                  <div
                    style={{
                      height: headerMediaFormat === 'IMAGE' && headerMediaUrl ? 'auto' : '150px',
                      maxHeight: '240px',
                      backgroundColor: '#E2E8F0',
                      borderRadius: '8px',
                      overflow: 'hidden',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#475569',
                      marginBottom: '8px',
                    }}
                  >
                    {headerMediaFormat === 'IMAGE' ? (
                      headerMediaUrl ? (
                        <img
                          src={headerMediaUrl}
                          alt="Header Sample Preview"
                          style={{
                            width: '100%',
                            maxHeight: '220px',
                            objectFit: 'cover',
                            display: 'block',
                          }}
                        />
                      ) : (
                        <>
                          <ImageIcon size={32} color="#F68713" />
                          <span style={{ fontSize: '0.74rem', fontWeight: '700', marginTop: '6px' }}>
                            IMAGE HEADER
                          </span>
                          <span style={{ fontSize: '0.68rem', color: '#64748B', marginTop: '2px' }}>
                            Upload image to see live preview
                          </span>
                        </>
                      )
                    ) : headerMediaFormat === 'VIDEO' ? (
                      headerMediaUrl ? (
                        <div
                          style={{
                            position: 'relative',
                            width: '100%',
                            height: '150px',
                            backgroundColor: '#0F172A',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Video size={36} color="#FFFFFF" />
                          <span
                            style={{
                              position: 'absolute',
                              bottom: '8px',
                              left: '10px',
                              fontSize: '0.7rem',
                              color: '#FFFFFF',
                              backgroundColor: 'rgba(0,0,0,0.65)',
                              padding: '2px 8px',
                              borderRadius: '4px',
                            }}
                          >
                            {headerMediaFileName || 'Sample Video (MP4)'}
                          </span>
                        </div>
                      ) : (
                        <>
                          <Video size={32} color="#F68713" />
                          <span style={{ fontSize: '0.74rem', fontWeight: '700', marginTop: '6px' }}>
                            VIDEO HEADER
                          </span>
                        </>
                      )
                    ) : headerMediaFormat === 'DOCUMENT' ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '12px 14px', width: '100%', boxSizing: 'border-box', backgroundColor: '#F8FAFC' }}>
                        <div style={{ padding: '8px', borderRadius: '6px', backgroundColor: '#FEE2E2', color: '#DC2626' }}>
                          <FileText size={24} />
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: '0.8rem', fontWeight: '700', color: '#1E293B', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {headerMediaFileName || 'Sample_Document.pdf'}
                          </div>
                          <div style={{ fontSize: '0.7rem', color: '#64748B' }}>Document Header Attachment</div>
                        </div>
                      </div>
                    ) : (
                      <>
                        <MapPin size={32} color="#F68713" />
                        <span style={{ fontSize: '0.74rem', fontWeight: '700', marginTop: '6px' }}>
                          LOCATION HEADER
                        </span>
                        <span style={{ fontSize: '0.68rem', color: '#64748B', marginTop: '2px' }}>
                          GPS pin sent during broadcast
                        </span>
                      </>
                    )}
                  </div>
                )}

                {/* Text Header */}
                {headerType === 'text' && headerText && (
                  <div
                    style={{
                      fontSize: '0.92rem',
                      fontWeight: '800',
                      color: '#0F172A',
                      marginBottom: '6px',
                      lineHeight: 1.3,
                    }}
                  >
                    {headerText}
                  </div>
                )}

                {/* Body Text */}
                <div
                  style={{
                    fontSize: '0.84rem',
                    color: '#1E293B',
                    lineHeight: 1.5,
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                  }}
                >
                  {renderedPreviewBody}
                </div>

                {/* Footer Text */}
                {footerText && (
                  <div
                    style={{
                      fontSize: '0.72rem',
                      color: '#94A3B8',
                      marginTop: '6px',
                    }}
                  >
                    {footerText}
                  </div>
                )}

                {/* Timestamp & Read ticks */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'flex-end',
                    gap: '4px',
                    fontSize: '0.68rem',
                    color: '#94A3B8',
                    marginTop: '4px',
                  }}
                >
                  <span>12:45 PM</span>
                  <CheckCheck size={13} color="#0284C7" />
                </div>
              </div>

              {/* Action Buttons underneath message */}
              {buttons && buttons.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '6px' }}>
                  {buttons.map((b, idx) => (
                    <div
                      key={idx}
                      style={{
                        backgroundColor: '#FFFFFF',
                        borderRadius: '8px',
                        padding: '8px 12px',
                        boxShadow: '0 1px 1.5px rgba(0,0,0,0.08)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                        fontSize: '0.8rem',
                        fontWeight: '700',
                        color: b.type === 'PHONE_NUMBER' ? '#16A34A' : b.type === 'URL' ? '#0284C7' : '#F68713',
                      }}
                    >
                      {b.type === 'URL' && <ExternalLink size={13} />}
                      {b.type === 'PHONE_NUMBER' && <Phone size={13} />}
                      <span>{b.text || `Button #${idx + 1}`}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Guidelines Box */}
          <div
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: '12px',
              border: '1px solid #E2E8F0',
              padding: '14px 16px',
              fontSize: '0.76rem',
              color: '#64748B',
              lineHeight: 1.5,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '800', color: '#0F172A', marginBottom: '4px' }}>
              <ShieldCheck size={14} color="#F68713" />
              <span>Meta WhatsApp Guidelines</span>
            </div>
            Variables must be sequential starting from <code style={{ color: '#F68713' }}>&#123;&#123;1&#125;&#125;</code>. Approval typically takes 1 to 5 minutes by Meta's automated AI verification.
          </div>
        </div>
      </div>
    </div>
  );
}
