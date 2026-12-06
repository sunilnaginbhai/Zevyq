const baseURL = '/api/v1/conversation';
const projectURL = '/api/v1/project';

function textContent(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) return content.map((part) => part.text || '').join('');
  return '';
}

// POST streams use fetch; ordinary requests reuse the existing authenticated client.
export function createChatApi({ client, getAccessToken, refreshSession, onExpired, fetchImpl = (...args) => fetch(...args) }) {
  return {
    async conversations(signal) {
      return (await client.get('/', { baseURL, signal })).data.data.conversations;
    },
    async projects(signal) {
      return (await client.get('/', { baseURL: projectURL, signal })).data.data.projects;
    },
    async createProject(name) {
      return (await client.post('/', { name }, { baseURL: projectURL })).data.data.project;
    },
    async renameProject(id, name) {
      return (await client.patch(`/${encodeURIComponent(id)}`, { name }, { baseURL: projectURL })).data.data.project;
    },
    async deleteProject(id) {
      return (await client.delete(`/${encodeURIComponent(id)}`, { baseURL: projectURL })).data.data.project;
    },
    async moveConversation(id, projectId) {
      return (await client.patch(`/${encodeURIComponent(id)}/project`, { projectId }, { baseURL })).data.data.conversation;
    },
    async messages(id, signal) {
      return (await client.get(`/messages/${encodeURIComponent(id)}`, { baseURL, signal })).data.data.messages;
    },
    async send({ content, conversation, projectId, signal, onConversation, onChunk }) {
      async function request() {
        return fetchImpl(baseURL, {
          method: 'POST', credentials: 'same-origin', signal,
          headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream', Authorization: `Bearer ${getAccessToken()}` },
          body: JSON.stringify({
            content,
            ...(conversation ? { conversation } : {}),
            ...(!conversation && projectId ? { projectId } : {}),
          }),
        });
      }

      let response = await request();
      if (response.status === 401) {
        try {
          await refreshSession();
        } catch (error) {
          if (error.response?.status === 401) onExpired();
          throw error;
        }
        signal?.throwIfAborted();
        response = await request();
        if (response.status === 401) onExpired();
      }
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.message || 'Your message could not be sent. Please try again.');
      }
      if (!response.body || !response.headers.get('content-type')?.includes('text/event-stream')) {
        throw new Error('The reply could not be loaded. Please reload the conversation.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let receivedText = false;
      function consume(event) {
        const data = event.split(/\r?\n/).filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trimStart()).join('\n');
        if (!data || data === '[DONE]') return;
        const value = JSON.parse(data);
        if (value.error) throw new Error(typeof value.error === 'string' ? value.error : 'The reply was interrupted.');
        if (value.conversationId) onConversation({
          id: value.conversationId,
          title: value.title,
          projectId: value.projectId || null,
        });
        const chunk = textContent(value.chunk);
        if (chunk) { receivedText = true; onChunk(chunk); }
      }
      try {
        while (true) {
          const { done, value } = await reader.read();
          buffer += decoder.decode(value, { stream: !done });
          let boundary;
          while ((boundary = /\r?\n\r?\n/.exec(buffer))) {
            consume(buffer.slice(0, boundary.index));
            buffer = buffer.slice(boundary.index + boundary[0].length);
          }
          if (done) break;
        }
        if (buffer.trim()) consume(buffer);
        if (!receivedText) throw new Error('No reply was received. Reload the conversation before trying again.');
      } finally {
        await reader.cancel().catch(() => {});
        reader.releaseLock();
      }
    },
  };
}
