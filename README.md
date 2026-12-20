# Huddle

A fast, private, real-time chat app that works right in your browser—no sign-up, no passwords, and no permanent message history. Just pick a name and start chatting.

---

## What You Can Do

- **Join in Seconds**: Enter a unique display name (or hit the dice button for a random one) to jump straight in. Your last nickname is remembered locally, and the join screen shows how many people are currently online. When someone leaves, their name becomes available again.
- **1-on-1 Private Chats**: Click anyone in the sidebar to start a direct conversation.
- **Group Chat (`Everyone`)**: As soon as **3 or more** people are online, the **Everyone** room unlocks automatically—complete with sender avatars and live join/leave pills.
- **Reactions, Replies, Edit & Delete**:
  - **Quick Emoji Reactions**: React to any message or file with one tap (`👍`, `❤️`, `😂`, `😮`, `🔥`, `🎉`) and hover a pill to see who reacted.
  - **Quoted Replies**: Reply to any text or file message, then click the quote to jump back to and highlight the original.
  - **Edit & Delete (Unsend)**: Edit or delete your own messages anytime during your session (press `↑` in an empty composer to edit your last message; the server only keeps ephemeral ownership metadata for the latest 5,000 messages—never the message text).
- **Rich Text Formatting**: Write `**bold**`, `*italic*`, `~~strikethrough~~`, inline `` `code` ``, fenced ` ```code blocks``` ` with a copy button, smart auto-linked URLs, and jumbo 1–3 emoji-only messages.
- **Delivery & Read Ticks (1-on-1)**:
  - **1 tick** — Sent
  - **2 grey ticks** — Delivered to their screen
  - **2 green ticks** — Opened and read
- **Direct File Sharing (Up to 10 MB per file)**: Send photos, PDFs, or other files directly peer-to-peer in a 1-on-1 chat—nothing is stored on a server.
  - Drag and drop up to **5 files** at once, paste a screenshot with `Ctrl+V`, or click the **paperclip** button.
  - The receiver can **Accept** or **Decline** before transfer starts.
  - Both sides see live progress, transfer speed, **ETA**, inline image previews, a **click-to-zoom lightbox**, and SHA-256 verification.
- **Search Everywhere**:
  - Press `/` to filter people by name or ID in the sidebar (with activity sorting, typing dots, and `Draft:` previews).
  - Press `Ctrl+F` (or click the search icon) to find and jump between matches inside any conversation.
- **Mobile-Ready Gestures & UI**:
  - **Swipe right** on any message or file card to reply (WhatsApp-style, with haptic feedback where supported).
  - **Tap** any message to open the quick reaction & action drawer.
  - Full safe-area inset support, no iOS input auto-zoom, and virtual-keyboard-aware viewport resizing.
- **Copy Messages or Full Chats**: Copy any message (or code block) with one click, or click **Copy chat** in the header to copy the full transcript.
- **Light/Dark Mode & Sound Alerts**: Respects your system theme with zero flash on load (and syncs across tabs), plus a muteable Web Audio notification chime and subtle toast notifications.
- **Safe Departed Chats**: If someone leaves while you're chatting, your conversation stays readable (and received files stay downloadable) until you confirm deleting it.

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `/` | Focus participant search |
| `Ctrl+F` / `Cmd+F` | Find messages inside the active chat |
| `↑` *(empty composer)* | Edit your last text message |
| `Ctrl+V` *(with image)* | Send pasted screenshot peer-to-peer (1-on-1) |
| `Enter` / `Shift+Enter` | Send message / add a new line |
| `Esc` | Cancel reply/edit, close search/lightbox, or go back |

---

## How to Run It on Your Computer

1. Make sure [Node.js](https://nodejs.org/) is installed.
2. Open a terminal in this folder and install everything:
   ```bash
   npm run install:all
   ```
   *(On Windows PowerShell, use `npm.cmd run install:all` if `npm` is blocked.)*
3. Start the app:
   ```bash
   npm run dev
   ```
4. Open **http://localhost:5173** in two or more browser tabs to try chatting, reacting, replying, and sharing files.
