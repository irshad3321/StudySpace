import { Download, Eye, FileText, Folder, FolderPlus, Pencil, Search, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { readDocument } from '../../services/workspaceService';
import DocumentPreview from './DocumentPreview';
import { Editor, Empty, Field, PageTitle, Select } from './shared';

const fileType = (item) => item.filename.split('.').pop().toUpperCase();
const fileSize = (size) => size < 1024 ? size + ' B' : size < 1024 * 1024 ? Math.round(size / 1024) + ' KB' : (size / 1024 / 1024).toFixed(1) + ' MB';

export function DocumentEditor({ collection, item, folders, close, save, remove, upload }) {
  const folder = collection === 'folders';
  const [fields, setFields] = useState({ title: item.title || '', name: item.name || '', category: item.category || 'General', folder: item.folder || '', description: item.description || '' });
  const [file, setFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const field = (key) => ({ value: fields[key], onChange: (event) => setFields((current) => ({ ...current, [key]: event.target.value })) });
  const commit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (!item.id && !folder) {
        if (!file || file.size > 3500 * 1024) throw new Error('Choose a PDF, DOC or DOCX file up to 3,500 KB.');
        await upload(file, fields);
      } else {
        await save(collection, folder ? { name: fields.name } : { ...fields, folder: fields.folder || null }, item.id);
      }
      close();
    } catch (error) { setError(error.message); } finally { setSaving(false); }
  };
  const deleteItem = async () => {
    if (!window.confirm(folder ? 'Delete this folder? Its documents will be kept without a folder.' : 'Delete this document?')) return;
    setSaving(true);
    try { await remove(collection, item.id); close(); } catch (error) { setError(error.message); } finally { setSaving(false); }
  };
  return <Editor title={folder ? (item.id ? 'Edit folder' : 'New folder') : (item.id ? 'Edit document' : 'Upload document')} onClose={close} onSubmit={commit} onDelete={item.id && deleteItem} saving={saving} error={error} submitText={item.id || folder ? 'Save' : 'Upload'}>
    <div className="life-form-grid">
      {folder ? <Field label="Folder name" wide><input autoFocus required maxLength={100} {...field('name')} /></Field> : <>
        {!item.id && <Field label="File (PDF, DOC or DOCX, up to 3,500 KB)" wide><input type="file" accept=".pdf,.doc,.docx" required onChange={(event) => setFile(event.target.files[0])} /></Field>}
        <Field label="Title" wide><input maxLength={160} required={Boolean(item.id)} placeholder={file?.name} {...field('title')} /></Field>
        <Field label="Folder"><Select {...field('folder')}><option value="">No folder</option>{folders.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}</Select></Field>
        <Field label="Category"><input maxLength={70} {...field('category')} /></Field>
        <Field label="Description" wide><textarea rows={3} maxLength={4000} {...field('description')} /></Field>
      </>}
    </div>
  </Editor>;
}

export default function Documents({ documents, folders, edit, active, close, reportError }) {
  const [query, setQuery] = useState('');
  const [folder, setFolder] = useState('');
  const previewButtons = useRef(new Map());
  const currentFolder = folders.find((entry) => entry.id === folder);
  const selected = currentFolder?.id || (folder === 'unfiled' ? 'unfiled' : '');
  const items = documents.filter((item) => (!selected || (item.folder || 'unfiled') === selected) &&
    [item.title, item.filename, item.category, item.description].some((value) => value?.toLowerCase().includes(query.trim().toLowerCase())));
  const download = async (item) => {
    const blob = await readDocument(item.id);
    const url = URL.createObjectURL(blob);
    const link = window.document.createElement('a');
    link.href = url;
    link.download = item.filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (active?.collection === 'preview') {
    const item = active.item;
    return <DocumentPreview item={item} onDownload={download} reportError={reportError} onBack={() => {
      close();
      requestAnimationFrame(() => previewButtons.current.get(item.id)?.focus());
    }} />;
  }

  return <>
    <PageTitle title="Documents" subtitle="Find, preview and organise your important files.">
      <div className="life-page-actions"><button className="btn-secondary" onClick={() => edit('folders')}><FolderPlus size={17} /> New folder</button><button className="btn-primary" onClick={() => edit('documents', { folder: currentFolder?.id })}><Upload size={17} /> Upload</button></div>
    </PageTitle>
    <div className="life-card life-document-list">
      <div className="life-doc-controls">
        <label className="life-search"><Search size={17} /><input aria-label="Search documents" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search documents" /></label>
        <Select aria-label="Filter by folder" value={selected} onChange={(event) => setFolder(event.target.value)}><option value="">All folders</option><option value="unfiled">No folder</option>{folders.map((entry) => <option value={entry.id} key={entry.id}>{entry.name}</option>)}</Select>
        {currentFolder && <button className="life-icon-button" aria-label="Edit folder" onClick={() => edit('folders', currentFolder)}><Pencil size={16} /></button>}
      </div>
      {items.length ? items.map((item) => <div className="life-document-row" key={item.id}>
        <span className="life-icon-box violet"><FileText size={19} /></span>
        <button className="life-file-title" onClick={() => edit('preview', item)}><strong>{item.title}</strong><small>{fileType(item)} · {fileSize(item.size)} · {item.category}</small></button>
        <span className="life-file-folder"><Folder size={15} /> {folders.find((entry) => entry.id === item.folder)?.name || 'No folder'}</span>
        <button type="button" className="life-icon-button" aria-label={'Preview ' + item.title} title="Preview document"
          ref={(button) => {
            if (button) previewButtons.current.set(item.id, button);
            else previewButtons.current.delete(item.id);
          }}
          onClick={() => edit('preview', item)}><Eye size={17} /></button>
        <button className="life-icon-button" aria-label={'Download ' + item.title} onClick={() => download(item).catch((error) => reportError(error.message))}><Download size={17} /></button>
        <button className="life-icon-button" aria-label={'Edit ' + item.title} onClick={() => edit('documents', item)}><Pencil size={16} /></button>
      </div>) : <Empty icon={FileText} title={query ? 'No matching documents' : 'No documents here'}>Upload a PDF, DOC or DOCX to get started.</Empty>}
    </div>
  </>;
}
