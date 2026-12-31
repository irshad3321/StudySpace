import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import mongoose from 'mongoose';
import { advanceDate, calendarDateKey, isDateKey, utcDateKey } from '../src/services/dates.js';
import { readPdfExcerpt, readWordPreview } from '../src/services/documentText.js';
import { requestAssistantReply, selectAssistantProvider } from '../src/services/assistantProvider.js';

const wordFixture = new URL('./fixtures/document-preview.docx', import.meta.url);
const pdfFixture = new URL('./fixtures/assistant-document.pdf', import.meta.url);

test('Word preview extracts document text without changing the original file', async () => {
  const bytes = await readFile(wordFixture);
  assert.deepEqual(await readWordPreview(bytes, true), {
    text: 'Read this without saving the file.',
    truncated: false
  });
  assert.deepEqual(bytes, await readFile(wordFixture));
});

test('assistant extracts selectable text from a PDF locally', async () => {
  const bytes = await readFile(pdfFixture);
  assert.deepEqual(await readPdfExcerpt(bytes), { text: 'Groq PDF attachment text.', truncated: false });
});

test('Groq credentials take precedence and rejected credentials produce a safe error', async () => {
  const provider = selectAssistantProvider({
    groqKey: 'test-only', groqModel: 'openai/gpt-oss-20b', aiKey: 'unused', aiModel: 'unused'
  });
  assert.equal(provider.name, 'groq');
  const rejected = async () => Response.json({ message: 'Provider details excluded from the app.' }, { status: 401 });
  await assert.rejects(requestAssistantReply(provider, { question: 'What is on my calendar?', context: {}, history: [] }, rejected), {
    status: 503, message: 'Groq rejected the server credentials. Check the backend API key.'
  });
});

test('calendar dates and monthly recurrence retain the intended day', () => {
  assert.equal(isDateKey('2028-02-29'), true);
  assert.equal(isDateKey('2027-02-29'), false);
  assert.equal(advanceDate('2028-01-31', 'monthly', 31), '2028-02-29');
  assert.equal(advanceDate('2028-02-29', 'monthly', 31), '2028-03-31');
  assert.equal(advanceDate('2028-02-27', 'weekly'), '2028-03-05');
});

test('calendar date rules use the caller’s timezone around midnight', () => {
  const instant = new Date('2026-12-31T20:00:00Z');
  assert.equal(calendarDateKey('Asia/Kolkata', instant), '2027-01-01');
  assert.equal(calendarDateKey('America/Los_Angeles', instant), '2026-12-31');
  assert.equal(calendarDateKey('invalid-zone', instant), '2026-12-31');
});

const mongoUri = process.env.LIFE_OS_TEST_MONGODB_URI;

test('LIFE OS API uses MongoDB for authentication and all workspace records', {
  skip: !mongoUri && 'Set LIFE_OS_TEST_MONGODB_URI to run integration tests against MongoDB.'
}, async (suite) => {
  const dbUri = new URL(mongoUri);
  dbUri.pathname = '/lifeos_test_' + randomUUID().replaceAll('-', '');
  process.env.MONGODB_URI = dbUri.toString();
  process.env.JWT_SECRET = randomUUID() + randomUUID();
  process.env.NODE_ENV = 'test';
  process.env.FRONTEND_URL = 'http://localhost:5173';
  process.env.OPENAI_API_KEY = '';
  process.env.GROQ_API_KEY = '';
  process.env.GROQ_MODEL = 'openai/gpt-oss-20b';

  const { default: app } = await import('../src/app.js');
  const { connectDB } = await import('../src/config/database.js');
  const { config } = await import('../src/config/environment.js');
  const { default: Task } = await import('../src/models/task.model.js');
  const { default: User } = await import('../src/models/user.model.js');
  const { default: GoalAccess } = await import('../src/models/goalAccess.model.js');
  const { Event, Meeting } = await import('../src/models/workspace.model.js');
  await connectDB();
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const root = 'http://127.0.0.1:' + server.address().port + '/api';
  suite.after(async () => {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    try { await mongoose.connection.dropDatabase(); } finally { await mongoose.disconnect(); }
  });

  async function request(path, { token, method = 'GET', body, headers = {}, binary = false, status = 200 } = {}) {
    const response = await fetch(root + path, {
      method,
      headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(body && !binary ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: body && !binary ? JSON.stringify(body) : body
    });
    assert.equal(response.status, status, method + ' ' + path);
    if (status === 204) return undefined;
    if (binary && method === 'GET') return Buffer.from(await response.arrayBuffer());
    return response.json();
  }
  const alice = await request('/auth/register', { method: 'POST', status: 201, body: { name: 'Alice', email: 'alice@example.test', password: 'initial-password' } });
  const bob = await request('/auth/register', { method: 'POST', status: 201, body: { name: 'Bob', email: 'bob@example.test', password: 'initial-password' } });
  const token = alice.token;
  const owner = { token };
  const other = { token: bob.token };
  const goalsAccess = (account, unlockToken) => ({ ...account, headers: { 'X-Goals-Access': unlockToken } });
  const goalsPassword = 'private-goals-password';
  const setupBody = { accountPassword: 'initial-password', password: goalsPassword };
  let ownerGoals;
  let otherGoals;

  await suite.test('health, profile, authentication and origin checks', async () => {
    assert.equal((await request('/health')).database.status, 'connected');
    await request('/workspace', { status: 401 });
    assert.equal((await request('/auth/me', owner)).user.email, 'alice@example.test');
    const profile = await request('/auth/profile', { ...owner, method: 'PUT', body: { name: 'Alice Planner', settings: { darkMode: true } } });
    assert.equal(profile.user.settings.darkMode, true);
    await request('/auth/profile', { ...owner, method: 'PUT', headers: { Origin: 'https://untrusted.example' }, body: { name: 'Ignored' }, status: 403 });
    assert.equal((await request('/assistant', owner)).available, false);
  });

  await suite.test('Goals require a separate password and an unlock tied to the current sign-in', async () => {
    assert.deepEqual(await request('/goals/access', owner), { configured: false });
    await request('/goals', { ...owner, status: 423 });
    await request('/goals', { ...owner, method: 'POST', body: { title: 'Locked' }, status: 423 });
    await request('/goals/access/password', { ...owner, method: 'POST', body: { ...setupBody, accountPassword: 'wrong-password' }, status: 403 });
    const first = await request('/goals/access/password', { ...owner, method: 'POST', body: setupBody });
    ownerGoals = goalsAccess(owner, first.token);
    const second = await request('/goals/access/password', { ...other, method: 'POST', body: setupBody });
    otherGoals = goalsAccess(other, second.token);
    assert.deepEqual(await request('/goals/access', owner), { configured: true });
    const user = await User.findById(alice.user.id).select('+goalsPasswordHash');
    assert.match(user.goalsPasswordHash, /^\$2/);
    assert.equal((await request('/auth/me', owner)).user.goalsPasswordHash, undefined);
    assert.ok(await GoalAccess.exists({ user: user.id, _id: { $ne: first.token } }));
    await request('/goals/access/unlock', { ...owner, method: 'POST', body: { password: 'wrong-password' }, status: 403 });
    await request('/goals', { ...goalsAccess(other, first.token), status: 423 });
    const another = await request('/auth/login', { method: 'POST', body: { email: 'alice@example.test', password: 'initial-password' } });
    await request('/goals', { ...goalsAccess({ token: another.token }, first.token), status: 423 });
    assert.deepEqual((await request('/goals', ownerGoals)).items, []);
  });

  await suite.test('events, meetings, goals, task links and dashboard inputs share saved records', async () => {
    const scheduleDate = utcDateKey();
    const { item: event } = await request('/events', { ...owner, method: 'POST', status: 201, body: {
      title: 'Family celebration', date: scheduleDate, endDate: advanceDate(scheduleDate, 'daily'), category: 'Family', color: 'rose', reminderMinutes: 60
    } });
    const { item: meeting } = await request('/meetings', { ...owner, method: 'POST', status: 201, body: {
      title: 'Check-in', date: scheduleDate, startTime: '13:00', endTime: '13:30', participants: ['Sam', 'Lee'],
      link: 'https://example.test/meeting', notes: 'Review goals', reminderMinutes: 15
    } });
    await request('/meetings/' + meeting.id, { ...owner, method: 'PUT', body: { endTime: '12:30' }, status: 400 });
    const { item: goal } = await request('/goals', { ...ownerGoals, method: 'POST', status: 201, body: {
      title: 'Build a routine', category: 'Personal', progress: 20, targetDate: '2028-04-30',
      milestones: [{ title: 'Start', targetDate: '2028-02-01' }]
    } });
    await request('/tasks', { ...otherGoals, method: 'POST', status: 404, body: { title: 'Unavailable goal', goal: goal.id, date: '2028-01-31' } });
    const { task } = await request('/tasks', { ...ownerGoals, method: 'POST', status: 201, body: {
      title: 'Review the plan', date: '2028-01-31', deadline: '2028-01-31', goal: goal.id, milestone: goal.milestones[0].id,
      recurrence: 'monthly', priority: 'high', subtopics: [{ id: 'one', text: 'Write notes' }]
    } });
    const dashboard = await request('/workspace', ownerGoals);
    assert.equal(dashboard.events[0].id, event.id);
    assert.equal(dashboard.meetings[0].id, meeting.id);
    assert.deepEqual(dashboard.meetings[0].participants, ['Sam', 'Lee']);
    assert.equal(dashboard.goals[0].id, goal.id);
    assert.deepEqual((await request('/workspace', owner)).goals, []);
    await request('/goals/' + goal.id, { ...owner, method: 'PUT', body: { title: 'Locked update' }, status: 423 });
    await request('/goals/' + goal.id, { ...owner, method: 'DELETE', status: 423 });
    assert.equal((await request('/tasks', owner)).tasks[0].goal, undefined);
    await request('/tasks/' + task.id, { ...owner, method: 'PUT', body: { goal: null }, status: 423 });
    await request('/events/' + event.id, { ...other, method: 'PUT', status: 404, body: { title: 'Hidden' } });
    await request('/meetings/' + meeting.id, { ...other, method: 'DELETE', status: 404 });
    const untouched = await request('/workspace', other);
    assert.deepEqual(untouched, { events: [], meetings: [], goals: [], documents: [], folders: [] });

    const fields = { completed: true, learnedDate: '2028-02-02', subtopics: [{ id: 'one', text: 'Write notes', completed: true }] };
    const completed = await request('/tasks/' + task.id, { ...owner, method: 'PUT', body: fields });
    assert.equal(completed.task.date, '2028-01-31');
    assert.equal(completed.task.learnedDate, '2028-02-02');
    await request('/tasks/' + task.id, { ...owner, method: 'PUT', body: fields });
    const { tasks } = await request('/tasks', owner);
    assert.equal(tasks.length, 2);
    assert.equal(tasks[1].date, '2028-02-29');
    assert.equal(tasks[1].deadline, '2028-02-29');
    assert.equal(tasks[1].subtopics[0].completed, false);
    await request('/tasks/' + tasks[1].id, { ...owner, method: 'PUT', body: { date: '2028-02-28' } });
    await request('/goals/' + goal.id, { ...ownerGoals, method: 'PUT', body: { milestones: [] } });
    assert.equal((await Task.findById(task.id)).milestone, null);
    await request('/goals/' + goal.id, { ...ownerGoals, method: 'DELETE', status: 204 });
    assert.equal((await Task.findById(task.id)).goal, null);
  });

  await suite.test('past days reject new scheduling while existing history can be edited or rescheduled', async () => {
    const timezone = 'Asia/Kolkata';
    const now = new Date();
    const today = calendarDateKey(timezone, now);
    const yesterday = calendarDateKey(timezone, new Date(now.getTime() - 86_400_000));
    for (const [path, Model] of [['/events', Event], ['/meetings', Meeting]]) {
      const fields = { title: 'Past appointment', date: yesterday, startTime: '09:00', endTime: '10:00' };
      await request(path, { ...owner, method: 'POST', status: 400, body: { ...fields, timezone } });
      const historical = await Model.create({ ...fields, user: alice.user.id });
      const itemPath = path + '/' + historical.id;
      const edited = await request(itemPath, { ...owner, method: 'PUT', body: { title: 'Updated appointment details', date: yesterday, timezone } });
      assert.equal(edited.item.date, yesterday);
      assert.equal(edited.item.title, 'Updated appointment details');
      const moved = await request(itemPath, { ...owner, method: 'PUT', body: { date: today, timezone } });
      assert.equal(moved.item.date, today);
      await request(itemPath, { ...owner, method: 'PUT', status: 400, body: { date: yesterday, timezone } });
      await request(itemPath, { ...owner, method: 'DELETE', status: 204 });
    }
  });

  await suite.test('documents store bytes, enforce ownership, and support metadata and folders', async () => {
    const { item: folder } = await request('/folders', { ...owner, method: 'POST', status: 201, body: { name: 'Personal records' } });
    const file = Buffer.from('%PDF-1.4\n%%EOF\n');
    const headers = { 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent('Travel plan.pdf') };
    await request('/documents?folder=' + folder.id, { ...other, method: 'POST', body: file, binary: true, headers, status: 404 });
    const { item } = await request('/documents?title=Travel%20%5Bplan%5D&folder=' + folder.id, { ...owner, method: 'POST', body: file, binary: true, headers, status: 201 });
    assert.equal(item.data, undefined);
    assert.equal(item.size, file.length);
    assert.equal((await request('/documents?q=%5Bplan%5D', owner)).items[0].id, item.id);
    assert.deepEqual(await request('/documents/' + item.id + '/content?preview=1', { ...owner, binary: true }), file);
    await request('/documents/' + item.id + '/content', { ...other, status: 404 });
    await request('/documents', { ...owner, method: 'POST', body: Buffer.from('wrong file'), binary: true, headers, status: 415 });
    const word = await request('/documents', {
      ...owner, method: 'POST', status: 201, binary: true, body: await readFile(wordFixture),
      headers: { 'Content-Type': 'application/octet-stream', 'X-File-Name': 'document-preview.docx' }
    });
    const wordPreview = '/documents/' + word.item.id + '/preview';
    assert.equal((await request(wordPreview, owner)).text, 'Read this without saving the file.');
    await request(wordPreview, { ...other, status: 404 });
    await request('/documents/' + item.id, { ...owner, method: 'PUT', body: { category: 'Travel' } });
    await request('/folders/' + folder.id, { ...owner, method: 'DELETE', status: 204 });
    assert.equal((await request('/documents?folder=unfiled', owner)).items[0].category, 'Travel');
  });

  await suite.test('notes and legacy tasks persist using their original APIs', async () => {
    const { note } = await request('/notes', { ...owner, method: 'POST', status: 201, body: { title: '', content: '' } });
    assert.equal(note.title, 'Untitled Note');
    await request('/notes/' + note.id, { ...owner, method: 'PUT', body: { title: 'Idea', content: 'A saved idea.' } });
    assert.equal((await request('/notes', owner)).notes[0].content, 'A saved idea.');
    assert.deepEqual((await request('/notes', other)).notes, []);
    const synced = await request('/tasks/sync', { ...owner, method: 'POST', body: { tasks: [{ title: 'Migrated task', date: '2027-12-30', completed: false }] } });
    const oldTask = synced.tasks.find((entry) => entry.title === 'Migrated task');
    assert.equal(oldTask.priority, 'normal');
    assert.equal(oldTask.completed, false);
  });

  await suite.test('Groq assistant sends only selected text and returns a proposal for review', async (aiTest) => {
    await request('/goals', { ...ownerGoals, method: 'POST', status: 201, body: { title: 'Private goal kept out of Groq' } });
    const { item: pdf } = await request('/documents', {
      ...owner, method: 'POST', status: 201, binary: true, body: await readFile(pdfFixture),
      headers: { 'Content-Type': 'application/octet-stream', 'X-File-Name': 'assistant-document.pdf' }
    });
    const existingTasks = await Task.countDocuments({ user: alice.user.id });
    const { task: unrelated } = await request('/tasks', {
      ...other, method: 'POST', status: 201, body: { title: 'Another account’s private task', date: '2028-01-24' }
    });
    config.groqKey = 'isolated-test-only';
    aiTest.after(() => { config.groqKey = ''; });
    const actualFetch = globalThis.fetch;
    let providerCalls = 0;
    aiTest.mock.method(globalThis, 'fetch', async (url, options) => {
      if (url !== 'https://api.groq.com/openai/v1/chat/completions') return actualFetch(url, options);
      providerCalls++;
      const payload = JSON.parse(options.body);
      assert.equal(options.headers.Authorization, 'Bearer isolated-test-only');
      assert.equal(payload.model, 'openai/gpt-oss-20b');
      assert.equal(payload.response_format.json_schema.strict, true);
      const context = JSON.parse(payload.messages.at(-1).content);
      assert.deepEqual(context.document, { filename: pdf.filename, text: 'Groq PDF attachment text.', truncated: false });
      assert.ok(context.workspace.tasks.some((task) => task.title === 'Migrated task'));
      assert.ok(!context.workspace.tasks.some((task) => task.title === unrelated.title));
      assert.ok(context.workspace.tasks.every((task) => !task._id));
      assert.deepEqual(context.workspace.goals, []);
      return Response.json({ choices: [{
        finish_reason: 'stop',
        message: { content: JSON.stringify({
          reply: 'Here is a task you can review.',
          action: { type: 'task', title: 'Review attachment', description: '', date: '2028-01-24',
            startTime: '', endTime: '', reminderMinutes: null }
        }) }
      }] });
    });

    assert.deepEqual(await request('/assistant', owner), { available: true, provider: 'groq' });
    const body = { question: 'Suggest a task based on the attachment.', today: '2028-01-24', documentId: pdf.id };
    await request('/assistant', { ...other, method: 'POST', body, status: 404 });
    assert.equal(providerCalls, 0);
    const result = await request('/assistant', { ...owner, method: 'POST', body });
    assert.equal(result.action.title, 'Review attachment');
    assert.equal(providerCalls, 1);
    assert.equal(await Task.countDocuments({ user: alice.user.id }), existingTasks);
  });

  await suite.test('Lock, expiry, and password changes revoke goal access without removing goals', async () => {
    await request('/goals/access', { ...ownerGoals, method: 'DELETE', status: 204 });
    await request('/goals', { ...ownerGoals, status: 423 });
    const expired = await request('/goals/access/unlock', { ...owner, method: 'POST', body: { password: goalsPassword } });
    await GoalAccess.updateMany({ user: alice.user.id }, { expiresAt: new Date(Date.now() - 1000) });
    await request('/goals', { ...goalsAccess(owner, expired.token), status: 423 });
    const current = await request('/goals/access/unlock', { ...owner, method: 'POST', body: { password: goalsPassword } });
    const reset = await request('/goals/access/password', { ...owner, method: 'POST',
      body: { ...setupBody, password: 'replacement-goals-password' } });
    await request('/goals', { ...goalsAccess(owner, current.token), status: 423 });
    await request('/goals/access/unlock', { ...owner, method: 'POST', body: { password: goalsPassword }, status: 403 });
    assert.equal((await request('/goals', goalsAccess(owner, reset.token))).items[0].title, 'Private goal kept out of Groq');
  });

  await suite.test('verified password reset is single use and expires old sessions', async () => {
    let link;
    app.locals.sendResetEmail = async (address, messageLink) => {
      assert.equal(address, 'alice@example.test');
      link = messageLink;
    };
    await request('/auth/forgot-password', { method: 'POST', body: { email: 'alice@example.test' } });
    const recovery = new URLSearchParams(new URL(link).hash.slice(1)).get('reset');
    assert.ok(recovery);
    await request('/auth/reset-password', { method: 'POST', status: 400, body: { email: 'alice@example.test', newPassword: 'updated-password' } });
    await request('/auth/reset-password', { method: 'POST', body: { token: recovery, newPassword: 'updated-password' } });
    await request('/auth/me', { ...owner, status: 401 });
    await request('/auth/reset-password', { method: 'POST', status: 400, body: { token: recovery, newPassword: 'another-password' } });
    const login = await request('/auth/login', { method: 'POST', body: { email: 'alice@example.test', password: 'updated-password' } });
    assert.equal((await request('/auth/me', { token: login.token })).user.settings.darkMode, true);
  });
});
