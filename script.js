const UNLIMITED_MODE = true;
const DAILY_LIMIT = Infinity;

const authScreen = document.getElementById("authScreen");
const appShell = document.getElementById("appShell");
const loginForm = document.getElementById("loginForm");
const loginName = document.getElementById("loginName");
const loginEmail = document.getElementById("loginEmail");
const guestBtn = document.getElementById("guestBtn");
const logoutBtn = document.getElementById("logoutBtn");

const sidebar = document.getElementById("sidebar");
const backdrop = document.getElementById("backdrop");
const menuBtn = document.getElementById("menuBtn");
const closeSidebarBtn = document.getElementById("closeSidebarBtn");
const newChatBtn = document.getElementById("newChatBtn");
const historyList = document.getElementById("historyList");

const userLabel = document.getElementById("userLabel");
const welcomeHeading = document.getElementById("welcomeHeading");
const limitText = document.getElementById("limitText");
const limitFill = document.getElementById("limitFill");
const headerLimitBadge = document.getElementById("headerLimitBadge");

const chat = document.getElementById("chat");
const welcomeView = document.getElementById("welcomeView");
const chatForm = document.getElementById("chatForm");
const messageInput = document.getElementById("message");
const sendBtn = document.getElementById("sendBtn");

let currentUser = null;
let sessions = [];
let activeSessionId = null;
let isSending = false;

function getStorageKey(suffix) {
  const userKey = currentUser ? encodeURIComponent(currentUser.id) : "guest";
  return `siyuu_ai_${userKey}_${suffix}`;
}

function getUsageCount() {
  const raw = localStorage.getItem(getStorageKey("total_usage"));
  return Number(raw) || 0;
}

function incrementUsageCount() {
  const nextCount = getUsageCount() + 1;
  localStorage.setItem(getStorageKey("total_usage"), String(nextCount));
  updateLimitUI();
}

function updateLimitUI() {
  const used = getUsageCount();
  if (UNLIMITED_MODE || !Number.isFinite(DAILY_LIMIT)) {
    limitText.textContent = `${used} sent • Unlimited`;
    limitFill.style.width = "100%";
    headerLimitBadge.textContent = "Unlimited";
  }
}

function saveSessions() {
  localStorage.setItem(getStorageKey("sessions"), JSON.stringify(sessions));
}

function createNewSession() {
  const id = `chat_${Date.now()}`;
  const newSession = {
    id,
    title: "New Chat",
    messages: []
  };
  sessions.unshift(newSession);
  activeSessionId = id;
  saveSessions();
  renderHistory();
  renderActiveChat();
}

function loadUserData() {
  const rawSessions = localStorage.getItem(getStorageKey("sessions"));
  sessions = [];
  if (rawSessions) {
    try {
      sessions = JSON.parse(rawSessions) || [];
    } catch {
      sessions = [];
    }
  }

  if (sessions.length === 0) {
    createNewSession();
  } else {
    activeSessionId = sessions[0].id;
    renderHistory();
    renderActiveChat();
  }
  updateLimitUI();
}

function setUser(user) {
  currentUser = user;
  localStorage.setItem("siyuu_ai_current_user", JSON.stringify(user));

  authScreen.classList.add("hidden");
  appShell.classList.remove("hidden");

  userLabel.textContent = user.name;
  welcomeHeading.textContent = `Hello, ${user.name}!`;

  loadUserData();
}

function logout() {
  localStorage.removeItem("siyuu_ai_current_user");
  currentUser = null;
  appShell.classList.add("hidden");
  authScreen.classList.remove("hidden");
}

function openSidebar() {
  sidebar.classList.add("open");
  backdrop.classList.remove("hidden");
}

function closeSidebar() {
  sidebar.classList.remove("open");
  backdrop.classList.add("hidden");
}

function getActiveSession() {
  return sessions.find((s) => s.id === activeSessionId) || sessions[0];
}

function renderHistory() {
  historyList.innerHTML = "";
  sessions.forEach((session) => {
    const item = document.createElement("div");
    item.className = `history-item ${session.id === activeSessionId ? "active" : ""}`;

    const label = document.createElement("span");
    label.textContent = session.title || "New Chat";
    label.addEventListener("click", () => {
      activeSessionId = session.id;
      renderHistory();
      renderActiveChat();
      closeSidebar();
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "del-chat";
    delBtn.textContent = "🗑";
    delBtn.title = "Delete chat";
    delBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      sessions = sessions.filter((s) => s.id !== session.id);
      if (sessions.length === 0) {
        createNewSession();
      } else {
        if (activeSessionId === session.id) {
          activeSessionId = sessions[0].id;
        }
        saveSessions();
        renderHistory();
        renderActiveChat();
      }
    });

    item.appendChild(label);
    item.appendChild(delBtn);
    historyList.appendChild(item);
  });
}

function appendMessageElement(text, role) {
  const el = document.createElement("div");
  el.className = `message ${role === "user" ? "user-message" : "ai-message"}`;
  el.textContent = text;
  chat.appendChild(el);
  chat.scrollTop = chat.scrollHeight;
  return el;
}

function renderActiveChat() {
  const session = getActiveSession();
  chat.innerHTML = "";

  if (!session || session.messages.length === 0) {
    chat.appendChild(welcomeView);
    welcomeView.classList.remove("hidden");
    return;
  }

  welcomeView.classList.add("hidden");
  session.messages.forEach((msg) => {
    appendMessageElement(msg.text, msg.role);
  });
}

async function sendPrompt(text) {
  if (!text || isSending) return;

  const session = getActiveSession();
  if (!session) return;

  welcomeView.classList.add("hidden");
  if (welcomeView.parentNode !== chat) {
    chat.prepend(welcomeView);
  }

  if (session.messages.length === 0) {
    session.title = text.slice(0, 28) + (text.length > 28 ? "..." : "");
  }

  session.messages.push({ role: "user", text });
  saveSessions();
  renderHistory();
  appendMessageElement(text, "user");

  messageInput.value = "";
  messageInput.style.height = "auto";

  const thinkingEl = appendMessageElement("SIYUU'S AI is thinking...", "ai");
  isSending = true;
  sendBtn.disabled = true;

  try {
    const historyPayload = session.messages.slice(-10);

    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: text,
        history: historyPayload
      })
    });

    const data = await response.json();

    if (!response.ok) {
      thinkingEl.textContent = data.error || "Something went wrong while contacting SIYUU'S AI.";
      return;
    }

    const replyText = data.reply || "No response received.";
    thinkingEl.textContent = replyText;

    session.messages.push({ role: "ai", text: replyText });
    saveSessions();
    incrementUsageCount();
  } catch {
    thinkingEl.textContent = "Network error: please check your connection and try again.";
  } finally {
    isSending = false;
    sendBtn.disabled = false;
    chat.scrollTop = chat.scrollHeight;
  }
}

loginForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const name = loginName.value.trim();
  const email = loginEmail.value.trim().toLowerCase();
  if (!name || !email) return;
  setUser({ id: email, name, email });
});

guestBtn.addEventListener("click", () => {
  setUser({ id: "guest_user", name: "Guest", email: "" });
});

logoutBtn.addEventListener("click", () => {
  closeSidebar();
  logout();
});

menuBtn.addEventListener("click", openSidebar);
closeSidebarBtn.addEventListener("click", closeSidebar);
backdrop.addEventListener("click", closeSidebar);
newChatBtn.addEventListener("click", () => {
  createNewSession();
  closeSidebar();
});

document.querySelectorAll(".quick-card").forEach((card) => {
  card.addEventListener("click", () => {
    const prompt = card.getAttribute("data-prompt");
    if (prompt) sendPrompt(prompt);
  });
});

chatForm.addEventListener("submit", (e) => {
  e.preventDefault();
  sendPrompt(messageInput.value.trim());
});

messageInput.addEventListener("input", () => {
  messageInput.style.height = "auto";
  messageInput.style.height = `${Math.min(messageInput.scrollHeight, 120)}px`;
});

messageInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    sendPrompt(messageInput.value.trim());
  }
});

const savedUser = localStorage.getItem("siyuu_ai_current_user");
if (savedUser) {
  try {
    setUser(JSON.parse(savedUser));
  } catch {
    authScreen.classList.remove("hidden");
  }
                              }
