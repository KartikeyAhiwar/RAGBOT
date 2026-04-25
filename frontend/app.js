// ===== STATE =====
const state = {
  isLoading: false,
  hasMessages: false,
  activeConvId: null,
};

// ===== DOM REFS =====
const messagesContainer = document.getElementById('messagesContainer');
const messagesList      = document.getElementById('messagesList');
const welcomeScreen     = document.getElementById('welcomeScreen');
const messageInput      = document.getElementById('messageInput');
const sendBtn           = document.getElementById('sendBtn');
const newChatBtn        = document.getElementById('newChatBtn');
const topbarResetBtn    = document.getElementById('topbarResetBtn');
const sidebar           = document.getElementById('sidebar');
const sidebarToggle     = document.getElementById('sidebarToggle');
const topbarMenuBtn     = document.getElementById('topbarMenuBtn');
const toast             = document.getElementById('toast');
const conversationsList = document.getElementById('conversationsList');

// ===== UTILS =====

function showToast(message, duration = 2800) {
  toast.textContent = message;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), duration);
}

function scrollToBottom(smooth = true) {
  messagesContainer.scrollTo({
    top: messagesContainer.scrollHeight,
    behavior: smooth ? 'smooth' : 'instant',
  });
}

function autoResizeTextarea() {
  messageInput.style.height = 'auto';
  const maxHeight = 180;
  messageInput.style.height = Math.min(messageInput.scrollHeight, maxHeight) + 'px';
}

function setInputEnabled(enabled) {
  messageInput.disabled = !enabled;
  sendBtn.disabled = !enabled || messageInput.value.trim() === '';
  if (enabled) messageInput.focus();
}

function hideWelcome() {
  if (welcomeScreen.style.display !== 'none') {
    welcomeScreen.style.opacity = '0';
    welcomeScreen.style.transform = 'translateY(-10px)';
    welcomeScreen.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
    setTimeout(() => { welcomeScreen.style.display = 'none'; }, 300);
  }
}

function showWelcome() {
  welcomeScreen.style.display = '';
  welcomeScreen.style.opacity = '';
  welcomeScreen.style.transform = '';
  welcomeScreen.style.transition = '';
}

// ===== MESSAGE RENDERING =====

function createMessageRow(role, text) {
  const isUser = role === 'user';
  const row = document.createElement('div');
  row.className = `message-row ${isUser ? 'user-row' : 'bot-row'}`;

  const avatar = document.createElement('div');
  avatar.className = 'avatar';
  avatar.textContent = isUser ? 'U' : 'AI';

  const content = document.createElement('div');
  content.className = 'message-content';

  const sender = document.createElement('div');
  sender.className = 'message-sender';
  sender.textContent = isUser ? 'You' : 'RAGBOT';

  const bubble = document.createElement('div');
  bubble.className = `bubble ${isUser ? 'user-bubble' : 'bot-bubble'}`;
  bubble.textContent = text;

  content.appendChild(sender);
  content.appendChild(bubble);
  row.appendChild(avatar);
  row.appendChild(content);

  return row;
}

function appendMessage(role, text) {
  hideWelcome();
  state.hasMessages = true;
  const row = createMessageRow(role, text);
  messagesList.appendChild(row);
  scrollToBottom();
  return row;
}

function appendTypingIndicator() {
  hideWelcome();
  const row = document.createElement('div');
  row.className = 'message-row bot-row';
  row.id = 'typingIndicator';

  const avatar = document.createElement('div');
  avatar.className = 'avatar';
  avatar.textContent = 'AI';

  const content = document.createElement('div');
  content.className = 'message-content';

  const sender = document.createElement('div');
  sender.className = 'message-sender';
  sender.textContent = 'RAGBOT';

  const bubble = document.createElement('div');
  bubble.className = 'bubble bot-bubble typing-bubble';
  bubble.innerHTML = `
    <span class="typing-dot"></span>
    <span class="typing-dot"></span>
    <span class="typing-dot"></span>
  `;

  content.appendChild(sender);
  content.appendChild(bubble);
  row.appendChild(avatar);
  row.appendChild(content);

  messagesList.appendChild(row);
  scrollToBottom();
  return row;
}

function removeTypingIndicator() {
  const indicator = document.getElementById('typingIndicator');
  if (indicator) indicator.remove();
}

// ===== CONVERSATION LIST =====

async function loadConversationList() {
  try {
    const res = await fetch('/api/conversations');
    const convs = await res.json();
    renderConversationList(Array.isArray(convs) ? convs : []);
  } catch (e) {
    console.error('Failed to load conversations:', e);
  }
}

function renderConversationList(convs) {
  conversationsList.innerHTML = '';

  if (!convs.length) {
    const empty = document.createElement('p');
    empty.className = 'conv-empty';
    empty.textContent = 'No conversations yet';
    conversationsList.appendChild(empty);
    return;
  }

  convs.forEach(conv => {
    const item = document.createElement('div');
    item.className = 'conv-item' + (conv.id === state.activeConvId ? ' active' : '');
    item.dataset.id = conv.id;

    const title = document.createElement('span');
    title.className = 'conv-item-title';
    title.textContent = conv.title || 'New Chat';
    title.title = conv.title || 'New Chat';

    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'conv-item-delete';
    deleteBtn.innerHTML = '&times;';
    deleteBtn.title = 'Delete conversation';
    deleteBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await deleteConversation(conv.id);
    });

    item.appendChild(title);
    item.appendChild(deleteBtn);
    item.addEventListener('click', () => switchConversation(conv.id));

    conversationsList.appendChild(item);
  });
}

function setActiveSidebarItem(convId) {
  document.querySelectorAll('.conv-item').forEach(el => {
    el.classList.toggle('active', el.dataset.id === convId);
  });
}

async function switchConversation(convId) {
  if (convId === state.activeConvId) return;

  try {
    const res = await fetch(`/api/conversations/${convId}/load`, { method: 'POST' });
    if (!res.ok) return;
    const conv = await res.json();

    state.activeConvId = convId;
    messagesList.innerHTML = '';
    state.hasMessages = false;

    const messages = conv.messages || [];
    if (messages.length) {
      hideWelcome();
      state.hasMessages = true;
      messages.forEach(m => messagesList.appendChild(createMessageRow(m.role, m.content)));
      scrollToBottom(false);
    } else {
      showWelcome();
    }

    setActiveSidebarItem(convId);
    messageInput.focus();
  } catch (e) {
    console.error('Failed to switch conversation:', e);
  }
}

async function deleteConversation(convId) {
  try {
    await fetch(`/api/conversations/${convId}`, { method: 'DELETE' });
  } catch (e) {
    console.error('Failed to delete:', e);
  }

  if (state.activeConvId === convId) {
    state.activeConvId = null;
    messagesList.innerHTML = '';
    state.hasMessages = false;
    showWelcome();
  }

  await loadConversationList();
  showToast('🗑️ Conversation deleted');
}

// ===== SEND MESSAGE =====

async function sendMessage(text) {
  if (state.isLoading || !text.trim()) return;

  state.isLoading = true;
  setInputEnabled(false);

  appendMessage('user', text);
  messageInput.value = '';
  autoResizeTextarea();
  sendBtn.disabled = true;

  appendTypingIndicator();

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: text }),
    });

    const data = await res.json();
    removeTypingIndicator();

    if (!res.ok || data.error) {
      appendMessage('bot', `⚠️ Error: ${data.error || 'Something went wrong.'}`);
    } else {
      appendMessage('bot', data.reply);
      // Track active conversation and refresh sidebar (title updates after first message)
      if (data.conv_id) {
        state.activeConvId = data.conv_id;
      }
      loadConversationList();
    }
  } catch (err) {
    removeTypingIndicator();
    appendMessage('bot', '⚠️ Network error: Could not connect to the server. Make sure the server is running.');
    console.error('Fetch error:', err);
  } finally {
    state.isLoading = false;
    setInputEnabled(true);
  }
}

// ===== NEW CONVERSATION =====

async function startNewConversation() {
  try {
    const res = await fetch('/api/conversations/new', { method: 'POST' });
    const conv = await res.json();
    state.activeConvId = conv.id;
  } catch (e) {
    state.activeConvId = null;
    console.warn('Could not create new conversation:', e);
  }

  messagesList.innerHTML = '';
  state.hasMessages = false;
  showWelcome();

  await loadConversationList();
  showToast('✨ New conversation started');
  messageInput.focus();
}

// ===== SUGGESTION CARDS =====

document.querySelectorAll('.suggestion-card').forEach(card => {
  card.addEventListener('click', () => {
    const prompt = card.dataset.prompt;
    if (prompt) {
      messageInput.value = prompt;
      autoResizeTextarea();
      sendBtn.disabled = false;
      sendMessage(prompt);
    }
  });
});

// ===== SIDEBAR TOGGLE =====

sidebarToggle.addEventListener('click', () => {
  sidebar.classList.toggle('collapsed');
});

topbarMenuBtn.addEventListener('click', () => {
  sidebar.classList.toggle('open');
});

// Close sidebar on backdrop click (mobile)
document.addEventListener('click', (e) => {
  if (window.innerWidth <= 700 &&
      sidebar.classList.contains('open') &&
      !sidebar.contains(e.target) &&
      e.target !== topbarMenuBtn) {
    sidebar.classList.remove('open');
  }
});

// ===== EVENT LISTENERS =====

sendBtn.addEventListener('click', () => {
  sendMessage(messageInput.value.trim());
});

messageInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    if (!sendBtn.disabled) sendMessage(messageInput.value.trim());
  }
});

messageInput.addEventListener('input', () => {
  autoResizeTextarea();
  sendBtn.disabled = state.isLoading || messageInput.value.trim() === '';
});

newChatBtn.addEventListener('click', startNewConversation);
topbarResetBtn.addEventListener('click', startNewConversation);

// ===== INIT =====
messageInput.focus();
loadConversationList();
