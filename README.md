# Huddle

A fast, private, real-time chat app that works right in your browser—no sign-up, no passwords, and no permanent message history. Just pick a name and start chatting.

---

## What You Can Do

- **Join in Seconds**: Enter a unique display name (or hit the dice button for a random one) to jump straight in. Your last nickname is remembered locally, and the join screen shows how many people are currently online. When someone leaves, their name becomes available again.
- **1-on-1 Private Chats**: Click anyone in the sidebar to start a direct conversation.
- **Group Chat (`Everyone`)**: As soon as **3 or more** people are online, the **Everyone** room unlocks automatically—complete with sender avatars and live join/leave pills.
- **Online / Away Presence**: Participants show a green dot while active and automatically switch to an amber **Away** indicator after 2 minutes idle (or 15 seconds with the tab hidden).
- **Reactions, Replies, Edit & Delete**:
  - **Quick Emoji Reactions**: React to any message or file with one tap (`👍`, `❤️`, `😂`, `😮`, `🔥`, `🎉`) and hover a pill to see who reacted.
  - **Quoted Replies**: Reply to any text or file message, then click the quote to jump back to and highlight the original.
  - **Edit & Delete (Unsend)**: Edit or delete your own messages anytime during your session with a two-step inline **`Delete?`** confirmation (press `↑` in an empty composer to edit your last message; the server only keeps ephemeral ownership metadata for the latest 5,000 messages—never the message text).
- **Rich Text Formatting & Toolbar**: Write `**bold**`, `*italic*`, `~~strikethrough~~`, inline `` `code` ``, fenced ` ```code blocks``` ` with a copy button, smart auto-linked URLs, and jumbo 1–3 emoji-only messages. Tap the **`Aa`** button in the composer for a quick formatting toolbar.
- **Live Link Preview Cards**: Messages containing links automatically display compact preview cards (title, description, domain, and thumbnail) fetched through an SSRF-hardened server endpoint with caching.
- **Delivery, Read Ticks & Unread Divider (1-on-1)**:
  - **1 tick** — Sent
  - **2 grey ticks** — Delivered to their screen
  - **2 green ticks** — Opened and read
  - Opening a chat with unread messages shows a **`New messages`** hairline right where you left off.
- **Direct File Sharing (Up to 10 MB per file)**: Send photos, PDFs, or other files directly peer-to-peer in a 1-on-1 chat—nothing is stored on a server.
  - Drag and drop up to **5 files** at once, paste a screenshot with `Ctrl+V`, or click the **paperclip** button.
  - The receiver can **Accept** or **Decline** before transfer starts.
  - Both sides see live progress, transfer speed, **ETA**, inline image previews, a **click-to-zoom lightbox**, and SHA-256 verification.
- **P2P Voice Notes**: Tap the **mic** button in an empty 1-on-1 composer to record up to **60 seconds** with a live waveform. Voice notes transfer directly peer-to-peer and play inline with a scrubbable waveform bar, duration readout, **`1x / 1.5x / 2x`** speed toggle, and download option.
- **1-on-1 Audio & Video Calls (Direct P2P)**: Tap the **phone** or **video** button in any online 1-on-1 chat header to call directly—zero audio or video bytes touch the server.
  - Answer incoming video calls with **video** or **audio only**, or decline with one tap.
  - Includes **mute**, **camera on/off** (including upgrading an audio call to video), **flip camera** on mobile, **screen share** (with a one-presenter-at-a-time guardrail; shown automatically on browsers/devices that support `getDisplayMedia`), a **tap-to-swap** self-view preview, and synthesized ringtones.
  - **Minimize** an active call into a floating corner pill so you can keep texting and sharing files while talking.
- **Search Everywhere**:
  - Press `/` to filter people by name or ID in the sidebar (with activity sorting, typing dots, and `Draft:` previews).
  - Press `Ctrl+F` (or click the search icon) to find and jump between matches inside any conversation.
- **Appearance Customization (All Pages)**: Open the **palette** button on the join screen, workspace header, or mobile chat header to customize:
  - **Theme**: Light or Dark mode (follows system preference with zero flash on load and syncs across tabs).
  - **Accent Color**: **Emerald**, **Ocean**, **Amber**, **Rose**, or **Slate**.
  - **Chat Wallpaper**: **Dots**, **Grid**, **Aurora**, or **Clean**.
  - **Sound Alerts**: Muteable Web Audio notification chime.
- **Mobile-Ready Gestures & UI**:
  - **Swipe right** on any message or file card to reply (WhatsApp-style, with haptic feedback where supported).
  - **Tap** any message to open the quick reaction & action drawer.
  - Responsive bottom sheet for Appearance on mobile, full safe-area inset support, no iOS input auto-zoom, and virtual-keyboard-aware viewport resizing.
- **Copy Messages or Full Chats**: Copy any message (or code block) with one click, or click **Copy chat** in the header to copy the full transcript.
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
| `Esc` | Cancel reply/edit, close menus/search/lightbox, or go back |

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
4. Open **http://localhost:5173** in two or more browser tabs to try chatting, reacting, replying, recording voice notes, and sharing files.
