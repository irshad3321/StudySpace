import { useEffect, useRef, useState } from 'react';
import { 
  NotebookPen, 
  Plus, 
  Search, 
  Trash2, 
  X, 
  Check,
  CircleAlert,
  LoaderCircle,
  Calendar,
  ArrowRight,
  FileText,
  Copy
} from 'lucide-react';
import { Empty, Feedback, PageTitle } from './life/shared';

export default function Notes({ 
  notes = [], 
  activeNoteId,
  setActiveNoteId,
  onAddNote, 
  onUpdateNote, 
  onDeleteNote 
}) {
  // activeNote is null when user is viewing the list of headings only
  // activeNote is a note object when user clicks on a heading to open it
  const [searchQuery, setSearchQuery] = useState('');
  const [copied, setCopied] = useState(false);
  const [saveStatus, setSaveStatus] = useState('saved'); // 'saved' | 'saving'
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const lastEdit = useRef(0);
  const noteDialog = useRef(null);
  const focusTitle = useRef(false);

  const titleInputRef = useRef(null);
  const contentTextareaRef = useRef(null);

  // Find the currently opened note
  const currentNote = notes.find(n => (n.id || n._id) === activeNoteId);
  const currentNoteId = currentNote?.id || currentNote?._id;

  useEffect(() => {
    const dialog = noteDialog.current;
    if (!currentNoteId || !dialog) return;
    if (!dialog.open) dialog.showModal();
    if (focusTitle.current) {
      titleInputRef.current?.focus();
      titleInputRef.current?.select();
    } else {
      contentTextareaRef.current?.focus();
    }
    return () => { if (dialog.open) dialog.close(); };
  }, [currentNoteId]);

  // Filter notes by heading (search)
  const filteredNotes = notes.filter(note => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return note.title && note.title.toLowerCase().includes(q);
  });

  // Sort notes: newest first
  const sortedNotes = [...filteredNotes].sort((a, b) => {
    const timeA = new Date(a.updatedAt || a.createdAt || 0).getTime();
    const timeB = new Date(b.updatedAt || b.createdAt || 0).getTime();
    return timeB - timeA;
  });

  // Create a new note and open it immediately for writing
  const handleCreateNote = async () => {
    if (creating) return;
    setCreating(true);
    setError('');
    try {
      const createdId = await onAddNote({ title: 'Untitled Note', content: '' });
      focusTitle.current = true;
      setActiveNoteId(createdId);
      setSaveStatus('saved');
    } catch (error) {
      setError(error.message);
    } finally {
      setCreating(false);
    }
  };

  // Open an existing note to write/edit inside
  const handleOpenNote = (noteId) => {
    setError('');
    setSaveStatus('saved');
    focusTitle.current = false;
    setActiveNoteId(noteId);
  };

  // Close the opened note and return to seeing only headings
  const handleCloseNote = async () => {
    if (currentNote && !currentNote.title?.trim()) {
      try {
        await onUpdateNote(currentNote.id || currentNote._id, { title: 'Untitled Note' });
      } catch (error) {
        setError(error.message);
        return;
      }
    }
    setActiveNoteId(null);
  };

  // Handle updating note heading or content
  const handleFieldChange = async (fields) => {
    if (!currentNote) return;
    const edit = ++lastEdit.current;
    setSaveStatus('saving');
    setError('');
    try {
      await onUpdateNote(currentNote.id || currentNote._id, fields);
      if (edit === lastEdit.current) setSaveStatus('saved');
    } catch (error) {
      if (edit === lastEdit.current) {
        setSaveStatus('error');
        setError(error.message);
      }
    }
  };

  // Copy note content
  const handleCopy = () => {
    if (!currentNote) return;
    const text = `${currentNote.title ? currentNote.title + '\n\n' : ''}${currentNote.content || ''}`;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Format date helper (e.g. "Oct 22, 2026")
  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  };

  const wordCount = currentNote?.content ? currentNote.content.trim().split(/\s+/).filter(Boolean).length : 0;
  const charCount = currentNote?.content ? currentNote.content.length : 0;

  return (
    <div className="notes-page-wrapper">
      <PageTitle title="Notes" subtitle="Capture ideas, write drafts and keep them within reach.">
        <button 
          className="btn-primary notes-create-btn"
          onClick={handleCreateNote}
          disabled={creating}
          id="btn-create-note"
        >
          <Plus size={16} />
          <span>New note</span>
        </button>
      </PageTitle>

      <Feedback error={error && !currentNote ? error : ''} />
      {/* Search Bar */}
      <div className="notes-search-container">
        <Search size={16} className="notes-search-icon" />
        <input 
          type="text"
          className="notes-search-field"
          aria-label="Search notes by title"
          placeholder="Search notes by title"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
        {searchQuery && (
          <button 
            className="notes-clear-search-btn"
            onClick={() => setSearchQuery('')}
            aria-label="Clear note search"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {/* List of Notes: Showing ONLY THE HEADING */}
      {sortedNotes.length === 0 ? (
        <div className="life-card">
          <Empty icon={NotebookPen} title={searchQuery ? 'No matching notes' : 'No notes yet'}>
            {searchQuery ? 'Try a different title.' : 'Create a note to capture your first idea.'}
          </Empty>
        </div>
      ) : (
        <div className="notes-headings-grid">
          {sortedNotes.map((note) => {
            const noteId = note.id || note._id;
            const headingText = note.title && note.title.trim() ? note.title.trim() : 'Untitled Note';
            const createdDate = formatDate(note.createdAt || note.updatedAt);

            return (
              <article
                key={noteId}
                className="life-card note-heading-card"
              >
                <div className="note-card-inner">
                  <div className="note-card-header-line">
                    <FileText size={16} className="note-card-file-icon" />
                    {createdDate && (
                      <span className="note-card-date">
                        <Calendar size={12} />
                        <span>{createdDate}</span>
                      </span>
                    )}
                  </div>

                  {/* ONLY THE HEADING IS DISPLAYED */}
                  <h3 className="note-only-heading">
                    <button type="button" className="note-open-button" onClick={() => handleOpenNote(noteId)}>{headingText}</button>
                  </h3>

                  <div className="note-card-bottom-bar">
                    <span className="note-card-open-prompt">
                      <span>Open note</span>
                      <ArrowRight size={13} className="arrow-icon" />
                    </span>

                    <button 
                      className="note-card-delete-icon-btn"
                      onClick={() => onDeleteNote(noteId)}
                      aria-label={'Delete note ' + headingText}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal / Focused View: When a note is opened to write and close */}
      {currentNote && (
        <dialog ref={noteDialog} className="note-modal-dialog" aria-label={currentNote.title?.trim() || 'Note editor'}
          onCancel={(event) => { event.preventDefault(); handleCloseNote(); }}
          onClick={(event) => { if (event.target === event.currentTarget) handleCloseNote(); }}>
            {/* Modal Header */}
            <div className="note-modal-header">
              <div className="note-modal-title-box">
                <input
                  ref={titleInputRef}
                  type="text"
                  className="note-modal-heading-input"
                  placeholder="Note Heading..."
                  value={currentNote.title || ''}
                  maxLength={160}
                  aria-label="Note title"
                  onChange={(e) => handleFieldChange({ title: e.target.value })}
                  id="note-heading-input"
                />
              </div>

              <div className="note-modal-actions">
                <div className={`note-save-status ${saveStatus}`} role="status">
                  {saveStatus === 'saving' ? <LoaderCircle size={13} className="spin-animate" /> : saveStatus === 'error' ? <CircleAlert size={13} /> : <Check size={13} />}
                  <span>{saveStatus === 'saving' ? 'Saving…' : saveStatus === 'error' ? 'Could not save' : 'Saved'}</span>
                </div>

                <button 
                  className="note-modal-action-btn"
                  onClick={handleCopy}
                  title="Copy note"
                >
                  {copied ? <Check size={15} className="text-success" /> : <Copy size={15} />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>

                <button 
                  className="note-modal-action-btn delete"
                  onClick={async () => {
                    const targetId = currentNote.id || currentNote._id;
                    if (await onDeleteNote(targetId)) setActiveNoteId(null);
                  }}
                  title="Delete note"
                >
                  <Trash2 size={15} />
                </button>

                {/* Main Close Button */}
                <button 
                  className="note-modal-close-icon-btn"
                  onClick={handleCloseNote}
                  title="Close note"
                  aria-label="Close note"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Note Writing Area: Write anything inside anytime */}
            <div className="note-modal-body">
              <Feedback error={error} retry={error ? () => handleFieldChange({ title: currentNote.title, content: currentNote.content }) : undefined} />
              <textarea
                ref={contentTextareaRef}
                className="note-modal-textarea"
                placeholder="Start writing…"
                aria-label="Note content"
                value={currentNote.content || ''}
                maxLength={50000}
                onChange={(e) => handleFieldChange({ content: e.target.value })}
                id="note-content-textarea"
              />
            </div>

            {/* Modal Footer with Word Count and Close/Done Button */}
            <div className="note-modal-footer">
              <div className="note-modal-stats">
                <span>{wordCount} {wordCount === 1 ? 'word' : 'words'}</span>
                <span className="stats-separator">•</span>
                <span>{charCount} characters</span>
              </div>

              <button 
                className="btn-primary note-modal-done-btn"
                onClick={handleCloseNote}
              >
                <span>Done</span>
              </button>
            </div>
        </dialog>
      )}
    </div>
  );
}
