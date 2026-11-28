
const chat = document.getElementById("chat");
const messageInput = document.getElementById("message");

function sendMessage() {
  const text = messageInput.value.trim();

  if (text === "") return;

  // Remove welcome screen
  const welcome = document.querySelector(".welcome");

  if (welcome) {
    welcome.remove();
  }

  // Create user message
  const message = document.createElement("div");

  message.className = "message";
  message.textContent = text;

  chat.appendChild(message);

  // Clear input
  messageInput.value = "";

  // Scroll to bottom
  chat.scrollTop = chat.scrollHeight;
}

// Press Enter to send
messageInput.addEventListener("keydown", function(event) {
  if (event.key === "Enter") {
    event.preventDefault();
    sendMessage();
  }
});

console.log("SIYUU AI successfully loaded!");
