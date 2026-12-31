import { ArrowRight, CalendarDays, FileText, ListTodo, Send, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { formatDate } from '../../lib/dates';
import { Empty, Feedback, PageTitle, Select } from './shared';

const prompts = ['Help me plan my day', 'What meetings are coming up?', 'Suggest what I should focus on next'];

export default function Assistant({ today, tasks, agenda, documents, addTask, edit, navigate }) {
  const [provider, setProvider] = useState(null);
  const [question, setQuestion] = useState('');
  const [documentId, setDocumentId] = useState('');
  const [messages, setMessages] = useState([]);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState('');
  const [availabilityAttempt, setAvailabilityAttempt] = useState(0);
  const enabled = provider?.available === true;
  const groq = provider?.provider === 'groq';
  const providerName = groq ? 'Groq' : 'OpenAI';
  useEffect(() => {
    const controller = new AbortController();
    api('/assistant', { signal: controller.signal }).then(setProvider)
      .catch((error) => {
        if (error.name !== 'AbortError') {
          setProvider({ available: false });
          setError(error.status === 404 ? 'This backend is missing the AI Assistant route. Connect to the current LIFE OS backend and retry.' : error.message);
        }
      });
    return () => controller.abort();
  }, [availabilityAttempt]);
  const retryAvailability = () => {
    setProvider(null);
    setError('');
    setAvailabilityAttempt((count) => count + 1);
  };
  const pending = tasks.filter((task) => !task.completed && task.date <= today);
  const next = agenda.find((entry) => entry.kind !== 'task' && (entry.endDate || entry.date) >= today);
  const ask = async (message) => {
    if (!enabled || waiting || !message.trim()) return;
    setWaiting(true);
    setError('');
    setMessages((current) => [...current, { role: 'user', text: message }]);
    setQuestion('');
    try {
      const data = await api('/assistant', {
        method: 'POST',
        body: { question: message, documentId, today, history: messages, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }
      });
      setMessages((current) => [...current, { role: 'assistant', text: data.reply, action: data.action }]);
    } catch (error) { setError(error.message); } finally { setWaiting(false); }
  };
  const confirm = (action) => {
    const { type, ...fields } = action;
    if (type === 'task') addTask(fields);
    else if (type === 'meeting' || type === 'event') edit(type === 'meeting' ? 'meetings' : 'events', fields);
  };

  return <>
    <PageTitle title="AI Assistant" subtitle="Get help turning your plans into practical next steps." />
    <div className="life-assistant-grid">
      <section className="life-card life-chat">
        <header className="life-chat-head"><span className="life-icon-box violet"><Sparkles size={22} /></span><div><h2>LIFE OS Assistant</h2><p>{enabled ? 'Powered by ' + providerName : provider === null ? 'Checking availability…' : 'AI provider unavailable'}</p></div></header>
        <div className="life-chat-messages" aria-live="polite">
          {messages.length ? messages.map((message, index) => <div className={'life-message ' + message.role} key={index}>
            <span>{message.role === 'user' ? 'You' : 'Assistant'}</span><p>{message.text}</p>
            {message.action && message.action.type !== 'none' && <button className="btn-secondary" onClick={() => confirm(message.action)}>Review {message.action.type} <ArrowRight size={15} /></button>}
          </div>) : <Empty icon={Sparkles} title="What would you like help with?">{enabled ? 'Ask about tasks, meetings, or a selected document.' : 'Your workspace snapshot is available while AI is offline.'}</Empty>}
          {waiting && <Feedback loading loadingLabel="Thinking…" />}
          {provider && !enabled
            ? <Feedback error={error || provider.message || 'Groq needs an API key. Configure GROQ_API_KEY on the backend and retry.'} retry={retryAvailability} />
            : <Feedback error={error} />}
        </div>
        {enabled && <form className="life-chat-form" onSubmit={(event) => { event.preventDefault(); ask(question); }}>
          {!messages.length && <div className="life-prompt-row">{prompts.map((prompt) => <button key={prompt} type="button" className="btn-secondary" onClick={() => ask(prompt)}>{prompt}</button>)}</div>}
          <Select aria-label="Choose a document for context" value={documentId} onChange={(event) => setDocumentId(event.target.value)}>
            <option value="">No document attached</option>{documents.filter((item) => groq || item.mimeType !== 'application/msword').map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          </Select>
          <div className="life-chat-input"><input aria-label="Message the assistant" placeholder="Ask about your plans…" value={question} onChange={(event) => setQuestion(event.target.value)} maxLength={2000} /><button className="btn-primary" disabled={waiting || !question.trim()} aria-label="Send message"><Send size={17} /></button></div>
          <p className="life-chat-disclosure">When you send a message, {providerName} receives your message, a workspace summary, and {groq ? 'text extracted from' : 'the contents of'} any selected document.</p>
        </form>}
      </section>
      <section className="life-card life-panel">
        <div className="life-panel-head"><h2>Workspace snapshot</h2></div>
        <button className="life-feed-row" onClick={() => navigate('tasks')}><span className="life-icon-box violet"><ListTodo size={17} /></span><span><strong>{pending.length} open {pending.length === 1 ? 'task' : 'tasks'}</strong><small>Scheduled for today or earlier</small></span></button>
        <button className="life-feed-row" onClick={() => navigate('calendar')}><span className="life-icon-box blue"><CalendarDays size={17} /></span><span><strong>{next?.title || 'Nothing upcoming'}</strong><small>{next ? 'Next on your calendar · ' + formatDate(next.date) : 'Your calendar is clear'}</small></span></button>
        <button className="life-feed-row" onClick={() => navigate('documents')}><span className="life-icon-box amber"><FileText size={17} /></span><span><strong>{documents.length} {documents.length === 1 ? 'document' : 'documents'}</strong><small>In your library</small></span></button>
      </section>
    </div>
  </>;
}
