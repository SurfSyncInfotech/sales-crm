import React, { useState, useRef, useMemo } from 'react';
import EmojiPickerPopover from './EmojiPickerPopover';
import {
  X,
  Plus,
  Trash2,
  ExternalLink,
  Phone,
  CornerDownLeft,
  Image as ImageIcon,
  FileText,
  Video,
  MapPin,
  Smile,
  CheckCheck,
  AlertCircle,
  MessageSquare,
  Upload,
  Link as LinkIcon,
  Check,
} from 'lucide-react';

export default function WhatsappTemplateFormModal({
  isOpen,
  onClose,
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
      alert('Maximum 3 buttons allowed per WhatsApp template policy.');
      return;
    }
    setButtons([
      ...buttons,
      {
        id: Date.now(),
        type: 'QUICK_REPLY',
        text: 'Quick Reply',
        url_type: 'static',
        url: '',
        phone_number: '',
      },
    ]);
  };

  const handleUpdateButton = (id, field, value) => {
    setButtons((prev) =>
      prev.map((b) => (b.id === id ? { ...b, [field]: value } : b))
    );
  };

  const handleRemoveButton = (id) => {
    setButtons((prev) => prev.filter((b) => b.id !== id));
  };

  // Reset form
  const resetForm = () => {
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

  // Form submission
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
      // Map language name to code
      const langMap = {
        English: 'en',
        'English (UK)': 'en_GB',
        'English (US)': 'en_US',
        Hindi: 'hi',
        Bengali: 'bn',
        Gujarati: 'gu',
        Marathi: 'mr',
        Tamil: 'ta',
        Telugu: 'te',
        Urdu: 'ur',
      };
      const langCode = langMap[language] || 'en';

      const payload = {
        name: templateName.trim(),
        category,
        language: langCode,
        header_format:
          headerType === 'none'
            ? 'NONE'
            : headerType === 'text'
            ? 'TEXT'
            : headerMediaFormat,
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

      const res = await apiSaveFunction(payload);

      setSuccessMsg(res.message || 'WhatsApp Template submitted successfully for Meta approval!');

      if (onSaveSuccess) onSaveSuccess(res.template);

      if (andAddNew) {
        setTimeout(() => {
          resetForm();
          setIsSubmitting(false);
        }, 1200);
      } else {
        setTimeout(() => {
          resetForm();
          setIsSubmitting(false);
          onClose();
        }, 1500);
      }
    } catch (err) {
      console.error('Template submission error:', err);
      setErrorMsg(err.message || 'Failed to submit template to WhatsApp API.');
      setIsSubmitting(false);
    }
  };

  // Real-time Preview Text Parser
  const formattedPreviewBody = useMemo(() => {
    if (!bodyText) return 'Enter body message text to see live preview…';
    let text = bodyText;

    // Replace variables with neat sample chips
    text = text.replace(/\{\{(\d+)\}\}/g, '<span class="waba-prev-var">{{$1}}</span>');

    // Bold *word*
    text = text.replace(/\*([^*]+)\*/g, '<strong>$1</strong>');

    // Italic _word_
    text = text.replace(/_([^_]+)_/g, '<em>$1</em>');

    // Strikethrough ~word~
    text = text.replace(/~([^~]+)~/g, '<del>$1</del>');

    // Monospace ```word```
    text = text.replace(/```([^`]+)```/g, '<code>$1</code>');

    // Newlines
    text = text.replace(/\n/g, '<br/>');

    return text;
  }, [bodyText]);

  if (!isOpen) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 999999,
        backgroundColor: 'rgba(15, 23, 42, 0.75)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
        overflowY: 'auto',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '1240px',
          maxHeight: '94vh',
          backgroundColor: '#FFFFFF',
          borderRadius: '16px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          fontFamily: 'system-ui, -apple-system, sans-serif',
        }}
      >
        {/* Top Header / Breadcrumb Bar */}
        <div
          style={{
            padding: '16px 24px',
            borderBottom: '1px solid #E5E7EB',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: '#F9FAFB',
          }}
        >
          <div>
            <div style={{ fontSize: '12px', color: '#6B7280', fontWeight: 500, display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span>Official WhatsApp API</span>
              <span>&gt;</span>
              <span style={{ color: '#F68713', fontWeight: 700 }}>WhatsApp Templates</span>
            </div>
            <div style={{ fontSize: '18px', fontWeight: 800, color: '#0F172A', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <MessageSquare size={18} color="#F68713" />
              <span>WhatsApp Template Form</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              color: '#6B7280',
              cursor: 'pointer',
              padding: '6px',
              borderRadius: '8px',
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Alerts */}
        {errorMsg && (
          <div style={{ padding: '10px 24px', backgroundColor: '#FEF2F2', borderBottom: '1px solid #FCA5A5', color: '#B91C1C', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertCircle size={16} />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div style={{ padding: '10px 24px', backgroundColor: '#ECFDF5', borderBottom: '1px solid #6EE7B7', color: '#047857', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <CheckCheck size={16} />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Modal Body: 2 Columns */}
        <div
          style={{
            flex: 1,
            display: 'grid',
            gridTemplateColumns: '1.45fr 1fr',
            overflowY: 'auto',
            padding: '24px',
            gap: '28px',
            backgroundColor: '#FFFFFF',
          }}
        >
          {/* ==================== LEFT COLUMN: FORM ==================== */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            
            {/* 1. Template Name */}
            <div>
              <label style={{ display: 'block', fontSize: '13.5px', fontWeight: 600, color: '#1F2937', marginBottom: '4px' }}>
                Template Name <span style={{ color: '#EF4444' }}>*</span>
              </label>
              <input
                type="text"
                value={templateName}
                onChange={handleNameChange}
                placeholder="e.g. order_confirmation_v1"
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '6px',
                  border: '1px solid #D1D5DB',
                  fontSize: '13.5px',
                  outline: 'none',
                }}
              />
              <span style={{ display: 'block', fontSize: '11px', color: '#DC2626', marginTop: '4px' }}>
                Template name can only contain lowercase alphanumeric characters and underscores (_). No other characters or white space are allowed.
              </span>
            </div>

            {/* 2. Category */}
            <div>
              <label style={{ display: 'block', fontSize: '13.5px', fontWeight: 600, color: '#1F2937', marginBottom: '4px' }}>
                Category <span style={{ color: '#EF4444' }}>*</span>
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '6px',
                  border: '1px solid #D1D5DB',
                  fontSize: '13.5px',
                  backgroundColor: '#FFFFFF',
                  outline: 'none',
                }}
              >
                <option value="">--Select--</option>
                <option value="MARKETING">MARKETING</option>
                <option value="UTILITY">UTILITY</option>
                <option value="AUTHENTICATION">AUTHENTICATION</option>
              </select>
            </div>

            {/* 3. Language */}
            <div>
              <label style={{ display: 'block', fontSize: '13.5px', fontWeight: 600, color: '#1F2937', marginBottom: '4px' }}>
                Language <span style={{ color: '#EF4444' }}>*</span>
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '6px',
                  border: '1px solid #D1D5DB',
                  fontSize: '13.5px',
                  backgroundColor: '#FFFFFF',
                  outline: 'none',
                }}
              >
                <option value="English">English</option>
                <option value="English (UK)">English (UK)</option>
                <option value="English (US)">English (US)</option>
                <option value="Hindi">Hindi</option>
                <option value="Bengali">Bengali</option>
                <option value="Gujarati">Gujarati</option>
                <option value="Marathi">Marathi</option>
                <option value="Tamil">Tamil</option>
                <option value="Telugu">Telugu</option>
                <option value="Urdu">Urdu</option>
              </select>
            </div>

            {/* 4. Header (optional) */}
            <div style={{ borderTop: '1px solid #E5E7EB', paddingTop: '16px' }}>
              <label style={{ display: 'block', fontSize: '13.5px', fontWeight: 600, color: '#1F2937' }}>
                Header (optional)
              </label>
              <p style={{ margin: '2px 0 8px 0', fontSize: '11.5px', color: '#6B7280' }}>
                Add a title or choose which type of media you'll use for this header. Your title can't include more than one variable.
              </p>

              <div style={{ display: 'flex', gap: '10px', marginBottom: '10px' }}>
                <select
                  value={headerType}
                  onChange={(e) => setHeaderType(e.target.value)}
                  style={{
                    width: '180px',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    border: '1px solid #D1D5DB',
                    fontSize: '13px',
                    backgroundColor: '#FFFFFF',
                  }}
                >
                  <option value="none">None</option>
                  <option value="text">Text</option>
                  <option value="media">Media</option>
                </select>

                {headerType === 'media' && (
                  <select
                    value={headerMediaFormat}
                    onChange={(e) => {
                      setHeaderMediaFormat(e.target.value);
                      setHeaderMediaUrl('');
                      setHeaderMediaFileName('');
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    style={{
                      width: '180px',
                      padding: '8px 12px',
                      borderRadius: '6px',
                      border: '1px solid #D1D5DB',
                      fontSize: '13px',
                      backgroundColor: '#FFFFFF',
                    }}
                  >
                    <option value="IMAGE">Image</option>
                    <option value="VIDEO">Video</option>
                    <option value="DOCUMENT">Document</option>
                    <option value="LOCATION">Location</option>
                  </select>
                )}
              </div>

              {headerType === 'media' && headerMediaFormat !== 'LOCATION' && (
                <div style={{ marginTop: '10px', padding: '12px', backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                    <span style={{ fontSize: '12px', fontWeight: 600, color: '#374151' }}>
                      Sample {headerMediaFormat === 'IMAGE' ? 'Image' : headerMediaFormat === 'VIDEO' ? 'Video' : 'Document'} File <span style={{ color: '#EF4444' }}>*</span>
                    </span>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        type="button"
                        onClick={() => setMediaUploadMode('file')}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '3px 8px',
                          borderRadius: '4px',
                          fontSize: '11px',
                          fontWeight: 600,
                          cursor: 'pointer',
                          backgroundColor: mediaUploadMode === 'file' ? '#1E293B' : '#FFFFFF',
                          color: mediaUploadMode === 'file' ? '#FFFFFF' : '#4B5563',
                          border: '1px solid #D1D5DB',
                        }}
                      >
                        <Upload size={11} />
                        Upload File
                      </button>
                      <button
                        type="button"
                        onClick={() => setMediaUploadMode('url')}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '3px 8px',
                          borderRadius: '4px',
                          fontSize: '11px',
                          fontWeight: 600,
                          cursor: 'pointer',
                          backgroundColor: mediaUploadMode === 'url' ? '#1E293B' : '#FFFFFF',
                          color: mediaUploadMode === 'url' ? '#FFFFFF' : '#4B5563',
                          border: '1px solid #D1D5DB',
                        }}
                      >
                        <LinkIcon size={11} />
                        Enter URL
                      </button>
                    </div>
                  </div>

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
                            border: '2px dashed #D1D5DB',
                            borderRadius: '6px',
                            padding: '18px 14px',
                            backgroundColor: '#FFFFFF',
                            textAlign: 'center',
                            cursor: 'pointer',
                          }}
                        >
                          <Upload size={20} color="#F68713" style={{ margin: '0 auto 6px auto', display: 'block' }} />
                          <div style={{ fontSize: '13px', fontWeight: 600, color: '#1F2937' }}>
                            Click to upload sample {headerMediaFormat.toLowerCase()}
                          </div>
                          <div style={{ fontSize: '11px', color: '#6B7280', marginTop: '2px' }}>
                            {headerMediaFormat === 'IMAGE' ? 'PNG, JPG, WEBP (Max 16MB)' : 'Max 16MB file'}
                          </div>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', backgroundColor: '#FFFFFF', borderRadius: '6px', border: '1px solid #E5E7EB' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            {headerMediaFormat === 'IMAGE' && (
                              <img src={headerMediaUrl} alt="Thumbnail" style={{ width: '40px', height: '40px', borderRadius: '4px', objectFit: 'cover' }} />
                            )}
                            <div>
                              <div style={{ fontSize: '12px', fontWeight: 600, color: '#111827' }}>{headerMediaFileName}</div>
                              <div style={{ fontSize: '10.5px', color: '#16A34A', display: 'flex', alignItems: 'center', gap: '3px' }}>
                                <Check size={11} /> Ready for Meta preview
                              </div>
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              style={{ padding: '4px 8px', borderRadius: '4px', fontSize: '11px', backgroundColor: '#F3F4F6', border: '1px solid #D1D5DB', cursor: 'pointer' }}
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
                              style={{ padding: '4px 6px', borderRadius: '4px', backgroundColor: '#FEE2E2', color: '#DC2626', border: '1px solid #FCA5A5', cursor: 'pointer' }}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {mediaUploadMode === 'url' && (
                    <input
                      type="url"
                      value={headerMediaUrl.startsWith('data:') ? '' : headerMediaUrl}
                      onChange={(e) => {
                        setHeaderMediaUrl(e.target.value);
                        setHeaderMediaFileName(e.target.value.split('/').pop() || 'sample_media');
                      }}
                      placeholder="https://example.com/sample-image.jpg"
                      style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #D1D5DB', fontSize: '12.5px', boxSizing: 'border-box' }}
                    />
                  )}
                </div>
              )}

              {headerType === 'text' && (
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="text"
                    maxLength={60}
                    value={headerText}
                    onChange={(e) => setHeaderText(e.target.value)}
                    placeholder="Enter header text (max 60 chars)"
                    style={{
                      flex: 1,
                      padding: '8px 12px',
                      borderRadius: '6px',
                      border: '1px solid #D1D5DB',
                      fontSize: '13px',
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleAddHeaderVariable}
                    style={{
                      padding: '0 12px',
                      borderRadius: '6px',
                      border: '1px solid #D1D5DB',
                      backgroundColor: '#F3F4F6',
                      color: '#374151',
                      fontSize: '12px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    + Add variable
                  </button>
                </div>
              )}
            </div>

            {/* 5. Body */}
            <div style={{ borderTop: '1px solid #E5E7EB', paddingTop: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                <div>
                  <label style={{ fontSize: '13.5px', fontWeight: 600, color: '#1F2937' }}>
                    Body <span style={{ color: '#EF4444' }}>*</span>
                  </label>
                  <p style={{ margin: '2px 0 0 0', fontSize: '11.5px', color: '#6B7280' }}>
                    Enter the text for your message in the language you've selected.
                  </p>
                </div>

                {/* Add variable button matching UI */}
                <button
                  type="button"
                  onClick={handleAddBodyVariable}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '6px',
                    backgroundColor: '#1E293B',
                    color: '#FFFFFF',
                    fontSize: '12px',
                    fontWeight: 600,
                    border: 'none',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <Plus size={13} />
                  <span>Add variable</span>
                </button>
              </div>

              {/* Formatting Toolbar */}
              <div
                style={{
                  position: 'relative',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  backgroundColor: '#F9FAFB',
                  border: '1px solid #D1D5DB',
                  borderBottom: 'none',
                  borderTopLeftRadius: '6px',
                  borderTopRightRadius: '6px',
                  padding: '6px 10px',
                }}
              >
                <button
                  type="button"
                  onClick={() => insertFormatting('*')}
                  title="Bold (*text*)"
                  style={{
                    width: '28px',
                    height: '28px',
                    border: '1px solid #D1D5DB',
                    backgroundColor: '#FFFFFF',
                    borderRadius: '4px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    fontSize: '12px',
                  }}
                >
                  B
                </button>
                <button
                  type="button"
                  onClick={() => insertFormatting('_')}
                  title="Italic (_text_)"
                  style={{
                    width: '28px',
                    height: '28px',
                    border: '1px solid #D1D5DB',
                    backgroundColor: '#FFFFFF',
                    borderRadius: '4px',
                    fontStyle: 'italic',
                    cursor: 'pointer',
                    fontSize: '12px',
                  }}
                >
                  I
                </button>
                <button
                  type="button"
                  onClick={() => insertFormatting('~')}
                  title="Strikethrough (~text~)"
                  style={{
                    width: '28px',
                    height: '28px',
                    border: '1px solid #D1D5DB',
                    backgroundColor: '#FFFFFF',
                    borderRadius: '4px',
                    textDecoration: 'line-through',
                    cursor: 'pointer',
                    fontSize: '12px',
                  }}
                >
                  S
                </button>
                <button
                  type="button"
                  onClick={() => insertFormatting('```')}
                  title="Monospace (```text```)"
                  style={{
                    width: '28px',
                    height: '28px',
                    border: '1px solid #D1D5DB',
                    backgroundColor: '#FFFFFF',
                    borderRadius: '4px',
                    fontFamily: 'monospace',
                    cursor: 'pointer',
                    fontSize: '12px',
                  }}
                >
                  M
                </button>
                <button
                  type="button"
                  onClick={() => setShowEmojiPicker((prev) => !prev)}
                  title="Choose Emojis"
                  style={{
                    width: '28px',
                    height: '28px',
                    border: showEmojiPicker ? '1.5px solid #F68713' : '1px solid #D1D5DB',
                    backgroundColor: showEmojiPicker ? '#FFF3E6' : '#FFFFFF',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    fontSize: '12px',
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

              {/* Textarea */}
              <textarea
                ref={bodyRef}
                rows={5}
                maxLength={1024}
                value={bodyText}
                onChange={(e) => setBodyText(e.target.value)}
                placeholder="Enter text (use {{1}}, {{2}} for dynamic customer parameters)"
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  border: '1px solid #D1D5DB',
                  borderBottomLeftRadius: '6px',
                  borderBottomRightRadius: '6px',
                  fontSize: '13.5px',
                  outline: 'none',
                  fontFamily: 'inherit',
                  resize: 'vertical',
                }}
              />
              <div style={{ textAlign: 'right', fontSize: '11px', color: '#9CA3AF', marginTop: '2px' }}>
                {bodyText.length} / 1024
              </div>
            </div>

            {/* 6. Footer (optional) */}
            <div style={{ borderTop: '1px solid #E5E7EB', paddingTop: '16px' }}>
              <label style={{ display: 'block', fontSize: '13.5px', fontWeight: 600, color: '#1F2937' }}>
                Footer (optional)
              </label>
              <p style={{ margin: '2px 0 8px 0', fontSize: '11.5px', color: '#6B7280' }}>
                Add a short line of text to the bottom of your message template.
              </p>
              <input
                type="text"
                maxLength={60}
                value={footerText}
                onChange={(e) => setFooterText(e.target.value)}
                placeholder="Enter text (e.g. Reply STOP to unsubscribe)"
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  borderRadius: '6px',
                  border: '1px solid #D1D5DB',
                  fontSize: '13px',
                }}
              />
              <div style={{ textAlign: 'right', fontSize: '11px', color: '#9CA3AF', marginTop: '2px' }}>
                {footerText.length} / 60
              </div>
            </div>

            {/* 7. Buttons (optional) */}
            <div style={{ borderTop: '1px solid #E5E7EB', paddingTop: '16px' }}>
              <label style={{ display: 'block', fontSize: '13.5px', fontWeight: 600, color: '#1F2937' }}>
                Buttons (optional)
              </label>
              <p style={{ margin: '2px 0 6px 0', fontSize: '11.5px', color: '#6B7280' }}>
                Create buttons that let customers respond to your message or take action.
              </p>

              {/* Red warning note matching screenshot */}
              <div style={{ fontSize: '11px', color: '#DC2626', lineHeight: 1.4, marginBottom: '10px' }}>
                1. If you are inserting URL link, please make sure the host link fill on this template ex: http://waapi.surfsyncinfotech.in/&#123;&#123;1&#125;&#125; (for dynamic url) or ex: http://waapi.surfsyncinfotech.in (for static url).
              </div>

              {/* Add buttons green button */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '12px' }}>
                <button
                  type="button"
                  onClick={handleAddButton}
                  style={{
                    padding: '8px 18px',
                    borderRadius: '6px',
                    backgroundColor: 'var(--company-brand-color, #F68713)',
                    color: '#FFFFFF',
                    fontSize: '13px',
                    fontWeight: 700,
                    border: 'none',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    boxShadow: '0 1px 2px rgba(246, 135, 19, 0.25)',
                  }}
                >
                  <Plus size={14} />
                  <span>Add buttons</span>
                </button>

                <span style={{ fontSize: '11.5px', color: '#6B7280' }}>
                  ({buttons.length} / 3 added)
                </span>
              </div>

              {/* List of active buttons */}
              {buttons.map((b, idx) => (
                <div
                  key={b.id}
                  style={{
                    padding: '12px',
                    borderRadius: '8px',
                    backgroundColor: '#F9FAFB',
                    border: '1px solid #E5E7EB',
                    marginBottom: '10px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '12px', fontWeight: 700, color: '#4B5563' }}>
                        Button #{idx + 1}
                      </span>
                      <select
                        value={b.type}
                        onChange={(e) => handleUpdateButton(b.id, 'type', e.target.value)}
                        style={{
                          fontSize: '12px',
                          padding: '4px 8px',
                          borderRadius: '4px',
                          border: '1px solid #D1D5DB',
                        }}
                      >
                        <option value="QUICK_REPLY">Quick Reply</option>
                        <option value="PHONE_NUMBER">Call Phone Number</option>
                        <option value="URL">Visit Website (URL)</option>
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
                      <Trash2 size={14} />
                    </button>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: b.type === 'QUICK_REPLY' ? '1fr' : '1fr 1fr', gap: '10px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', color: '#6B7280', marginBottom: '2px' }}>
                        Button Label Text
                      </label>
                      <input
                        type="text"
                        maxLength={25}
                        value={b.text}
                        onChange={(e) => handleUpdateButton(b.id, 'text', e.target.value)}
                        placeholder="e.g. Interested"
                        style={{
                          width: '100%',
                          padding: '6px 10px',
                          borderRadius: '4px',
                          border: '1px solid #D1D5DB',
                          fontSize: '12.5px',
                        }}
                      />
                    </div>

                    {b.type === 'PHONE_NUMBER' && (
                      <div>
                        <label style={{ display: 'block', fontSize: '11px', color: '#6B7280', marginBottom: '2px' }}>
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
                            borderRadius: '4px',
                            border: '1px solid #D1D5DB',
                            fontSize: '12.5px',
                          }}
                        />
                      </div>
                    )}

                    {b.type === 'URL' && (
                      <div>
                        <label style={{ display: 'block', fontSize: '11px', color: '#6B7280', marginBottom: '2px' }}>
                          Website URL
                        </label>
                        <input
                          type="text"
                          value={b.url}
                          onChange={(e) => handleUpdateButton(b.id, 'url', e.target.value)}
                          placeholder="https://yourwebsite.com"
                          style={{
                            width: '100%',
                            padding: '6px 10px',
                            borderRadius: '4px',
                            border: '1px solid #D1D5DB',
                            fontSize: '12.5px',
                          }}
                        />
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {/* Groupings Reference Box */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '16px',
                  marginTop: '12px',
                  padding: '10px 14px',
                  borderRadius: '6px',
                  backgroundColor: '#F9FAFB',
                  border: '1px solid #E5E7EB',
                  fontSize: '11.5px',
                }}
              >
                <div>
                  <strong style={{ color: '#111827', display: 'block', marginBottom: '4px' }}>
                    Valid groupings
                  </strong>
                  <ul style={{ margin: 0, paddingLeft: '16px', color: '#4B5563', lineHeight: 1.5 }}>
                    <li>Quick reply (1 to 3 items)</li>
                    <li>Quick reply (1 to 2 items) with URL/Phone</li>
                    <li>URL, Phone (Call to Action items)</li>
                  </ul>
                </div>
                <div>
                  <strong style={{ color: '#DC2626', display: 'block', marginBottom: '4px' }}>
                    Invalid groupings
                  </strong>
                  <ul style={{ margin: 0, paddingLeft: '16px', color: '#6B7280', lineHeight: 1.5 }}>
                    <li>Quick reply (4 or more items)</li>
                    <li>URL, Quick reply, URL</li>
                  </ul>
                </div>
              </div>
            </div>

            {/* 8. Advanced Settings */}
            <div style={{ borderTop: '1px solid #E5E7EB', paddingTop: '16px' }}>
              <label style={{ display: 'block', fontSize: '13.5px', fontWeight: 600, color: '#1F2937' }}>
                Advanced settings
              </label>
              <p style={{ margin: '2px 0 8px 0', fontSize: '11.5px', color: '#6B7280', lineHeight: 1.4 }}>
                <strong>Message validity period:</strong> Set maximum period for which your message template should be delivered by Meta to a user. The default validity periods for Marketing is 24 hours and Utility is 12 hours.
              </p>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input
                  type="checkbox"
                  id="validityCheckbox"
                  checked={customValidity}
                  onChange={(e) => setCustomValidity(e.target.checked)}
                />
                <label htmlFor="validityCheckbox" style={{ fontSize: '12.5px', color: '#374151', cursor: 'pointer' }}>
                  Set custom validity period for message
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
                      padding: '5px 8px',
                      borderRadius: '4px',
                      border: '1px solid #D1D5DB',
                      fontSize: '12px',
                    }}
                  />
                  <span style={{ fontSize: '12px', color: '#6B7280' }}>hours</span>
                </div>
              )}
            </div>

            {/* 9. Bottom Actions Matching Image */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                paddingTop: '16px',
                borderTop: '1px solid #E5E7EB',
                marginTop: '10px',
              }}
            >
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handleSubmit(false)}
                style={{
                  padding: '9px 24px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--company-brand-color, #F68713)',
                  color: '#FFFFFF',
                  fontWeight: 700,
                  fontSize: '13.5px',
                  border: 'none',
                  cursor: isSubmitting ? 'not-allowed' : 'pointer',
                  opacity: isSubmitting ? 0.7 : 1,
                  boxShadow: '0 1px 2px var(--company-brand-border, rgba(246,135,19,0.3))',
                }}
              >
                {isSubmitting ? 'Saving…' : 'Save'}
              </button>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handleSubmit(true)}
                style={{
                  padding: '9px 24px',
                  borderRadius: '6px',
                  backgroundColor: '#0F172A',
                  color: '#FFFFFF',
                  fontWeight: 700,
                  fontSize: '13.5px',
                  border: 'none',
                  cursor: isSubmitting ? 'not-allowed' : 'pointer',
                  opacity: isSubmitting ? 0.7 : 1,
                }}
              >
                Save &amp; add New
              </button>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                style={{
                  padding: '9px 20px',
                  borderRadius: '6px',
                  backgroundColor: '#FFFFFF',
                  color: '#475569',
                  fontWeight: 700,
                  fontSize: '13.5px',
                  border: '1px solid #CBD5E1',
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
            </div>
          </div>

          {/* ==================== RIGHT COLUMN: MESSAGE PREVIEW ==================== */}
          <div
            style={{
              position: 'sticky',
              top: 0,
              display: 'flex',
              flexDirection: 'column',
              height: 'fit-content',
            }}
          >
            <div
              style={{
                borderRadius: '16px',
                overflow: 'hidden',
                boxShadow: '0 8px 30px rgba(0, 0, 0, 0.12)',
                border: '1px solid #E5E7EB',
                backgroundColor: '#FFFFFF',
              }}
            >
              {/* WhatsApp Preview Header matching PatronPing Theme */}
              <div
                style={{
                  backgroundColor: '#0F172A',
                  color: '#FFFFFF',
                  padding: '12px 18px',
                  fontWeight: 700,
                  fontSize: '13.5px',
                  letterSpacing: '0.02em',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <span>Live Message Preview</span>
                <span style={{ fontSize: '11px', opacity: 0.9, fontWeight: 700, color: '#F68713' }}>Meta HSM Preview</span>
              </div>

              {/* Wallpaper Stage */}
              <div
                style={{
                  backgroundColor: '#ECE5DD',
                  backgroundImage: 'radial-gradient(#D4CBC0 1px, transparent 1px)',
                  backgroundSize: '16px 16px',
                  padding: '24px 18px',
                  minHeight: '440px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'flex-start',
                }}
              >
                {/* Chat Bubble */}
                <div
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '8px',
                    padding: '8px 10px',
                    maxWidth: '100%',
                    boxShadow: '0 1px 1.5px rgba(0, 0, 0, 0.15)',
                    position: 'relative',
                  }}
                >
                  {/* Media Header Preview */}
                  {headerType === 'media' && (
                    <div
                      style={{
                        backgroundColor: '#E2E8F0',
                        borderRadius: '6px',
                        overflow: 'hidden',
                        height: headerMediaFormat === 'IMAGE' && headerMediaUrl ? 'auto' : '140px',
                        maxHeight: '220px',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#64748B',
                        marginBottom: '8px',
                      }}
                    >
                      {headerMediaFormat === 'IMAGE' ? (
                        headerMediaUrl ? (
                          <img
                            src={headerMediaUrl}
                            alt="Header Preview"
                            style={{ width: '100%', maxHeight: '200px', objectFit: 'cover', display: 'block' }}
                          />
                        ) : (
                          <>
                            <ImageIcon size={32} color="#F68713" />
                            <span style={{ fontSize: '11px', fontWeight: 600, marginTop: '4px' }}>
                              IMAGE HEADER (Upload to preview)
                            </span>
                          </>
                        )
                      ) : headerMediaFormat === 'VIDEO' ? (
                        headerMediaUrl ? (
                          <div style={{ position: 'relative', width: '100%', height: '140px', backgroundColor: '#0F172A', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <Video size={36} color="#FFFFFF" />
                          </div>
                        ) : (
                          <>
                            <Video size={32} color="#F68713" />
                            <span style={{ fontSize: '11px', fontWeight: 600, marginTop: '4px' }}>
                              VIDEO HEADER
                            </span>
                          </>
                        )
                      ) : headerMediaFormat === 'DOCUMENT' ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px', width: '100%', boxSizing: 'border-box' }}>
                          <FileText size={24} color="#DC2626" />
                          <span style={{ fontSize: '11px', fontWeight: 600, color: '#1F2937' }}>
                            {headerMediaFileName || 'Document.pdf'}
                          </span>
                        </div>
                      ) : (
                        <>
                          <MapPin size={32} color="#F68713" />
                          <span style={{ fontSize: '11px', fontWeight: 600, marginTop: '4px' }}>
                            LOCATION HEADER
                          </span>
                        </>
                      )}
                    </div>
                  )}

                  {/* Text Header Preview */}
                  {headerType === 'text' && headerText && (
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: '14px',
                        color: '#111827',
                        marginBottom: '6px',
                        lineHeight: 1.3,
                      }}
                    >
                      {headerText.replace('{{1}}', '[Customer Name]')}
                    </div>
                  )}

                  {/* Body Preview */}
                  <div
                    style={{
                      fontSize: '13px',
                      color: '#111827',
                      lineHeight: 1.45,
                      wordBreak: 'break-word',
                    }}
                    dangerouslySetInnerHTML={{ __html: formattedPreviewBody }}
                  />

                  {/* Footer Preview */}
                  {footerText && (
                    <div
                      style={{
                        fontSize: '11px',
                        color: '#667781',
                        marginTop: '6px',
                        lineHeight: 1.3,
                      }}
                    >
                      {footerText}
                    </div>
                  )}

                  {/* Timestamp & Ticks */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'flex-end',
                      gap: '4px',
                      marginTop: '4px',
                      fontSize: '10.5px',
                      color: '#667781',
                    }}
                  >
                    <span>12:45 PM</span>
                    <CheckCheck size={14} color="#53BDEB" />
                  </div>
                </div>

                {/* WhatsApp Action Buttons Preview */}
                {buttons.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '4px' }}>
                    {buttons.map((b) => (
                      <div
                        key={b.id}
                        style={{
                          backgroundColor: '#FFFFFF',
                          borderRadius: '8px',
                          padding: '8px 12px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                          color: '#00A884',
                          fontWeight: 600,
                          fontSize: '13px',
                          boxShadow: '0 1px 1px rgba(0,0,0,0.1)',
                          cursor: 'pointer',
                        }}
                      >
                        {b.type === 'PHONE_NUMBER' && <Phone size={13} />}
                        {b.type === 'URL' && <ExternalLink size={13} />}
                        {b.type === 'QUICK_REPLY' && <CornerDownLeft size={13} />}
                        <span>{b.text || 'Button'}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Global style for variable chip inside preview */}
        <style>{`
          .waba-prev-var {
            background-color: #DCFCE7;
            color: #166534;
            font-weight: 700;
            padding: 1px 5px;
            border-radius: 4px;
            font-size: 11.5px;
            border: 1px dashed #22C55E;
          }
        `}</style>
      </div>
    </div>
  );
}
