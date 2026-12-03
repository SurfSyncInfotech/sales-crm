import { useState, useEffect, useRef, useMemo } from 'react';
import {
  MessageSquare,
  Search,
  Send,
  X,
  Phone,
  Paperclip,
  Check,
  CheckCheck,
  User,
  Clock,
  Sparkles,
  ExternalLink,
  RefreshCw,
  Image as ImageIcon,
  ArrowLeft,
  Smile,
  Mic,
  MessageSquareText,
  Lock,
  FileText,
  Download,
  UserCheck,
  MoreVertical,
  ChevronDown,
  Copy,
  Info,
  UploadCloud,
} from 'lucide-react';
import { companyApi, API_BASE } from '../api/client';
import EmojiPickerPopover from './EmojiPickerPopover';
import './WhatsAppChatModal.css';

const KNOWN_TEMPLATES = {
  greetings: 'Hello! 👋 Welcome to SurfSync Infotech Pvt. Ltd.\n\nThank you for contacting us. Please let us know how we can help you, and our team will get back to you shortly.',
  welcome: 'Welcome to SurfSync Infotech! We are thrilled to partner with you to grow your business.',
  services: 'Explore our full suite of professional IT services, custom development, and digital marketing consulting.',
  main_menu: 'Please select an option below to explore our services, products, or career opportunities.',
  follow_up: 'Hello! Following up on our recent conversation. Let us know how we can assist you further!',
  unlock_secret: 'Unlock Secret to High Conversions! Get exclusive strategies for 10x ROI.',
  ai_automation_solutions: 'Accelerate your business with our AI-powered automation workflows and robotic process pipelines.',
  cloud_devops_solutions: 'Streamline your infrastructure with end-to-end Cloud migration, CI/CD pipelines, and DevOps consulting.',
  website_mobile_app_development: 'Build next-gen web applications and iOS/Android mobile apps engineered for high performance.',
  custom_software: 'Need tailored business software? Our team designs and builds customized enterprise platforms.',
  products: 'Discover our wide range of business software products and enterprise solutions.',
  career: 'Explore exciting career opportunities with us at SurfSync Infotech. Send us your resume today!',
};

const TEMPLATE_BUTTONS = {
  main_menu: ['Explore Services', 'Explore our Products', 'Explore career with us'],
};

// Subtle Web Audio API chime for native WhatsApp experience
function playSentSound() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(580, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.09);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
  } catch (_) {}
}

function getTemplateKey(body) {
  if (!body) return null;
  const match = String(body).trim().match(/\[?\s*Template\s*:\s*([a-zA-Z0-9_\-]+)\s*\]?/i);
  return match ? match[1].toLowerCase() : null;
}

function resolveMessageText(body, payload, contactName = '') {
  let text = body;
  let payloadData = null;
  if (payload) {
    try {
      payloadData = typeof payload === 'string' ? JSON.parse(payload) : payload;
    } catch (e) {
      payloadData = null;
    }
  }

  if (typeof text === 'string') {
    const match = text.trim().match(/\[?\s*Template\s*:\s*([a-zA-Z0-9_\-]+)\s*\]?/i);
    if (match) {
      const key = match[1].toLowerCase();
      let tBody = KNOWN_TEMPLATES[key] || `Hello! Welcome to SurfSync Infotech. How can we assist you today?`;
      if (payloadData?.template?.components?.[0]?.parameters) {
        const params = payloadData.template.components[0].parameters;
        params.forEach((p, idx) => {
          const val = p.text || p.value || '';
          tBody = tBody.replace(new RegExp(`\\{\\{${idx + 1}\\}\\}`, 'g'), val);
        });
      }
      if (contactName) {
        tBody = tBody.replace(/\{\{1\}\}/g, contactName);
      }
      tBody = tBody.replace(/\{\{\d+\}\}/g, '').trim();
      return tBody;
    }
  }

  if (!text || typeof text !== 'string' || !text.trim() || text.trim() === 'Photo' || text.trim() === '[Photo]' || text.trim() === 'Photo / Attachment') {
    const extracted =
      payloadData?.text?.body ||
      payloadData?.caption ||
      payloadData?.interactive?.button_reply?.title ||
      payloadData?.interactive?.list_reply?.title ||
      payloadData?.button?.text ||
      payloadData?.reaction?.emoji ||
      (payloadData?.location ? `📍 Location: ${payloadData.location.name || 'Shared Location'}` : '') ||
      (payloadData?.document?.filename ? `📄 ${payloadData.document.filename}` : '') ||
      '';
    if (extracted && extracted.trim()) {
      return extracted.trim();
    }
  }

  if (text && typeof text === 'string' && text.trim()) {
    return text.trim();
  }

  return '';
}

function formatChatDateTime(isoString) {
  if (!isoString) return '';
  try {
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return '';
    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();
    const timeStr = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true });

    if (isToday) return timeStr;
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
    return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  } catch (e) {
    return '';
  }
}

function getLeadActivityStatus(messages, currentLead) {
  // Find last incoming message from the lead
  const lastInbound = Array.isArray(messages)
    ? [...messages].reverse().find((m) => m.direction === 'in')
    : null;

  const lastAnyMsg = Array.isArray(messages) && messages.length > 0
    ? messages[messages.length - 1]
    : null;

  const activityTime = lastInbound?.created_at || currentLead?.last_message_at || lastAnyMsg?.created_at;

  if (!activityTime) {
    return {
      statusText: 'Offline',
      isRecent: false,
    };
  }

  try {
    const actDate = new Date(activityTime);
    if (isNaN(actDate.getTime())) {
      return { statusText: 'Offline', isRecent: false };
    }
    const now = new Date();
    const diffMs = now.getTime() - actDate.getTime();
    const diffMins = Math.floor(diffMs / (60 * 1000));
    const diffHours = Math.floor(diffMs / (3600 * 1000));

    // If inbound received in the last 15 minutes
    if (lastInbound && diffMins < 15) {
      return {
        statusText: 'Active now',
        isRecent: true,
      };
    }

    // If within 24 hours (WhatsApp session window)
    if (lastInbound && diffHours < 24) {
      if (diffHours < 1) {
        return {
          statusText: `Active ${diffMins}m ago`,
          isRecent: true,
        };
      }
      const timeStr = actDate.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true });
      const isToday = actDate.toDateString() === now.toDateString();
      return {
        statusText: isToday ? `Active today at ${timeStr}` : `Active yesterday at ${timeStr}`,
        isRecent: true,
      };
    }

    // Older activity or only outbound
    const isToday = actDate.toDateString() === now.toDateString();
    if (isToday) {
      const timeStr = actDate.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true });
      return {
        statusText: `Last seen today at ${timeStr}`,
        isRecent: false,
      };
    }

    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    if (actDate.toDateString() === yesterday.toDateString()) {
      const timeStr = actDate.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true });
      return {
        statusText: `Last seen yesterday at ${timeStr}`,
        isRecent: false,
      };
    }

    const dateStr = actDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    return {
      statusText: `Last seen ${dateStr}`,
      isRecent: false,
    };
  } catch (e) {
    return { statusText: 'Offline', isRecent: false };
  }
}

export default function WhatsAppChatModal({
  isOpen,
  onClose,
  lead = null,
  initialSalespersonId = 'all',
  initialLeadId: propInitialLeadId = null,
}) {
  const targetLeadId = propInitialLeadId || lead?.id || null;
  const [salespersons, setSalespersons] = useState([]);
  const [selectedSalesperson, setSelectedSalesperson] = useState(initialSalespersonId);
  const [conversations, setConversations] = useState([]);
  
  // NEVER auto-open a chat unless initialLeadId / lead was explicitly clicked by the user!
  const [selectedLeadId, setSelectedLeadId] = useState(targetLeadId);
  const [activeLead, setActiveLead] = useState(lead || null);
  const [mobileView, setMobileView] = useState(targetLeadId ? 'chat' : 'list');
  const [messages, setMessages] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [search, setSearch] = useState('');
  const [filterChip, setFilterChip] = useState('all'); // 'all' | 'unread' | 'followup' | 'won'
  const [inputText, setInputText] = useState('');
  const [loadingList, setLoadingList] = useState(false);
  const [loadingChat, setLoadingChat] = useState(false);
  const [sending, setSending] = useState(false);
  
  // Modals & Drawers
  const [showMediaModal, setShowMediaModal] = useState(false);
  const [selectedMediaFile, setSelectedMediaFile] = useState(null);
  const [mediaPreview, setMediaPreview] = useState(null);
  const [mediaType, setMediaType] = useState('image'); // 'image' | 'video'
  const [mediaCaption, setMediaCaption] = useState('');
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const mediaFileInputRef = useRef(null);

  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [showTemplatesModal, setShowTemplatesModal] = useState(false);
  const [showDrawer, setShowDrawer] = useState(false);
  const [drawerNotes, setDrawerNotes] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);

  const chatEndRef = useRef(null);
  const chatMessagesRef = useRef(null);
  const isAtBottomRef = useRef(true);
  const selectedLeadIdRef = useRef(selectedLeadId);
  const prevLeadIdRef = useRef(selectedLeadId);
  const justSentRef = useRef(false);
  const textareaRef = useRef(null);

  // Prevent background scroll and hide floating widgets (like Jarvis HUD floater) while WhatsApp modal is active
  const userClosedChatRef = useRef(false);
  const didInitRef = useRef(false);

  useEffect(() => {
    if (!isOpen) return;
    document.body.classList.add('wa-modal-active');
    return () => {
      document.body.classList.remove('wa-modal-active');
    };
  }, [isOpen]);

  useEffect(() => {
    selectedLeadIdRef.current = selectedLeadId;
  }, [selectedLeadId]);

  useEffect(() => {
    if (lead) {
      setActiveLead(lead);
    }
  }, [lead]);

  useEffect(() => {
    if (!didInitRef.current && targetLeadId && !userClosedChatRef.current) {
      didInitRef.current = true;
      setSelectedLeadId(targetLeadId);
      selectedLeadIdRef.current = targetLeadId;
      isAtBottomRef.current = true;
      setMobileView('chat');
    }
  }, [targetLeadId]);

  function handleScroll() {
    const el = chatMessagesRef.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 100;
    isAtBottomRef.current = atBottom;
  }

  // Load salespersons
  useEffect(() => {
    if (!isOpen) return;
    companyApi
      .whatsappSalespersons()
      .then((res) => {
        setSalespersons(res.salespersons || []);
      })
      .catch((err) => console.error('Failed to load salespersons:', err));
  }, [isOpen]);

  // Load conversations list - pure list fetch, NEVER touches or forces selectedLeadId
  async function loadConversations(spId = selectedSalesperson, q = search, silent = false) {
    if (!silent) setLoadingList(true);
    try {
      const res = await companyApi.whatsappConversations(spId, q);
      const list = (res.conversations || []).map((item) => {
        if (selectedLeadIdRef.current && Number(item.lead_id) === Number(selectedLeadIdRef.current)) {
          return { ...item, unread_count: 0 };
        }
        return item;
      });
      setConversations(list);
    } catch (err) {
      console.error('Failed to load conversations:', err);
    } finally {
      if (!silent) setLoadingList(false);
    }
  }

  useEffect(() => {
    if (isOpen) {
      loadConversations(selectedSalesperson, search);
    }
  }, [isOpen, selectedSalesperson]);

  // Debounced search
  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      loadConversations(selectedSalesperson, search);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Load messages for selected lead
  async function loadMessages(leadId, silent = false) {
    if (!leadId) {
      setActiveLead(null);
      setMessages([]);
      return;
    }
    if (!silent) setLoadingChat(true);
    try {
      const res = await companyApi.whatsappMessages(leadId);
      setActiveLead(res.lead || null);
      // Immediately clear unread_count for this active lead in conversations
      setConversations((prev) =>
        prev.map((item) => (item.lead_id === Number(leadId) ? { ...item, unread_count: 0 } : item))
      );
      setDrawerNotes(res.lead?.notes || '');
      setMessages((prev) => {
        const next = res.messages || [];
        if (prev.length === next.length) {
          const isSame = prev.every((m, idx) => m.id === next[idx]?.id && m.status === next[idx]?.status);
          if (isSame) return prev;
        }
        return next;
      });
      setReminders(res.reminders || []);
    } catch (err) {
      console.error('Failed to load messages for lead:', err);
    } finally {
      if (!silent) setLoadingChat(false);
    }
  }

  useEffect(() => {
    if (isOpen && selectedLeadId) {
      loadMessages(selectedLeadId);
    }
  }, [isOpen, selectedLeadId]);

  // Polling for live incoming messages every 4 seconds
  useEffect(() => {
    if (!isOpen) return;
    const interval = setInterval(() => {
      if (selectedLeadIdRef.current) {
        loadMessages(selectedLeadIdRef.current, true);
      }
      loadConversations(selectedSalesperson, search, true);
    }, 4000);
    return () => clearInterval(interval);
  }, [isOpen, selectedSalesperson, search]);

  // Smart auto-scroll
  useEffect(() => {
    if (prevLeadIdRef.current !== selectedLeadId) {
      prevLeadIdRef.current = selectedLeadId;
      isAtBottomRef.current = true;
      if (chatEndRef.current) {
        chatEndRef.current.scrollIntoView({ behavior: 'auto' });
      }
      return;
    }

    if (justSentRef.current) {
      justSentRef.current = false;
      isAtBottomRef.current = true;
      if (chatEndRef.current) {
        chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
      }
      return;
    }

    if (isAtBottomRef.current && chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, selectedLeadId]);

  // Send text message
  async function handleSend(e) {
    if (e) e.preventDefault();
    if (!inputText.trim() || !selectedLeadId || sending) return;

    const textToSend = inputText.trim();
    setInputText('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    setSending(true);
    justSentRef.current = true;
    playSentSound();

    try {
      const res = await companyApi.whatsappSendMessage(selectedLeadId, {
        text: textToSend,
        type: 'text',
      });
      const rawMsg = res.message || {};
      const newMsg = {
        ...rawMsg,
        id: rawMsg.id || Date.now(),
        lead_id: selectedLeadId,
        direction: 'out',
        msg_type: rawMsg.msg_type || 'text',
        body: rawMsg.body || textToSend,
        status: rawMsg.status || 'sent',
        created_at: rawMsg.created_at || new Date().toISOString(),
      };
      setMessages((prev) => [...prev, newMsg]);
      setConversations((prev) =>
        prev.map((c) =>
          c.lead_id === selectedLeadId
            ? {
                ...c,
                last_message: textToSend,
                last_message_at: new Date().toISOString(),
                last_msg_direction: 'out',
              }
            : c
        )
      );
    } catch (err) {
      alert(err.message || 'Failed to send message');
    } finally {
      setSending(false);
    }
  }

  // Handle media file selection from admin laptop
  function handleMediaFileSelect(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    const isVid = file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v)$/i.test(file.name);
    setMediaType(isVid ? 'video' : 'image');
    setSelectedMediaFile(file);
    setMediaCaption('');

    const reader = new FileReader();
    reader.onload = (event) => {
      setMediaPreview(event.target.result);
      setShowMediaModal(true);
    };
    reader.readAsDataURL(file);

    e.target.value = '';
  }

  // Send photo or video from admin laptop
  async function handleSendMedia() {
    if (!selectedMediaFile || !mediaPreview || !selectedLeadId || sending || uploadingMedia) return;
    setUploadingMedia(true);
    setSending(true);
    justSentRef.current = true;
    playSentSound();

    try {
      // 1. Upload local file to backend
      const uploadRes = await companyApi.whatsappUploadMedia({
        filename: selectedMediaFile.name,
        base64Data: mediaPreview,
        type: mediaType,
      });

      if (!uploadRes?.url) {
        throw new Error(uploadRes?.message || 'Failed to upload media file');
      }

      // 2. Send via WhatsApp message API
      const cleanCaption = mediaCaption.trim() ? mediaCaption.trim() : undefined;
      const res = await companyApi.whatsappSendMessage(selectedLeadId, {
        type: mediaType,
        link: uploadRes.url,
        caption: cleanCaption,
      });

      const rawMsg = res.message || {};
      const newMsg = {
        ...rawMsg,
        id: rawMsg.id || Date.now(),
        lead_id: selectedLeadId,
        direction: 'out',
        msg_type: mediaType,
        body: rawMsg.body || cleanCaption || '',
        payload: rawMsg.payload || JSON.stringify({ link: uploadRes.url, caption: cleanCaption || '' }),
        status: rawMsg.status || 'sent',
        created_at: rawMsg.created_at || new Date().toISOString(),
      };
      setMessages((prev) => {
        if (prev.some((m) => m.id === newMsg.id)) return prev;
        return [...prev, newMsg];
      });
      setShowMediaModal(false);
      setSelectedMediaFile(null);
      setMediaPreview(null);
      setMediaCaption('');
    } catch (err) {
      alert(err.message || 'Failed to send media file');
    } finally {
      setUploadingMedia(false);
      setSending(false);
    }
  }

  // Send pre-approved template immediately
  async function handleSendTemplate(tplKey) {
    const text = KNOWN_TEMPLATES[tplKey];
    if (!text || !selectedLeadId || sending) return;
    setInputText(text);
    if (textareaRef.current) {
      setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.style.height = 'auto';
          textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 120) + 'px';
        }
      }, 50);
    }
    setShowTemplatesModal(false);
    setShowAttachMenu(false);
  }

  // Update lead status in drawer
  async function handleUpdateLeadStatus(newStatus) {
    if (!activeLead?.id) return;
    try {
      await companyApi.updateLead(activeLead.id, { status: newStatus });
      setActiveLead((prev) => ({ ...prev, status: newStatus }));
      setConversations((prev) =>
        prev.map((c) => (c.lead_id === activeLead.id ? { ...c, status: newStatus } : c))
      );
    } catch (e) {
      console.warn('Status update warning:', e.message);
    }
  }

  // Save drawer notes
  async function handleSaveNotes() {
    if (!activeLead?.id) return;
    setSavingNotes(true);
    try {
      await companyApi.updateLead(activeLead.id, { notes: drawerNotes });
      setActiveLead((prev) => ({ ...prev, notes: drawerNotes }));
    } catch (e) {
      console.warn('Notes save error:', e.message);
    } finally {
      setSavingNotes(false);
    }
  }

  // Filter conversations list by chip: ONLY 'all' and 'unread'
  const filteredConversations = useMemo(() => {
    return conversations.filter((c) => {
      if (filterChip === 'unread') {
        const count = Number(c.unread_count || 0);
        return count > 0 && Number(selectedLeadId) !== Number(c.lead_id);
      }
      return true;
    });
  }, [conversations, filterChip, selectedLeadId]);

  if (!isOpen) return null;

  return (
    <div className="wa-modal-overlay" onClick={onClose}>
      <div className="wa-modal-container" onClick={(e) => e.stopPropagation()}>
        <div className="wa-modal-body">
          {/* ==================== LEFT COLUMN: CHATS LIST ==================== */}
          <div className={`wa-sidebar-col ${mobileView === 'chat' ? 'mobile-hide' : ''}`}>
            {/* Native WhatsApp Web Sidebar Header */}
            <div className="wa-sidebar-header">
              <div className="wa-sidebar-user">
                <div className="wa-sidebar-avatar">
                  <span>SS</span>
                  <div className="wa-online-dot" />
                </div>
                <div className="wa-sidebar-brand">
                  <div className="wa-sidebar-title">
                    <span>WhatsApp</span>
                  </div>
                </div>
              </div>

              {/* Sidebar Action Buttons */}
              <div className="wa-sidebar-actions">
                {/* Dynamic Salesperson Selector Filter */}
                <select
                  value={selectedSalesperson}
                  onChange={(e) => setSelectedSalesperson(e.target.value)}
                  className="wa-sp-filter-select"
                  title="Filter leads by Sales Representative"
                >
                  <option value="all">All Reps</option>
                  {salespersons.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.name}
                    </option>
                  ))}
                </select>

                {/* Refresh */}
                <button
                  type="button"
                  onClick={() => {
                    loadConversations(selectedSalesperson, search);
                    if (selectedLeadId) loadMessages(selectedLeadId);
                  }}
                  className="wa-top-icon-btn"
                  title="Sync Messages"
                >
                  <RefreshCw size={16} />
                </button>

                {/* Close Modal */}
                <button
                  type="button"
                  onClick={onClose}
                  className="wa-top-icon-btn"
                  title="Close WhatsApp Web"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Search Box & WhatsApp Filter Chips */}
            <div className="wa-search-container">
              <div className="wa-search-pill">
                <Search size={16} color="#54656F" />
                <input
                  type="text"
                  placeholder="Search or start new chat"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="wa-search-input"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#54656F' }}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {/* Filter Chips Bar: ONLY All and Unread */}
              <div className="wa-filter-chips">
                {[
                  { key: 'all', label: 'All' },
                  { key: 'unread', label: 'Unread' },
                ].map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => setFilterChip(chip.key)}
                    className={`wa-chip ${filterChip === chip.key ? 'active' : ''}`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Conversation List */}
            <div className="wa-conv-list">
              {loadingList ? (
                <div style={{ padding: '3rem 1rem', textAlign: 'center', color: '#667781', fontSize: '0.86rem' }}>
                  Connecting to WhatsApp conversations...
                </div>
              ) : filteredConversations.length === 0 ? (
                <div style={{ padding: '3rem 1.5rem', textAlign: 'center', color: '#667781' }}>
                  <MessageSquare size={36} style={{ margin: '0 auto 10px auto', opacity: 0.3 }} />
                  <div style={{ fontSize: '0.92rem', fontWeight: '700', color: '#111B21' }}>No chats found</div>
                  <div style={{ fontSize: '0.78rem', marginTop: '4px' }}>
                    {search ? `No conversations matching "${search}"` : 'No messages in this filter.'}
                  </div>
                </div>
              ) : (
                filteredConversations.map((c) => {
                  const isSelected = Number(c.lead_id) === Number(selectedLeadId);
                  const isUnread = Number(selectedLeadId) !== Number(c.lead_id) && Number(c.unread_count || 0) > 0;
                  const initial = (c.lead_name || 'L').charAt(0).toUpperCase();

                  // Subtle pastel colors for avatars
                  const colors = ['#00A884', '#1E88E5', '#8E24AA', '#D81B60', '#FB8C00', '#43A047'];
                  const avatarColor = colors[Math.abs(c.lead_id || 0) % colors.length];

                  return (
                    <div
                      key={c.lead_id}
                      onClick={() => {
                        userClosedChatRef.current = false;
                        setSelectedLeadId(c.lead_id);
                        selectedLeadIdRef.current = c.lead_id;
                        setActiveLead({
                          id: c.lead_id,
                          name: c.lead_name,
                          phone: c.phone,
                          salesperson_name: c.salesperson_name,
                          ...c,
                        });
                        // Immediately clear unread_count for clicked lead in state
                        setConversations((prev) =>
                          prev.map((item) => (Number(item.lead_id) === Number(c.lead_id) ? { ...item, unread_count: 0 } : item))
                        );
                        isAtBottomRef.current = true;
                        setMobileView('chat');
                      }}
                      className={`wa-conv-item ${isSelected ? 'selected' : ''}`}
                    >
                      {/* Avatar */}
                      <div className="wa-conv-avatar" style={{ backgroundColor: avatarColor }}>
                        {initial}
                      </div>

                      {/* Info */}
                      <div className="wa-conv-info">
                        <div className="wa-conv-row1">
                          <span className="wa-conv-name">{c.lead_name}</span>
                          <span className={`wa-conv-time ${isUnread ? 'unread' : ''}`}>
                            {formatChatDateTime(c.last_message_at)}
                          </span>
                        </div>

                        {/* Phone & Salesperson Tag */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '1px' }}>
                          <span style={{ fontSize: '0.72rem', color: '#667781', fontFamily: 'monospace' }}>
                            {c.phone || 'WhatsApp Lead'}
                          </span>
                          {c.salesperson_name && (
                            <span
                              style={{
                                fontSize: '0.66rem',
                                fontWeight: '700',
                                backgroundColor: '#F0F2F5',
                                color: '#008069',
                                padding: '1px 5px',
                                borderRadius: '4px',
                              }}
                            >
                              {c.salesperson_name}
                            </span>
                          )}
                        </div>

                        {/* Last Message Snippet + Unread Counter */}
                        <div className="wa-conv-row2">
                          <div className={`wa-conv-snippet ${isUnread ? 'unread' : ''}`}>
                            {c.last_msg_direction === 'out' && (
                              <CheckCheck size={14} color={c.last_msg_status === 'read' ? '#53BDEB' : '#8696A0'} />
                            )}
                            {c.last_msg_type === 'image' ? (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', color: '#008069' }}>
                                <ImageIcon size={13} /> Photo
                              </span>
                            ) : (
                              <span>{resolveMessageText(c.last_message) || 'Message'}</span>
                            )}
                          </div>

                          {isUnread && (
                            <span className="wa-unread-badge">
                              {c.unread_count}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* ==================== RIGHT COLUMN: CHAT OR EMPTY SCREEN ==================== */}
          {(() => {
            const currentLead = activeLead || conversations.find((c) => c.lead_id === selectedLeadId);
            const activityInfo = currentLead ? getLeadActivityStatus(messages, currentLead) : null;
            return (
              <div className={`wa-chat-col ${mobileView === 'list' ? 'mobile-hide' : ''}`}>
                {selectedLeadId && currentLead ? (
                  <>
                    {/* Active Lead WhatsApp Header Bar */}
                    <div className="wa-chat-header">
                      <div
                        className="wa-chat-header-info"
                        onClick={() => setShowDrawer(!showDrawer)}
                        title="Click to view Contact Profile & Lead CRM Notes"
                      >
                        {/* Mobile Back Button */}
                        <button
                          type="button"
                          className="wa-top-icon-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            userClosedChatRef.current = true;
                            setMobileView('list');
                            setSelectedLeadId(null);
                            selectedLeadIdRef.current = null;
                            setActiveLead(null);
                            setMessages([]);
                          }}
                          style={{ display: 'inline-flex', marginRight: '-4px' }}
                        >
                          <ArrowLeft size={18} />
                        </button>

                        <div
                          className="wa-active-avatar"
                          style={{ backgroundColor: '#00A884' }}
                        >
                          {(currentLead.name || currentLead.lead_name || 'L').charAt(0).toUpperCase()}
                        </div>

                        <div className="wa-active-details">
                          <div className="wa-active-name">
                            <span>{currentLead.name || currentLead.lead_name}</span>
                            {currentLead.status && (
                              <span
                                className="wa-lead-tag"
                                style={{
                                  backgroundColor: '#E7FCE3',
                                  color: '#008069',
                                }}
                              >
                                {currentLead.status}
                              </span>
                            )}
                          </div>
                          <div className="wa-active-subtitle">
                            {activityInfo && (
                              <>
                                <span className={activityInfo.isRecent ? 'wa-online-text' : 'wa-offline-text'}>
                                  {activityInfo.isRecent ? '● ' : ''}{activityInfo.statusText}
                                </span>
                                <span>•</span>
                              </>
                            )}
                            <span style={{ fontFamily: 'monospace' }}>{currentLead.phone}</span>
                            {currentLead.salesperson_name && (
                              <span className="wa-rep-text">
                                <span> • </span>
                                <span>Rep: {currentLead.salesperson_name}</span>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Header Actions */}
                      <div className="wa-chat-header-actions">
                        {/* Direct Call / Phone */}
                        {currentLead.phone && (
                          <a
                            href={`tel:${currentLead.phone}`}
                            className="wa-top-icon-btn"
                            title={`Call ${currentLead.name || currentLead.lead_name}`}
                          >
                            <Phone size={18} />
                          </a>
                        )}

                        {/* Open in external WhatsApp Web */}
                        {currentLead.phone && (
                          <a
                            href={`https://wa.me/${String(currentLead.phone).replace(/[^0-9]/g, '')}`}
                            target="_blank"
                            rel="noreferrer"
                            className="wa-top-icon-btn wa-header-action-desktop"
                            title="Open external WhatsApp app"
                          >
                            <ExternalLink size={18} />
                          </a>
                        )}

                    {/* Contact Info Drawer Toggle */}
                    <button
                      type="button"
                      onClick={() => setShowDrawer(!showDrawer)}
                      className="wa-top-icon-btn"
                      style={{ backgroundColor: showDrawer ? '#E9EDEF' : 'transparent' }}
                      title="Lead CRM Details"
                    >
                      <UserCheck size={18} />
                    </button>

                    {/* Close Active Chat -> Back to Empty State */}
                    <button
                      type="button"
                      onClick={() => {
                        userClosedChatRef.current = true;
                        setSelectedLeadId(null);
                        selectedLeadIdRef.current = null;
                        setActiveLead(null);
                        setMessages([]);
                        setMobileView('list');
                      }}
                      className="wa-top-icon-btn"
                      title="Close chat window"
                    >
                      <X size={18} />
                    </button>
                  </div>
                </div>

                {/* Messages Body */}
                <div
                  ref={chatMessagesRef}
                  onScroll={handleScroll}
                  className="wa-chat-messages-wrap"
                >
                  {/* Cadence Reminder Header Pill */}
                  {reminders.length > 0 && (
                    <div className="wa-date-pill" style={{ backgroundColor: '#FFF3E6', color: '#C2410C' }}>
                      <Sparkles size={12} style={{ display: 'inline', marginRight: '4px' }} />
                      Auto-Cadence: {reminders.filter((r) => r.status === 'sent').length}/{reminders.length} Reminders Sent
                    </div>
                  )}

                  {loadingChat ? (
                    <div style={{ textAlign: 'center', color: '#667781', padding: '3rem', fontSize: '0.88rem' }}>
                      Decrypting messages...
                    </div>
                  ) : messages.length === 0 ? (
                    <div style={{ textAlign: 'center', color: '#667781', padding: '4rem 1rem' }}>
                      <div className="wa-date-pill">End-to-end Encrypted</div>
                      <div style={{ fontSize: '0.92rem', fontWeight: '600', marginTop: '12px' }}>
                        No messages exchanged yet
                      </div>
                      <div style={{ fontSize: '0.8rem', color: '#8696A0', marginTop: '4px' }}>
                        Send an approved template or type a message below to start chatting with {activeLead.name}.
                      </div>
                    </div>
                  ) : (
                    (() => {
                      let lastDateKey = null;
                      return messages.map((m) => {
                        const isOutbound = m.direction === 'out' || Boolean(m.sent_by);
                        let payloadData = null;
                        if (m.payload) {
                          try {
                            payloadData = typeof m.payload === 'string' ? JSON.parse(m.payload) : m.payload;
                          } catch (e) {
                            payloadData = null;
                          }
                        }

                        const isAudio =
                          m.msg_type === 'audio' ||
                          m.msg_type === 'voice' ||
                          Boolean(payloadData?.audio || payloadData?.voice);

                        let audioUrl = null;
                        if (payloadData?.link && typeof payloadData.link === 'string' && isAudio) {
                          audioUrl = payloadData.link;
                        } else if (payloadData?.audio?.id || payloadData?.voice?.id) {
                          const mediaId = payloadData.audio?.id || payloadData.voice?.id;
                          audioUrl = `/api/company/whatsapp/media/${mediaId}`;
                        } else if (m.msg_type === 'audio' && m.body?.startsWith('http')) {
                          audioUrl = m.body;
                        }

                        if (audioUrl && !audioUrl.startsWith('http://') && !audioUrl.startsWith('https://')) {
                          const base = (API_BASE || '').replace(/\/api\/?$/, '');
                          audioUrl = `${base}${audioUrl.startsWith('/') ? '' : '/'}${audioUrl}`;
                        }

                        const isVideo =
                          m.msg_type === 'video' ||
                          Boolean(payloadData?.video) ||
                          (typeof payloadData?.link === 'string' && /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(payloadData.link)) ||
                          (typeof m.body === 'string' && /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(m.body));

                        const localVideoUrl =
                          payloadData?.local_url ||
                          (typeof payloadData?.link === 'string' && payloadData.link.startsWith('/uploads/') ? payloadData.link : null) ||
                          (typeof payloadData?.video?.local_url === 'string' ? payloadData.video.local_url : null);

                        let videoUrl = isVideo
                          ? localVideoUrl ||
                            payloadData?.link ||
                            payloadData?.url ||
                            payloadData?.video?.url ||
                            payloadData?.video?.link ||
                            (m.body?.startsWith('http') || m.body?.startsWith('/uploads/') ? m.body : null)
                          : null;

                        if (videoUrl && !videoUrl.startsWith('http://') && !videoUrl.startsWith('https://') && !videoUrl.startsWith('data:')) {
                          const base = (API_BASE || '').replace(/\/api\/?$/, '');
                          videoUrl = `${base}${videoUrl.startsWith('/') ? '' : '/'}${videoUrl}`;
                        }

                        const localImageUrl =
                          payloadData?.local_url ||
                          (typeof payloadData?.link === 'string' && payloadData.link.startsWith('/uploads/') ? payloadData.link : null) ||
                          (typeof payloadData?.image?.local_url === 'string' ? payloadData.image.local_url : null);

                        let imageUrl = (!isAudio && !isVideo)
                          ? localImageUrl ||
                            payloadData?.link ||
                            payloadData?.url ||
                            payloadData?.image?.url ||
                            payloadData?.image?.link ||
                            (m.msg_type === 'image' && (m.body?.startsWith('http') || m.body?.startsWith('data:') || m.body?.startsWith('/uploads/')) ? m.body : null)
                          : null;

                        // If imageUrl points to an external url with a local uploaded filename pattern, resolve directly to local static server
                        if (imageUrl && !imageUrl.startsWith('/uploads/') && typeof imageUrl === 'string') {
                          const match = imageUrl.match(/(?:uploads\/whatsapp_media\/|\/)([0-9]{10,}-[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|webp|gif))/i);
                          if (match && match[1]) {
                            imageUrl = `/uploads/whatsapp_media/${match[1]}`;
                          }
                        }

                        if (imageUrl && !imageUrl.startsWith('http://') && !imageUrl.startsWith('https://') && !imageUrl.startsWith('data:')) {
                          const base = (API_BASE || '').replace(/\/api\/?$/, '');
                          imageUrl = `${base}${imageUrl.startsWith('/') ? '' : '/'}${imageUrl}`;
                        }

                        const rawResolved = resolveMessageText(m.body, m.payload, activeLead.name);
                        const candidate = rawResolved || (m.body && !m.body.startsWith('data:') && !m.body.startsWith('http') ? m.body : '');
                        const isBareFilename = (imageUrl || videoUrl) && /\.(jpg|jpeg|png|webp|gif|mp4|mov|webm)$/i.test(candidate.trim());
                        const displayText =
                          candidate &&
                          !isBareFilename &&
                          candidate !== imageUrl &&
                          candidate !== videoUrl &&
                          candidate !== audioUrl &&
                          candidate !== '[Photo]' &&
                          candidate !== 'Photo' &&
                          candidate !== '[Video]' &&
                          candidate !== 'Video'
                            ? candidate
                            : '';

                        // Check for attached PDF Quotation or Document
                        const isDoc =
                          m.msg_type === 'document' ||
                          Boolean(payloadData?.document) ||
                          (typeof m.body === 'string' && /\.pdf(\?.*)?$/i.test(m.body)) ||
                          (typeof m.body === 'string' && m.body.includes('/uploads/quotations/'));
                        let docPdfUrl = null;
                        let docPdfName = 'Quotation.pdf';

                        if (isDoc) {
                          if (payloadData?.document?.link) {
                            docPdfUrl = payloadData.document.link;
                            docPdfName = payloadData.document.filename || 'Quotation.pdf';
                          } else if (payloadData?.link && /\.pdf/i.test(payloadData.link)) {
                            docPdfUrl = payloadData.link;
                            docPdfName = payloadData.filename || 'Quotation.pdf';
                          } else if (typeof m.body === 'string') {
                            const pdfMatch = m.body.match(/(https?:\/\/[^\s]+\.pdf|\/uploads\/quotations\/[^\s]+\.pdf)/i);
                            if (pdfMatch) {
                              docPdfUrl = pdfMatch[1];
                              const nameMatch = docPdfUrl.match(/([^\/]+\.pdf)/i);
                              if (nameMatch) {
                                docPdfName = decodeURIComponent(nameMatch[1].replace(/^[0-9]+-/, ''));
                              }
                            }
                          }
                          if (docPdfUrl) {
                            const backendBase = (API_BASE || '').replace(/\/api\/?$/, '');
                            if (!docPdfUrl.startsWith('http://') && !docPdfUrl.startsWith('https://')) {
                              docPdfUrl = `${backendBase}${docPdfUrl.startsWith('/') ? '' : '/'}${docPdfUrl}`;
                            } else if (docPdfUrl.includes('patronping.com/uploads/') && !docPdfUrl.includes('backend.patronping.com')) {
                              docPdfUrl = docPdfUrl.replace('https://patronping.com/uploads/', 'https://backend.patronping.com/uploads/');
                            }
                          }
                        }

                        let displayTextClean = displayText;
                        if (docPdfUrl && displayTextClean) {
                          displayTextClean = displayTextClean.replace(/\n*Quotation PDF:\s*https?:\/\/[^\s]+/gi, '').trim();
                        }

                        const msgDate = m.created_at ? new Date(m.created_at) : null;
                        const dateKey = msgDate && !isNaN(msgDate.getTime()) ? msgDate.toDateString() : null;
                        let showDateBadge = false;
                        let dateBadgeLabel = '';

                        if (dateKey && dateKey !== lastDateKey) {
                          lastDateKey = dateKey;
                          showDateBadge = true;
                          const now = new Date();
                          if (msgDate.toDateString() === now.toDateString()) {
                            dateBadgeLabel = 'Today';
                          } else {
                            const yesterday = new Date(now);
                            yesterday.setDate(now.getDate() - 1);
                            if (msgDate.toDateString() === yesterday.toDateString()) {
                              dateBadgeLabel = 'Yesterday';
                            } else {
                              dateBadgeLabel = msgDate.toLocaleDateString('en-IN', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              });
                            }
                          }
                        }

                        return (
                          <div key={m.id} className="wa-msg-row">
                            {showDateBadge && <div className="wa-date-pill">{dateBadgeLabel}</div>}

                            <div className={`wa-bubble-wrap ${isOutbound ? 'outbound' : 'inbound'}`}>
                              <div className={`wa-bubble ${isOutbound ? 'outbound' : 'inbound'}`}>
                                {/* Video Player if present */}
                                {videoUrl && (
                                  <div
                                    style={{
                                      marginBottom: displayText ? '6px' : '2px',
                                      borderRadius: '6px',
                                      overflow: 'hidden',
                                    }}
                                  >
                                    <video
                                      controls
                                      src={videoUrl}
                                      style={{
                                        maxWidth: '280px',
                                        maxHeight: '320px',
                                        width: '100%',
                                        borderRadius: '6px',
                                        display: 'block',
                                        backgroundColor: '#000000',
                                      }}
                                    />
                                  </div>
                                )}

                                {/* Image Preview if present */}
                                {imageUrl && (
                                  <div
                                    style={{
                                      marginBottom: displayText ? '6px' : '2px',
                                      borderRadius: '6px',
                                      overflow: 'hidden',
                                      cursor: 'pointer',
                                    }}
                                    onClick={() => window.open(imageUrl, '_blank')}
                                    title="Click to view full image"
                                  >
                                    <img
                                      src={imageUrl}
                                      alt="Photo"
                                      loading="lazy"
                                      onError={(e) => {
                                        if (e.target.src && !e.target.src.includes('/uploads/whatsapp_media/')) {
                                          const match = e.target.src.match(/([0-9]{10,}-[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|webp|gif))/i);
                                          if (match && match[1]) {
                                            const base = (API_BASE || '').replace(/\/api\/?$/, '');
                                            e.target.src = `${base}/uploads/whatsapp_media/${match[1]}`;
                                            return;
                                          }
                                        }
                                        e.target.style.display = 'none';
                                      }}
                                      style={{
                                        maxWidth: '280px',
                                        maxHeight: '320px',
                                        width: '100%',
                                        height: 'auto',
                                        objectFit: 'contain',
                                        display: 'block',
                                        borderRadius: '6px',
                                      }}
                                    />
                                  </div>
                                )}

                                {/* Audio Voice Note Player */}
                                {isAudio && (
                                  <div style={{ padding: '4px 0', minWidth: '220px' }}>
                                    <div style={{ fontSize: '0.74rem', color: '#54656F', marginBottom: '4px' }}>
                                      🎙️ WhatsApp Voice Note
                                    </div>
                                    {audioUrl ? (
                                      <audio controls src={audioUrl} style={{ width: '100%', height: '34px' }} />
                                    ) : (
                                      <div style={{ fontSize: '0.7rem', color: '#8696A0' }}>Audio encrypted</div>
                                    )}
                                  </div>
                                )}

                                {/* Document/PDF Preview Card */}
                                {docPdfUrl && (
                                  <div
                                    style={{
                                      backgroundColor: isOutbound ? '#E7FCE3' : '#F0F2F5',
                                      borderRadius: '8px',
                                      padding: '9px 12px',
                                      marginBottom: displayTextClean ? '8px' : '2px',
                                      border: '1px solid rgba(0,0,0,0.08)',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'space-between',
                                      gap: '12px',
                                      minWidth: '240px',
                                      maxWidth: '300px',
                                    }}
                                  >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                                      <div
                                        style={{
                                          width: '34px',
                                          height: '34px',
                                          borderRadius: '8px',
                                          backgroundColor: '#EF4444',
                                          color: '#FFFFFF',
                                          display: 'flex',
                                          alignItems: 'center',
                                          justifyContent: 'center',
                                          fontWeight: 800,
                                          fontSize: '11px',
                                          flexShrink: 0,
                                        }}
                                      >
                                        PDF
                                      </div>
                                      <div style={{ minWidth: 0, overflow: 'hidden' }}>
                                        <div
                                          style={{
                                            fontSize: '13px',
                                            fontWeight: 700,
                                            color: '#111827',
                                            whiteSpace: 'nowrap',
                                            overflow: 'hidden',
                                            textOverflow: 'ellipsis',
                                          }}
                                          title={docPdfName}
                                        >
                                          {docPdfName}
                                        </div>
                                        <div style={{ fontSize: '11px', color: '#6B7280', marginTop: '2px' }}>
                                          Quotation Document
                                        </div>
                                      </div>
                                    </div>
                                    <a
                                      href={docPdfUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      download
                                      style={{
                                        width: '32px',
                                        height: '32px',
                                        borderRadius: '50%',
                                        backgroundColor: '#FFFFFF',
                                        border: '1px solid #CBD5E1',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        color: '#07A96A',
                                        textDecoration: 'none',
                                        flexShrink: 0,
                                        boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                                      }}
                                      title="Download Quotation PDF"
                                    >
                                      <Download size={15} />
                                    </a>
                                  </div>
                                )}

                                {/* Message text */}
                                {(displayTextClean || displayText) && (
                                  <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                                    {displayTextClean || displayText}
                                  </div>
                                )}

                                {/* Template Quick Action buttons */}
                                {(() => {
                                  const tKey = getTemplateKey(m.body);
                                  if (!tKey || !TEMPLATE_BUTTONS[tKey]) return null;
                                  return (
                                    <div
                                      style={{
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: '4px',
                                        marginTop: '8px',
                                        borderTop: '1px solid rgba(0,0,0,0.06)',
                                        paddingTop: '6px',
                                      }}
                                    >
                                      {TEMPLATE_BUTTONS[tKey].map((btn, bIdx) => (
                                        <div
                                          key={bIdx}
                                          style={{
                                            padding: '6px 10px',
                                            borderRadius: '6px',
                                            backgroundColor: '#FFFFFF',
                                            color: '#00A884',
                                            fontSize: '0.8rem',
                                            fontWeight: '600',
                                            textAlign: 'center',
                                            boxShadow: '0 1px 1px rgba(0,0,0,0.06)',
                                          }}
                                        >
                                          ↩ {btn}
                                        </div>
                                      ))}
                                    </div>
                                  );
                                })()}

                                {/* Timestamp & Status Checkmark */}
                                <div className="wa-bubble-footer">
                                  <span>
                                    {(() => {
                                      const d = m.created_at ? new Date(m.created_at) : new Date();
                                      const validD = !isNaN(d.getTime()) ? d : new Date();
                                      return validD.toLocaleTimeString([], {
                                        hour: '2-digit',
                                        minute: '2-digit',
                                      });
                                    })()}
                                  </span>
                                  {isOutbound && (
                                    <span>
                                      {m.status === 'read' ? (
                                        <CheckCheck size={15} color="#53BDEB" />
                                      ) : m.status === 'delivered' ? (
                                        <CheckCheck size={15} color="#8696A0" />
                                      ) : (
                                        <Check size={15} color="#8696A0" />
                                      )}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      });
                    })()
                  )}
                  <div ref={chatEndRef} />
                </div>

                {/* ==================== BOTTOM INPUT BAR ==================== */}
                <form onSubmit={handleSend} className="wa-input-bar">
                  {/* Emoji Picker Button */}
                  <div style={{ position: 'relative' }}>
                    <button
                      type="button"
                      onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                      className="wa-top-icon-btn"
                      title="Emojis"
                    >
                      <Smile size={22} />
                    </button>
                    {showEmojiPicker && (
                      <EmojiPickerPopover
                        isOpen={true}
                        placement="top"
                        onSelect={(emoji) => {
                          setInputText((prev) => prev + emoji);
                          if (textareaRef.current) {
                            textareaRef.current.focus();
                          }
                        }}
                        onClose={() => setShowEmojiPicker(false)}
                      />
                    )}
                  </div>

                  {/* Hidden File Input for Admin Laptop Photos & Videos */}
                  <input
                    type="file"
                    ref={mediaFileInputRef}
                    accept="image/*,video/*"
                    onChange={handleMediaFileSelect}
                    style={{ display: 'none' }}
                  />

                  {/* Attachment Paperclip Button - Directly opens laptop file chooser */}
                  <div style={{ position: 'relative' }}>
                    <button
                      type="button"
                      onClick={() => {
                        if (mediaFileInputRef.current) {
                          mediaFileInputRef.current.click();
                        }
                      }}
                      className="wa-top-icon-btn"
                      title="Attach Photos or Videos from computer"
                    >
                      <Paperclip size={20} />
                    </button>
                  </div>

                  {/* Text Input Field */}
                  <div className="wa-input-pill">
                    <textarea
                      ref={textareaRef}
                      rows={1}
                      placeholder="Type a message"
                      value={inputText}
                      onChange={(e) => {
                        setInputText(e.target.value);
                        e.target.style.height = 'auto';
                        e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px';
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSend(e);
                        }
                      }}
                      className="wa-input-field wa-textarea-field"
                    />
                  </div>

                  {/* Send or Voice Note Mic Button */}
                  {inputText.trim() ? (
                    <button
                      type="submit"
                      disabled={sending}
                      className="wa-send-round-btn"
                      title="Send message"
                    >
                      <Send size={18} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setInputText('🎙️ [Voice message sent]');
                      }}
                      className="wa-top-icon-btn"
                      title="Record Voice Note"
                    >
                      <Mic size={22} />
                    </button>
                  )}
                </form>
              </>
            ) : (
              /* ==================== OFFICIAL WHATSAPP WEB EMPTY STATE ==================== */
              <div className="wa-empty-screen">
                {/* Clean Vector Graphic representing WhatsApp Web Multi-device connection */}
                <div className="wa-empty-art">
                  <svg viewBox="0 0 300 200" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ width: '100%', height: 'auto' }}>
                    <rect x="35" y="25" width="230" height="135" rx="14" fill="#FFFFFF" stroke="#D1D7DB" strokeWidth="2" />
                    <rect x="50" y="40" width="200" height="95" rx="6" fill="#F8FAFC" />
                    <circle cx="150" cy="85" r="28" fill="#E7FCE3" />
                    <path d="M142 75C136.5 75 132 79.5 132 85C132 87.2 132.8 89.2 134 90.8L132.5 96.5L138.4 95C139.5 95.6 140.7 96 142 96C147.5 96 152 91.5 152 86C152 80.5 147.5 76 142 76" stroke="#00A884" strokeWidth="2.5" strokeLinecap="round" />
                    <rect x="85" y="105" width="130" height="8" rx="4" fill="#E2E8F0" />
                    <rect x="110" y="118" width="80" height="6" rx="3" fill="#CBD5E1" />
                    <rect x="100" y="165" width="100" height="6" rx="3" fill="#D1D7DB" />
                    <rect x="135" y="160" width="30" height="6" rx="1" fill="#94A3B8" />
                  </svg>
                </div>

                <div className="wa-empty-title">WhatsApp Web</div>
                <div className="wa-empty-desc">
                  Send and receive messages directly with your CRM leads without keeping your phone online.
                  <br />
                  <span style={{ fontSize: '0.82rem', color: '#8696A0', marginTop: '6px', display: 'block' }}>
                    Select a conversation from the left to start chatting in real time.
                  </span>
                </div>

                <div className="wa-empty-lock">
                  <Lock size={13} color="#8696A0" />
                  <span>End-to-end encrypted with Meta WhatsApp Business Cloud API</span>
                </div>
              </div>
            )}
          </div>
            );
          })()}

          {/* ==================== CONTACT INFO RIGHT DRAWER ==================== */}
          {showDrawer && activeLead && (
            <div className="wa-info-drawer">
              <div className="wa-drawer-header">
                <span>Contact Info</span>
                <button
                  type="button"
                  onClick={() => setShowDrawer(false)}
                  className="wa-top-icon-btn"
                  title="Close Drawer"
                >
                  <X size={18} />
                </button>
              </div>

              <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', alignItems: 'center', borderBottom: '1px solid #F0F2F5' }}>
                <div
                  style={{
                    width: '80px',
                    height: '80px',
                    borderRadius: '50%',
                    backgroundColor: '#00A884',
                    color: '#FFFFFF',
                    fontSize: '2rem',
                    fontWeight: '700',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: '12px',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
                  }}
                >
                  {(activeLead.name || 'L').charAt(0).toUpperCase()}
                </div>
                <div style={{ fontSize: '1.15rem', fontWeight: '700', color: '#111B21' }}>{activeLead.name}</div>
                <div style={{ fontSize: '0.85rem', color: '#667781', fontFamily: 'monospace', marginTop: '2px' }}>
                  {activeLead.phone}
                </div>
                {activeLead.email && (
                  <div style={{ fontSize: '0.8rem', color: '#008069', marginTop: '4px' }}>
                    {activeLead.email}
                  </div>
                )}
              </div>

              {/* Lead CRM Management Controls */}
              <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', color: '#54656F', marginBottom: '6px' }}>
                    Lead Stage / Status
                  </label>
                  <select
                    value={activeLead.status || 'new'}
                    onChange={(e) => handleUpdateLeadStatus(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      border: '1px solid #D1D7DB',
                      fontSize: '0.85rem',
                      fontWeight: '600',
                      backgroundColor: '#F8FAFC',
                    }}
                  >
                    <option value="new">New Lead</option>
                    <option value="contacted">Contacted</option>
                    <option value="followup">Follow-up Scheduled</option>
                    <option value="proposal_sent">Proposal Sent</option>
                    <option value="won">Closed / Won</option>
                    <option value="lost">Lost</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', color: '#54656F', marginBottom: '6px' }}>
                    Assigned Representative
                  </label>
                  <div style={{ fontSize: '0.85rem', fontWeight: '600', color: '#111B21' }}>
                    {activeLead.salesperson_name || 'Unassigned'}
                  </div>
                </div>

                {/* Lead CRM Notes */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <label style={{ fontSize: '0.78rem', fontWeight: '700', color: '#54656F' }}>
                      Client Notes & Requirements
                    </label>
                    <button
                      type="button"
                      onClick={handleSaveNotes}
                      disabled={savingNotes}
                      style={{
                        padding: '3px 8px',
                        fontSize: '0.72rem',
                        fontWeight: '700',
                        backgroundColor: '#E7FCE3',
                        color: '#008069',
                        border: '1px solid #A7F3D0',
                        borderRadius: '4px',
                        cursor: 'pointer',
                      }}
                    >
                      {savingNotes ? 'Saving...' : 'Save'}
                    </button>
                  </div>
                  <textarea
                    rows={4}
                    value={drawerNotes}
                    onChange={(e) => setDrawerNotes(e.target.value)}
                    placeholder="Add customer requirements, deal amount, meeting notes..."
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      border: '1px solid #D1D7DB',
                      fontSize: '0.82rem',
                      boxSizing: 'border-box',
                      resize: 'vertical',
                    }}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ==================== QUICK TEMPLATES POPUP MODAL ==================== */}
      {showTemplatesModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10001,
            backgroundColor: 'rgba(11,20,26,0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
          onClick={() => setShowTemplatesModal(false)}
        >
          <div
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: '16px',
              padding: '20px',
              maxWidth: '520px',
              width: '100%',
              maxHeight: '80vh',
              overflowY: 'auto',
              boxShadow: '0 10px 40px rgba(0,0,0,0.2)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <MessageSquareText size={20} color="#00A884" />
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '800', color: '#111B21' }}>
                  Meta WhatsApp Templates Library
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowTemplatesModal(false)}
                className="wa-top-icon-btn"
              >
                <X size={18} />
              </button>
            </div>

            <p style={{ fontSize: '0.8rem', color: '#667781', margin: '0 0 16px 0' }}>
              Click any pre-approved template to insert it directly into your chat with {activeLead?.name || 'lead'}:
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {Object.entries(KNOWN_TEMPLATES).map(([key, body]) => (
                <div
                  key={key}
                  onClick={() => handleSendTemplate(key)}
                  style={{
                    padding: '12px 14px',
                    borderRadius: '10px',
                    backgroundColor: '#F8FAFC',
                    border: '1px solid #E2E8F0',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = '#00A884';
                    e.currentTarget.style.backgroundColor = '#F0FDF4';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = '#E2E8F0';
                    e.currentTarget.style.backgroundColor = '#F8FAFC';
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <span style={{ fontSize: '0.84rem', fontWeight: '700', color: '#008069', textTransform: 'capitalize' }}>
                      {key.replace(/_/g, ' ')}
                    </span>
                    <span style={{ fontSize: '0.7rem', color: '#00A884', fontWeight: '600' }}>Click to use ↵</span>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#334155', lineHeight: 1.4, whiteSpace: 'pre-wrap' }}>
                    {body}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== PHOTO & VIDEO MODAL (FROM LAPTOP) ==================== */}
      {showMediaModal && (
        <div
          className="wa-modal-overlay"
          style={{ zIndex: 100005, backgroundColor: 'rgba(0,0,0,0.65)' }}
          onClick={() => {
            if (!uploadingMedia && !sending) {
              setShowMediaModal(false);
              setSelectedMediaFile(null);
              setMediaPreview(null);
            }
          }}
        >
          <div
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: '16px',
              padding: '24px',
              maxWidth: '480px',
              width: '92%',
              boxShadow: '0 16px 48px rgba(0,0,0,0.3)',
              maxHeight: '90vh',
              overflowY: 'auto',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ImageIcon size={22} color="#00A884" />
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '800', color: '#111B21' }}>
                  {mediaType === 'video' ? 'Send Video' : 'Send Photo / Image'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowMediaModal(false);
                  setSelectedMediaFile(null);
                  setMediaPreview(null);
                }}
                disabled={uploadingMedia || sending}
                className="wa-top-icon-btn"
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Media Preview Box */}
              {mediaPreview && (
                <div
                  style={{
                    borderRadius: '12px',
                    overflow: 'hidden',
                    backgroundColor: '#0F172A',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    position: 'relative',
                    maxHeight: '260px',
                  }}
                >
                  {mediaType === 'video' ? (
                    <video
                      controls
                      src={mediaPreview}
                      style={{ maxHeight: '240px', maxWidth: '100%', objectFit: 'contain' }}
                    />
                  ) : (
                    <img
                      src={mediaPreview}
                      alt="Preview"
                      style={{ maxHeight: '240px', maxWidth: '100%', objectFit: 'contain' }}
                    />
                  )}
                  {selectedMediaFile && (
                    <div
                      style={{
                        position: 'absolute',
                        bottom: 0,
                        insetInline: 0,
                        backgroundColor: 'rgba(0,0,0,0.6)',
                        color: '#FFFFFF',
                        fontSize: '0.72rem',
                        padding: '4px 8px',
                        display: 'flex',
                        justifyContent: 'space-between',
                      }}
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '250px' }}>
                        {selectedMediaFile.name}
                      </span>
                      <span>{(selectedMediaFile.size / (1024 * 1024)).toFixed(2)} MB</span>
                    </div>
                  )}
                </div>
              )}

              {/* Button to change file from laptop */}
              <button
                type="button"
                onClick={() => mediaFileInputRef.current?.click()}
                style={{
                  background: 'transparent',
                  border: '1px solid #CBD5E1',
                  borderRadius: '8px',
                  padding: '7px 12px',
                  fontSize: '0.8rem',
                  fontWeight: '600',
                  color: '#475569',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                <UploadCloud size={16} />
                <span>Choose a different file from computer</span>
              </button>

              {/* Caption Input */}
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', color: '#54656F', marginBottom: '4px' }}>
                  Caption (Optional)
                </label>
                <input
                  type="text"
                  placeholder="Add a caption..."
                  value={mediaCaption}
                  onChange={(e) => setMediaCaption(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: '8px',
                    border: '1px solid #D1D7DB',
                    fontSize: '0.88rem',
                    boxSizing: 'border-box',
                    outline: 'none',
                  }}
                />
              </div>

              {/* Send Button */}
              <button
                type="button"
                onClick={handleSendMedia}
                disabled={!mediaPreview || uploadingMedia || sending}
                style={{
                  marginTop: '4px',
                  padding: '12px 16px',
                  borderRadius: '8px',
                  backgroundColor: mediaPreview ? '#00A884' : '#CBD5E1',
                  color: '#FFFFFF',
                  fontWeight: '700',
                  fontSize: '0.92rem',
                  border: 'none',
                  cursor: mediaPreview && !uploadingMedia && !sending ? 'pointer' : 'not-allowed',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                }}
              >
                {uploadingMedia ? 'Uploading from computer...' : sending ? 'Sending to WhatsApp...' : 'Send to WhatsApp'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
