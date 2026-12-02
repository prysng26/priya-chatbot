const chatBox = document.querySelector(".chat-box");
const messageInput = document.querySelector(".chat-input input");
const sendButton = document.querySelector(".chat-input button");
let currentSessionId = null;

// Get Django's CSRF security token
const csrfToken = document.querySelector(
    '[name=csrfmiddlewaretoken]'
).value;


// Send message when button is clicked
sendButton.addEventListener("click", sendMessage);


// Send message when Enter is pressed
messageInput.addEventListener("keydown", function(event) {
    if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    sendMessage();
}
});


// Function to display messages
function addMessage(message, className) {
    const messageDiv = document.createElement("div");
    messageDiv.classList.add(className);

    if (className === "bot-message") {
        messageDiv.innerHTML = DOMPurify.sanitize(
            marked.parse(message)
        );

        // Find all code blocks in the bot's answer
        const codeBlocks = messageDiv.querySelectorAll("pre");

        codeBlocks.forEach((pre) => {
            const copyButton = document.createElement("button");
            copyButton.classList.add("code-copy-button");
            copyButton.textContent = "Copy";

            copyButton.addEventListener("click", async () => {
                const code = pre.querySelector("code");
                const codeText = code ? code.innerText : pre.innerText;

                try {
                    await navigator.clipboard.writeText(codeText);
                    copyButton.textContent = "Copied!";
                } catch (error) {
                    copyButton.textContent = "Copy failed";
                }
            });

            pre.insertAdjacentElement("afterend", copyButton);
        });

    } else {
        messageDiv.textContent = message;
    }

    chatBox.appendChild(messageDiv);
    chatBox.scrollTop = chatBox.scrollHeight;
}

// Main function to send messages
async function sendMessage() {

    const message = messageInput.value.trim();

    // Don't send an empty message
    if (message === "") {
        return;
    }

    // Display user's message
    addMessage(message, "user-message");

    // Clear input field
    messageInput.value = "";

    // Prevent multiple requests while waiting
    sendButton.disabled = true;
    messageInput.disabled = true;

    const typingIndicator = document.createElement("div");
    typingIndicator.classList.add("typing-indicator");
    typingIndicator.textContent = "Priya Bot is typing...";
    chatBox.appendChild(typingIndicator);
    chatBox.scrollTop = chatBox.scrollHeight;

    try {

        // Send message to Django
        const response = await fetch("/api/chat/", {
            method: "POST",

            headers: {
                "Content-Type": "application/json",
                "X-CSRFToken": csrfToken
            },

           body: JSON.stringify({
                message: message,
               session_id: currentSessionId
           })
        });

        // Check for server errors
        if (!response.ok) {
            throw new Error("Server error: " + response.status);
        }

        // Convert response into JavaScript data
        const data = await response.json();
        currentSessionId = data.session_id;

        // Display Claude's response
        addMessage(data.reply, "bot-message");
        loadChatHistory();

    }

    catch (error) {

        console.error("Chat error:", error);

        addMessage(
            "Sorry, something went wrong. Please try again.",
            "bot-message"
        );

    }

    finally {

        // Enable input and button again
        typingIndicator.remove();
        sendButton.disabled = false;
        messageInput.disabled = false;
        messageInput.focus();
        

    }
}

async function loadChatHistory() {
    const response = await fetch("/api/history/");
    const data = await response.json();

    const historyDiv = document.querySelector("#chat-history");

    // Clear the old history
    historyDiv.innerHTML = "";

    // Display each saved conversation
    data.history.forEach((session) => {
    const button = document.createElement("button");

    button.textContent = session.title;
    button.classList.add("history-button");

    button.addEventListener("click", () => {
        openChat(session.id);
    });

    const deleteButton = document.createElement("button");

    deleteButton.textContent = "Delete";
    deleteButton.classList.add("delete-button");

    deleteButton.addEventListener("click", (event) => {
        event.stopPropagation();
        deleteChat(session.id);
    });

    const historyItem = document.createElement("div");
    historyItem.classList.add("history-item");

    historyItem.appendChild(button);
    historyItem.appendChild(deleteButton);

    historyDiv.appendChild(historyItem);
});
}
loadChatHistory();

async function openChat(sessionId) {
    const response = await fetch(`/api/history/${sessionId}/`);
    const data = await response.json();

    // Remember which conversation is open
    currentSessionId = sessionId;

    // Clear the previous conversation
    chatBox.innerHTML = "";

    // Display all messages
    data.messages.forEach((message) => {
        const className = message.role === "user"
            ? "user-message"
            : "bot-message";

        addMessage(message.content, className);
    });
}

const newChatButton = document.querySelector("#new-chat-btn");

newChatButton.addEventListener("click", () => {
    // Forget the currently selected session
    currentSessionId = null;

    // Clear the messages from the screen
    chatBox.innerHTML = "";

    // Show the welcome message
    addMessage(
        "Hello! I am Priya Bot. How can I help you today?",
        "bot-message"
    );
});

async function deleteChat(sessionId) {
    const confirmDelete = confirm(
        "Are you sure you want to delete this conversation?"
    );

    if (!confirmDelete) {
        return;
    }

    try {
        const response = await fetch(
            `/api/history/${sessionId}/delete/`,
            {
                method: "POST",
                headers: {
                    "X-CSRFToken": csrfToken
                }
            }
        );

        if (!response.ok) {
            throw new Error("Could not delete conversation");
        }

        // If the deleted conversation is currently open
        if (currentSessionId === sessionId) {
            currentSessionId = null;
            chatBox.innerHTML = "";

            addMessage(
                "Hello! I am Priya Bot. How can I help you today?",
                "bot-message"
            );
        }

        // Refresh the sidebar
        loadChatHistory();

    } catch (error) {
        console.error("Delete error:", error);
        alert("Could not delete conversation. Please try again.");
    }
}