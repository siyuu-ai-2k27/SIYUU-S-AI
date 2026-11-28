const chat = document.getElementById("chat");
const messageInput = document.getElementById("message");

function appendMessage(text, className) {
  const message = document.createElement("div");
  message.className = className;
  message.textContent = text;
  chat.appendChild(message);
  chat.scrollTop = chat.scrollHeight;
  return message;
}

async function sendMessage() {
  const text = messageInput.value.trim();

  if (text === "") return;

  // Remove welcome screen
  const welcome = document.querySelector(".welcome");
  if (welcome) {
    welcome.remove();
  }

  // Create user message
  appendMessage(text, "message user-message");

  // Clear input
  messageInput.value = "";

  // Show temporary thinking indicator
  const thinkingMsg = appendMessage("Thinking...", "message ai-message");

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ message: text })
    });

    const data = await response.json();

    if (!response.ok) {
      thinkingMsg.textContent = data.error || "Something went wrong.";
      return;
    }

    thinkingMsg.textContent = data.reply || "No reply received.";
  } catch (error) {
    thinkingMsg.textContent = "Network error: could not reach AI server.";
  } finally {
    chat.scrollTop = chat.scrollHeight;
  }
}

// Press Enter to send
messageInput.addEventListener("keydown", function(event) {
  if (event.key === "Enter") {
    event.preventDefault();
    sendMessage();
  }
});

console.log("SIYUU AI successfully loaded!");
