import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  Check,
  Pencil,
  Plus,
  Search, Bookmark,
  Trash2,
  X,
} from 'lucide-react';
import { Conversation } from '../../store/observatoryStore';
import { SPATIAL_SPRING } from '../../theme/m3eTheme';

interface SidebarProps {
  conversations: Conversation[];
  activeId: string;
  desktopOpen: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectConversation: (id: string) => void;
  onCreateConversation: () => void;
  onRenameConversation: (id: string, title: string) => void;
  onDeleteConversation: (id: string) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  conversations,
  activeId,
  desktopOpen,
  mobileOpen,
  onCloseMobile,
  onSelectConversation,
  onCreateConversation,
  onRenameConversation,
  onDeleteConversation,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');

  const [query, setQuery] = useState('');
  const [savedOnly, setSavedOnly] = useState(false);
  const [saved, setSaved] = useState<string[]>(() => {
    try {
      const ids = JSON.parse(localStorage.getItem('apsis-bookmarks') || '[]');
      return Array.isArray(ids) ? ids : [];
    } catch { return []; }
  });
  function toggleBookmark(id: string) {
    const next = saved.includes(id) ? saved.filter(item => item !== id) : [...saved, id];
    setSaved(next);
    localStorage.setItem('apsis-bookmarks', JSON.stringify(next));
  }
  const visible = conversations.filter(c => c.messages.length && (!savedOnly || saved.includes(c.id)) &&
    c.title.toLowerCase().includes(query.trim().toLowerCase()));
  const userConversations = visible.filter(c => !c.isReference);
  const referenceConversations = visible.filter(c => c.isReference);

  const renderItem = (conv: Conversation) => {
    const isActive = conv.id === activeId;
    const isEditing = editingId === conv.id;

    return (
      <div
        key={conv.id}
        className={`group flex items-center justify-between gap-1 rounded-full px-3.5 py-2 text-[13px] transition-colors ${
          isActive
            ? 'bg-[var(--m3e-sys-color-secondary-container)] text-[var(--m3e-sys-color-on-secondary-container)] font-medium'
            : 'text-[var(--m3e-sys-color-on-surface-variant)] hover:bg-[var(--m3e-sys-color-surface-container-high)] hover:text-[var(--m3e-sys-color-on-surface)]'
        }`}
      >
        {isEditing ? (
          <div className="flex items-center gap-1 w-full">
            <label htmlFor={`rename-${conv.id}`} className="sr-only">
              Rename conversation
            </label>
            <input
              id={`rename-${conv.id}`}
              type="text"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && editTitle.trim()) {
                  onRenameConversation(conv.id, editTitle.trim());
                  setEditingId(null);
                } else if (e.key === 'Escape') {
                  setEditingId(null);
                }
              }}
              autoFocus
              className="flex-1 min-w-0 px-2.5 py-0.5 text-[13px] rounded-full bg-[var(--m3e-sys-color-surface-container-lowest)] text-[var(--m3e-sys-color-on-surface)] focus:outline-2 focus:outline-[var(--m3e-sys-color-primary)]"
            />
            <button
              type="button"
              onClick={() => {
                if (editTitle.trim()) {
                  onRenameConversation(conv.id, editTitle.trim());
                }
                setEditingId(null);
              }}
              aria-label="Save title"
              className="p-1 text-[var(--m3e-sys-color-primary)] cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                onSelectConversation(conv.id);
                onCloseMobile();
              }}
              className="flex-1 min-w-0 text-left truncate cursor-pointer py-0.5"
            >
              {conv.title}
            </button>
            <button aria-label={saved.includes(conv.id) ? 'Unsave chat' : 'Save chat'} onClick={() => toggleBookmark(conv.id)}
              className="p-1 cursor-pointer"><Bookmark size={14} fill={saved.includes(conv.id) ? 'currentColor' : 'none'}/></button>
            {!conv.isReference && (
              <div className="flex items-center gap-0.5 shrink-0 opacity-70 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(conv.id);
                    setEditTitle(conv.title);
                  }}
                  aria-label={`Rename "${conv.title}"`}
                  className="p-1 rounded-full hover:text-[var(--m3e-sys-color-on-surface)] cursor-pointer"
                >
                  <Pencil className="w-3 h-3" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteConversation(conv.id)}
                  aria-label={`Delete "${conv.title}"`}
                  className="p-1 rounded-full hover:text-[var(--m3e-sys-color-error)] cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
            )}
          </>
        )}
      </div>
    );
  };

  const sidebarBody = (
    <aside
      aria-label="Navigation"
      className="flex flex-col h-full w-[268px] bg-[var(--m3e-sys-color-surface-container-low)] text-[var(--m3e-sys-color-on-surface)]"
    >
      <div className="flex items-center justify-between px-4 h-14 shrink-0">
        <span className="brand font-display text-[15px] font-semibold tracking-tight whitespace-nowrap">
          Apsis
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation drawer"
          className="md:hidden p-1.5 rounded-full text-[var(--m3e-sys-color-on-surface-variant)] hover:bg-[var(--m3e-sys-color-surface-container-high)] cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <div className="px-3 pb-4 shrink-0">
        <button
          type="button"
          onClick={() => {
            onCreateConversation();
            onCloseMobile();
          }}
          className="new-chat w-full inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-medium rounded-full bg-[var(--m3e-sys-color-primary-container)] text-[var(--m3e-sys-color-on-primary-container)] hover:brightness-105 transition-all cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>New chat</span>
        </button>
      </div>

      <div className="tools">
        <label><Search/><input type="search" placeholder="Search chats" aria-label="Search chats" value={query} onChange={e => setQuery(e.target.value)}/></label>
        <button aria-pressed={savedOnly} onClick={() => setSavedOnly(!savedOnly)}><Bookmark/>Saved</button>
      </div>
      <nav className="flex-1 overflow-y-auto px-2.5 pb-4 space-y-6">
        <div>
          <div className="px-3.5 pb-1.5 text-[11px] font-medium text-[var(--m3e-sys-color-on-surface-variant)]">
            {userConversations.length ? (savedOnly ? 'Saved' : 'Recent') : ''}
          </div>
          <div className="space-y-0.5">{userConversations.map(renderItem)}
            {!visible.length && <p className="px-3 text-xs opacity-70">{query ? 'No matches' : 'Bookmark a chat to save it here.'}</p>}</div>
        </div>

        {referenceConversations.length > 0 && (
          <div>
            <div className="px-3.5 pb-1.5 text-[11px] font-medium text-[var(--m3e-sys-color-on-surface-variant)]">
              Explore
            </div>
            <div className="space-y-0.5">{referenceConversations.map(renderItem)}</div>
          </div>
        )}
      </nav>

    </aside>
  );

  return (
    <>
      <motion.div
        initial={false}
        animate={{ width: desktopOpen ? 268 : 0, opacity: desktopOpen ? 1 : 0 }}
        transition={SPATIAL_SPRING}
        className="hidden md:block shrink-0 h-full overflow-hidden"
        aria-hidden={!desktopOpen}
      >
        {sidebarBody}
      </motion.div>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 md:hidden flex">
          <div className="relative z-10 h-full shadow-2xl">{sidebarBody}</div>
          <button
            type="button"
            aria-label="Dismiss sidebar overlay"
            onClick={onCloseMobile}
            className="flex-1 bg-black/55"
          />
        </div>
      )}
    </>
  );
};
