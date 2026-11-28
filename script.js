const STORAGE_KEYS = {
  USER: "siyuu_ai_user_v3",
  CHATS: "siyuu_ai_chats_v3",
  ACTIVE_CHAT: "siyuu_ai_active_chat_v3"
};

const loginScreen = document.getElementById("loginScreen");
const appShell = document.getElementById("appShell");
const gmailLoginForm = document.getElementById("gmailLoginForm");
const loginNameInput = document.getElementById("loginNameInput");
const loginEmailInput = document.getElementById("loginEmailInput");
const quickGuestBtn = document.getElementById("quickGuestBtn");
const logoutBtn = document.getElementById("logoutBtn");

const sidebar = document.getElementById("historySidebar");
const toggleSidebarBtn = document.getElementById("toggleSidebarBtn");
const newChatBtn = document.getElementById("newChatBtn");
const clearAllHistoryBtn = document.getElementById("clearAllHistoryBtn");
const userBadge = document.getElementById("userBadge");
const historyList = document.getElementById("historyList");

const welcomeView = document.getElementById("welcomeView");
const chatThreadView = document.getElementById("chatThreadView");
const chatForm = document.getElementById("chatForm");
const messageInput = document.getElementById("messageInput");
const sendBtn = document.getElementById("sendBtn");

const imageInput = document.getElementById("imageInput");
const imagePreviewBar = document.getElementById("imagePreviewBar");
const previewThumb = document.getElementById("previewThumb");
const previewFileName = document.getElementById("previewFileName");
const removeImageBtn = document.getElementById("removeImageBtn");
const imageEditModeCheckbox = document.getElementById("imageEditModeCheckbox");

let currentUser = null;
let chats = [];
let activeChatId = null;
let pendingImage = null;

function loadState() {
  try {
    currentUser = JSON.parse(localStorage.getItem(STORAGE_KEYS.USER) || "null");
    chats = JSON.parse(localStorage.getItem(STORAGE_KEYS.CHATS) || "[]");
    activeChatId = localStorage.getItem(STORAGE_KEYS.ACTIVE_CHAT) || null;
  } catch {
    currentUser = null;
    chats = [];
    activeChatId = null;
  }
}

function saveChats() {
  try {
    localStorage.setItem(STORAGE_KEYS.CHATS, JSON.stringify(chats));
    if (activeChatId) {
      localStorage.setItem(STORAGE_KEYS.ACTIVE_CHAT, activeChatId);
    } else {
      localStorage.removeItem(STORAGE_KEYS.ACTIVE_CHAT);
    }
  } catch {
    // বড় ইমেজের কারণে localStorage ফুল হলে ইমেজ ছাড়া সেভ করার চেষ্টা করবে
    const lightweightChats = chats.map((c) => ({
      ...c,
      messages: c.messages.map((m) => ({ role: m.role, text: m.text }))
    }));
    localStorage.setItem(STORAGE_KEYS.CHATS, JSON.stringify(lightweightChats));
  }
}

async function sendLoginNotification(user) {
  try {
    await fetch("/api/notify-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: user.name,
        email: user.email,
        provider: user.provider,
        timestamp: new Date().toISOString()
      })
    });
  } catch {}
}

async function handleLogin(name, email, provider) {
  currentUser = { name, email, provider };
  localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(currentUser));
  await sendLoginNotification(currentUser);
  showApp();
}

function showApp() {
  loginScreen.classList.remove("active");
  loginScreen.classList.add("hidden");
  appShell.classList.remove("hidden");
  userBadge.textContent = `${currentUser.name} (${currentUser.email})`;
  renderHistoryList();

  const savedChat = chats.find((c) => c.id === activeChatId);
  if (savedChat && savedChat.messages.length > 0) {
    openExistingChat(savedChat.id);
  } else {
    showWelcomeScreen();
  }
}

function showWelcomeScreen() {
  activeChatId = null;
  saveChats();
  welcomeView.classList.remove("hidden");
  chatThreadView.classList.add("hidden");
  chatThreadView.innerHTML = "";
  renderHistoryList();
}

function openNewChatPage() {
  const newId = "chat_" + Date.now();
  const newChat = {
    id: newId,
    title: "নতুন চ্যাট",
    messages: [],
    createdAt: Date.now()
  };
  chats.unshift(newChat);
  activeChatId = newId;
  saveChats();
  renderHistoryList();

  welcomeView.classList.add("hidden");
  chatThreadView.classList.remove("hidden");
  chatThreadView.innerHTML = "";
}

function openExistingChat(chatId) {
  const found = chats.find((c) => c.id === chatId);
  if (!found) return;
  activeChatId = found.id;
  saveChats();
  welcomeView.classList.add("hidden");
  chatThreadView.classList.remove("hidden");
  renderHistoryList();
  renderMessages(found.messages);
  if (window.innerWidth <= 768) {
    sidebar.classList.remove("open");
  }
}

function deleteChatById(chatId) {
  chats = chats.filter((c) => c.id !== chatId);
  if (activeChatId === chatId) {
    activeChatId = null;
    saveChats();
    showWelcomeScreen();
  } else {
    saveChats();
    renderHistoryList();
  }
}

function renderHistoryList() {
  historyList.innerHTML = "";
  if (chats.length === 0) {
    const empty = document.createElement("li");
    empty.className = "history-item";
    empty.textContent = "এখনো কোনো চ্যাট হিস্ট্রি নেই";
    historyList.appendChild(empty);
    return;
  }

  chats.forEach((chat) => {
    const row = document.createElement("li");
    row.className = "history-item-row";

    const titleBtn = document.createElement("div");
    titleBtn.className = `history-item ${chat.id === activeChatId ? "active" : ""}`;
    titleBtn.textContent = chat.title || "নতুন চ্যাট";
    titleBtn.addEventListener("click", () => openExistingChat(chat.id));

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "history-del-btn";
    delBtn.title = "ডিলিট করুন";
    delBtn.textContent = "🗑️";
    delBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      deleteChatById(chat.id);
    });

    row.appendChild(titleBtn);
    row.appendChild(delBtn);
    historyList.appendChild(row);
  });
}

function formatRichText(text) {
  const escaped = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  return escaped
    .replace(/\[click\]\((https?:\/\/[^\s)]+)\)/gi, '<a class="click-link" href="$1" target="_blank" rel="noopener noreferrer">(click)</a>')
    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
    .replace(/\n/g, "<br>");
}

function renderMessages(messages) {
  chatThreadView.innerHTML = "";
  (messages || []).forEach((m) => {
    if (!m || (!m.text && !m.imageDataUrl)) return;
    const row = document.createElement("div");
    row.className = `msg-row ${m.role}`;

    if (m.imageDataUrl) {
      const img = document.createElement("img");
      img.src = m.imageDataUrl;
      img.className = "msg-image";
      row.appendChild(img);
    }

    const bubble = document.createElement("div");
    bubble.className = "msg-bubble";
    bubble.innerHTML = formatRichText(m.text || "");
    row.appendChild(bubble);

    chatThreadView.appendChild(row);
  });
  chatThreadView.scrollTop = chatThreadView.scrollHeight;
}

gmailLoginForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const name = loginNameInput.value.trim();
  const email = loginEmailInput.value.trim();
  if (!name || !email) return;
  handleLogin(name, email, "Gmail");
});

quickGuestBtn.addEventListener("click", () => {
  handleLogin("Guest User", "guest@gmail.com", "Quick Gmail");
});

logoutBtn.addEventListener("click", () => {
  localStorage.removeItem(STORAGE_KEYS.USER);
  currentUser = null;
  appShell.classList.add("hidden");
  loginScreen.classList.remove("hidden");
  loginScreen.classList.add("active");
});

toggleSidebarBtn.addEventListener("click", () => {
  sidebar.classList.toggle("open");
});

newChatBtn.addEventListener("click", () => {
  openNewChatPage();
});

clearAllHistoryBtn?.addEventListener("click", () => {
  chats = [];
  activeChatId = null;
  saveChats();
  showWelcomeScreen();
});

document.querySelectorAll(".chip-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    messageInput.value = btn.dataset.prompt || "";
    if (btn.dataset.mode === "image-edit") {
      imageInput.click();
    } else {
      chatForm.requestSubmit();
    }
  });
});

imageInput.addEventListener("change", () => {
  const file = imageInput.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const dataUrl = String(reader.result || "");
    const base64 = dataUrl.split(",")[1] || "";
    pendingImage = {
      base64,
      mimeType: file.type || "image/png",
      dataUrl,
      name: file.name
    };
    previewThumb.src = dataUrl;
    previewFileName.textContent = file.name;
    imagePreviewBar.classList.remove("hidden");
  };
  reader.readAsDataURL(file);
});

removeImageBtn.addEventListener("click", () => {
  pendingImage = null;
  imageInput.value = "";
  imagePreviewBar.classList.add("hidden");
});

chatForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = messageInput.value.trim();
  if (!text && !pendingImage) return;

  if (!activeChatId) {
    openNewChatPage();
  }

  const chatObj = chats.find((c) => c.id === activeChatId);
  if (!chatObj) return;

  const attachedImg = pendingImage;
  const isImageEdit = Boolean(attachedImg && imageEditModeCheckbox.checked);

  if (chatObj.messages.length === 0) {
    chatObj.title = (text || attachedImg?.name || "নতুন চ্যাট").slice(0, 32);
  }

  chatObj.messages.push({
    role: "user",
    text: text || "[ছবি পাঠানো হয়েছে]",
    imageDataUrl: attachedImg?.dataUrl || null
  });

  messageInput.value = "";
  pendingImage = null;
  imageInput.value = "";
  imagePreviewBar.classList.add("hidden");

  saveChats();
  renderHistoryList();
  renderMessages(chatObj.messages);

  const typingRow = document.createElement("div");
  typingRow.className = "msg-row assistant";
  typingRow.innerHTML = `<div class="msg-bubble">🤔thinking...</div>`;
  chatThreadView.appendChild(typingRow);
  chatThreadView.scrollTop = chatThreadView.scrollHeight;

  sendBtn.disabled = true;

  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: text,
        history: chatObj.messages.slice(-5, -1),
        imageBase64: attachedImg?.base64 || null,
        imageMimeType: attachedImg?.mimeType || "image/png",
        mode: isImageEdit ? "image-edit" : "chat"
      })
    });

    const data = await res.json();
    typingRow.remove();

    if (!res.ok) {
      chatObj.messages.push({
        role: "assistant",
        text: `⚠️ Error: ${data?.error || "Request failed"}`
      });
    } else {
      const editedUrl = data?.editedImageBase64
        ? `data:${data.editedMimeType || "image/png"};base64,${data.editedImageBase64}`
        : null;

      chatObj.messages.push({
        role: "assistant",
        text: data?.reply || "No response",
        imageDataUrl: editedUrl
      });
    }
  } catch (err) {
    typingRow.remove();
    chatObj.messages.push({
      role: "assistant",
      text: `⚠️ Network error: ${err?.message || "Failed to connect"}`
    });
  } finally {
    sendBtn.disabled = false;
    saveChats();
    renderHistoryList();
    renderMessages(chatObj.messages);
  }
});

loadState();
if (currentUser) {
  showApp();
      }
