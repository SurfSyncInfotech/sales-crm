import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Search, X } from 'lucide-react';

const EMOJI_CATEGORIES = [
  {
    id: 'popular',
    name: 'Popular',
    icon: '⭐',
    emojis: ['👋', '🙏', '👍', '🎉', '🔥', '✨', '✅', '💼', '📞', '🚀', '😊', '❤️', '📦', '🎁', '🔔', '📢', '💰', '🎯', '💯', '🛒', '⭐', '🤝', '👏', '😍', '💡'],
  },
  {
    id: 'smileys',
    name: 'Smileys',
    icon: '😊',
    emojis: [
      '😀', '😃', '😄', '😁', '😆', '😅', '😂', '🤣', '😊', '😇',
      '🙂', '😉', '😌', '😍', '🥰', '😘', '😋', '😛', '😜', '🤪',
      '😝', '🤑', '🤗', '🤭', '🤫', '🤔', '🤐', '🤨', '😐', '😑',
      '😶', '😏', '😒', '🙄', '😬', '🤥', '😌', '😔', '😪', '😴',
      '😷', '🤒', '🤕', '🤢', '🤮', '🤧', '🥵', '🥶', '🥴', '😵',
      '🤯', '🤠', '🥳', '😎', '🤓', '🧐'
    ],
  },
  {
    id: 'hands',
    name: 'Hands',
    icon: '👋',
    emojis: [
      '👋', '🤚', '🖐️', '✋', '🖖', '👌', '🤏', '✌️', '🤞', '🤟',
      '🤘', '🤙', '👈', '👉', '👆', '👇', '☝️', '👍', '👎', '✊',
      '👊', '🤛', '🤜', '👏', '🙌', '👐', '🤲', '🤝', '🙏', '✍️',
      '💅', '🤳', '💪'
    ],
  },
  {
    id: 'business',
    name: 'Business',
    icon: '💼',
    emojis: [
      '💼', '📁', '📂', '📄', '📃', '📊', '📈', '📉', '📅', '📆',
      '🗓️', '📇', '📋', '📌', '📍', '📎', '🔒', '🔑', '📞', '📱',
      '📲', '💻', '🖥️', '📧', '📨', '📩', '📦', '🏷️', '💳', '💵',
      '💰', '🪙', '🧾', '🛒', '🏢', '🏦', '🏪', '🏭', '⏰', '⏳'
    ],
  },
  {
    id: 'party',
    name: 'Celebration',
    icon: '🎉',
    emojis: [
      '🎉', '🎊', '🎈', '🎁', '🎀', '🏆', '🥇', '🥈', '🥉', '📢',
      '📣', '🔔', '🔕', '🎯', '🚀', '🔥', '✨', '🌟', '⭐', '💥',
      '💯', '🚨', '⚠️', '💡', '🔍', '🔎', '💬', '💭', '❤️', '🧡',
      '💛', '💚', '💙', '💜'
    ],
  },
  {
    id: 'symbols',
    name: 'Symbols',
    icon: '✅',
    emojis: [
      '✅', '❌', '⭕', '❗', '❓', 'ℹ️', '🆗', '🆕', '🆙', '🆒',
      '🆓', '🔴', '🟢', '🟡', '🔵', '🔘', '🔹', '🔷', '🔸', '🔶',
      '🔺', '🔻', '▶️', '⏸️', '⏹️', '➡️', '⬅️', '⬆️', '⬇️'
    ],
  },
];

export default function EmojiPickerPopover({
  isOpen = true,
  onClose,
  onSelectEmoji,
  onSelect,
  placement = 'top',
}) {
  const [activeCategory, setActiveCategory] = useState('popular');
  const [search, setSearch] = useState('');
  const popoverRef = useRef(null);

  const handleSelect = (emoji) => {
    if (onSelectEmoji) onSelectEmoji(emoji);
    else if (onSelect) onSelect(emoji);
  };

  // Close when clicking outside
  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(e) {
      if (popoverRef.current && !popoverRef.current.contains(e.target)) {
        if (onClose) onClose();
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen, onClose]);

  // Filter emojis based on active category or search
  const visibleEmojis = useMemo(() => {
    if (!search.trim()) {
      const cat = EMOJI_CATEGORIES.find((c) => c.id === activeCategory);
      return cat ? cat.emojis : EMOJI_CATEGORIES[0].emojis;
    }

    // Combine all and filter
    const all = Array.from(new Set(EMOJI_CATEGORIES.flatMap((c) => c.emojis)));
    return all;
  }, [activeCategory, search]);

  if (!isOpen) return null;

  return (
    <div
      ref={popoverRef}
      style={{
        position: 'absolute',
        bottom: placement === 'top' ? '52px' : 'auto',
        top: placement === 'top' ? 'auto' : '100%',
        left: 0,
        width: '320px',
        backgroundColor: '#FFFFFF',
        borderRadius: '12px',
        border: '1px solid #E2E8F0',
        boxShadow: '0 12px 28px -4px rgba(15, 23, 42, 0.2), 0 4px 10px rgba(0, 0, 0, 0.1)',
        zIndex: 1000,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Search & Header Bar */}
      <div
        style={{
          padding: '10px 12px',
          borderBottom: '1px solid #F1F5F9',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          backgroundColor: '#F8FAFC',
        }}
      >
        <div
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            backgroundColor: '#FFFFFF',
            border: '1px solid #CBD5E1',
            borderRadius: '6px',
            padding: '4px 8px',
          }}
        >
          <Search size={14} color="#64748B" />
          <input
            type="text"
            placeholder="Search emojis…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              width: '100%',
              border: 'none',
              outline: 'none',
              fontSize: '0.8rem',
              backgroundColor: 'transparent',
              color: '#0F172A',
            }}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: '#94A3B8' }}
            >
              <X size={12} />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          style={{
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            padding: '4px',
            color: '#64748B',
            borderRadius: '4px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <X size={16} />
        </button>
      </div>

      {/* Category Pills (hidden when searching) */}
      {!search.trim() && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            padding: '6px 8px',
            borderBottom: '1px solid #F1F5F9',
            backgroundColor: '#FFFFFF',
            overflowX: 'auto',
          }}
        >
          {EMOJI_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setActiveCategory(c.id)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '4px 8px',
                borderRadius: '6px',
                border: 'none',
                backgroundColor: activeCategory === c.id ? '#FFF3E6' : 'transparent',
                color: activeCategory === c.id ? '#C2410C' : '#64748B',
                fontSize: '0.74rem',
                fontWeight: activeCategory === c.id ? '700' : '600',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              <span>{c.icon}</span>
              <span>{c.name}</span>
            </button>
          ))}
        </div>
      )}

      {/* Emojis Grid */}
      <div
        style={{
          padding: '10px',
          maxHeight: '220px',
          overflowY: 'auto',
          display: 'grid',
          gridTemplateColumns: 'repeat(7, 1fr)',
          gap: '6px',
        }}
      >
        {visibleEmojis.map((emoji, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => {
              handleSelect(emoji);
            }}
            style={{
              width: '36px',
              height: '36px',
              border: 'none',
              background: 'transparent',
              borderRadius: '6px',
              fontSize: '1.25rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'all 0.1s ease',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = '#F1F5F9';
              e.currentTarget.style.transform = 'scale(1.2)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = 'transparent';
              e.currentTarget.style.transform = 'scale(1)';
            }}
          >
            {emoji}
          </button>
        ))}
      </div>

      {/* Footer count hint */}
      <div
        style={{
          padding: '6px 12px',
          borderTop: '1px solid #F1F5F9',
          backgroundColor: '#F8FAFC',
          fontSize: '0.7rem',
          color: '#94A3B8',
          display: 'flex',
          justifyContent: 'space-between',
        }}
      >
        <span>Click any emoji to insert at cursor</span>
        <span>{visibleEmojis.length} emojis</span>
      </div>
    </div>
  );
}
