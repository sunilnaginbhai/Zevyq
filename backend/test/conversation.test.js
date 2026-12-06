import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { after, afterEach, before, mock, test } from 'node:test';
import { once } from 'node:events';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { AIMessageChunk } from 'langchain';
import { createChatApi } from '../../frontend/src/features/chat/API/chat.api.js';

let database, app, server, disconnectDB, model, conversations, messages, session;
before(async () => {
  database = await MongoMemoryServer.create();
  process.env.NODE_ENV = 'test';
  process.env.MONGODB_URI = database.getUri('zevyq_chat_test');
  process.env.ACCESS_TOKEN_SECRET = randomBytes(48).toString('hex');
  process.env.REFRESH_TOKEN_SECRET = randomBytes(48).toString('hex');
  process.env.GROQ_Qwen_API_KEY = 'test-only';
  process.env.GROQ_API_KEY_openAi = 'test-only';
  ({ default: app } = await import('../src/app.js'));
  const db = await import('../src/config/db.js');
  disconnectDB = db.disconnectDB;
  await db.connectDB();
  ({ default: model } = await import('../src/services/ai/main.service.js'));
  conversations = await import('../src/DAO/conversation.dao.js');
  messages = await import('../src/DAO/message.dao.js');
  session = (await request(app).post('/api/v1/auth/register').send({
    name: 'Chat Test', email: 'chat-test@example.com', password: 'test-password1',
  }).expect(201)).body.data;
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
});
afterEach(() => mock.restoreAll());
after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (disconnectDB) await disconnectDB();
  if (database) await database.stop();
});

function api() {
  return createChatApi({
    getAccessToken: () => session.accessToken,
    fetchImpl: (url, options) => fetch(`http://127.0.0.1:${server.address().port}${url}`, options),
  });
}
async function conversation() {
  return conversations.createConversation({ user: session.user.id, title: 'A real conversation' });
}

test('the real HTTP stream is consumable by the chat client and persisted before completion', async () => {
  const saved = await conversation();
  mock.method(model, 'stream', async function* () {
    yield new AIMessageChunk('Hello ');
    yield new AIMessageChunk('world');
  });
  let content = '', metadata;
  await api().send({ content: 'Hello', conversation: saved.id,
    onConversation: (value) => { metadata = value; }, onChunk: (chunk) => { content += chunk; } });
  assert.equal(metadata.id, saved.id);
  assert.equal(content, 'Hello world');
  const history = await messages.findMessagesByConversation(saved.id);
  assert.deepEqual(history.map(({ role, content }) => ({ role, content })), [
    { role: 'user', content: 'Hello' }, { role: 'assistant', content: 'Hello world' },
  ]);
});

test('an upstream failure after headers is a readable stream error, not a terminated fetch', async () => {
  const saved = await conversation();
  mock.method(console, 'error', () => {});
  mock.method(model, 'stream', async function* () {
    yield new AIMessageChunk('Partial answer');
    throw new Error('Provider connection interrupted');
  });
  let content = '';
  await assert.rejects(api().send({ content: 'Hello', conversation: saved.id,
    onConversation: () => {}, onChunk: (chunk) => { content += chunk; } }),
  (error) => !(error instanceof TypeError) && /interrupted/i.test(error.message));
  assert.equal(content, 'Partial answer');
});

test('history cannot be read or continued by another account', async () => {
  const saved = await conversation();
  const other = (await request(app).post('/api/v1/auth/register').send({
    name: 'Another User', email: 'another@example.com', password: 'test-password1',
  })).body.data;
  await request(app).get(`/api/v1/conversation/messages/${saved.id}`)
    .auth(other.accessToken, { type: 'bearer' }).expect(404);
  await request(app).post('/api/v1/conversation').send({ content: 'Hello', conversation: saved.id })
    .auth(other.accessToken, { type: 'bearer' }).expect(404);
});

test('projects are private and names are unique after trimming and case normalization', async () => {
  const created = await request(app).post('/api/v1/project').send({ name: '  Product   research  ' })
    .auth(session.accessToken, { type: 'bearer' }).expect(201);
  const project = created.body.data.project;
  assert.equal(project.name, 'Product research');
  assert.equal(Object.hasOwn(project, 'normalizedName'), false);
  await request(app).post('/api/v1/project').send({ name: 'product research' })
    .auth(session.accessToken, { type: 'bearer' }).expect(409);

  const listed = await request(app).get('/api/v1/project')
    .auth(session.accessToken, { type: 'bearer' }).expect(200);
  assert(listed.body.data.projects.some(({ _id }) => _id === project._id));
  const renamed = await request(app).patch(`/api/v1/project/${project._id}`).send({ name: 'Updated research' })
    .auth(session.accessToken, { type: 'bearer' }).expect(200);
  assert.equal(renamed.body.data.project.name, 'Updated research');

  const other = (await request(app).post('/api/v1/auth/register').send({
    name: 'Project Test', email: 'project-test@example.com', password: 'test-password1',
  })).body.data;
  await request(app).get('/api/v1/project').auth(other.accessToken, { type: 'bearer' })
    .expect(200).expect(({ body }) => assert.deepEqual(body.data.projects, []));
  await request(app).patch(`/api/v1/project/${project._id}`).send({ name: 'Changed' })
    .auth(other.accessToken, { type: 'bearer' }).expect(404);
  await request(app).delete(`/api/v1/project/${project._id}`)
    .auth(other.accessToken, { type: 'bearer' }).expect(404);
  await request(app).post('/api/v1/conversation').send({ content: 'Do not generate a title', projectId: '507f1f77bcf86cd799439011' })
    .auth(session.accessToken, { type: 'bearer' }).expect(404);
});

test('moving and deleting projects keeps conversations and their messages', async () => {
  const project = (await request(app).post('/api/v1/project').send({ name: 'Project to delete' })
    .auth(session.accessToken, { type: 'bearer' }).expect(201)).body.data.project;
  const destination = (await request(app).post('/api/v1/project').send({ name: 'Destination' })
    .auth(session.accessToken, { type: 'bearer' }).expect(201)).body.data.project;
  const other = (await request(app).post('/api/v1/auth/register').send({
    name: 'Other Project User', email: 'other-project-user@example.com', password: 'test-password1',
  })).body.data;
  const foreignProject = (await request(app).post('/api/v1/project').send({ name: 'Foreign project' })
    .auth(other.accessToken, { type: 'bearer' }).expect(201)).body.data.project;
  const saved = await conversations.createConversation({
    user: session.user.id,
    title: 'A project conversation',
    project: project._id,
  });
  await messages.createMessage({ role: 'user', content: 'Keep this message', conversation: saved._id });
  await request(app).patch(`/api/v1/conversation/${saved.id}/project`)
    .send({ projectId: foreignProject._id }).auth(session.accessToken, { type: 'bearer' }).expect(404);

  const moved = await request(app).patch(`/api/v1/conversation/${saved.id}/project`)
    .send({ projectId: destination._id }).auth(session.accessToken, { type: 'bearer' }).expect(200);
  assert.equal(moved.body.data.conversation.project.toString(), destination._id.toString());

  await request(app).delete(`/api/v1/project/${destination._id}`)
    .auth(session.accessToken, { type: 'bearer' }).expect(200);
  const reloaded = await conversations.findConversationByIdAndUser(saved.id, session.user.id);
  assert.equal(reloaded.project, null);
  const history = await messages.findMessagesByConversation(saved.id);
  assert.equal(history[0].content, 'Keep this message');
});
