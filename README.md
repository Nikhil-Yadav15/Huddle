# Zesting Web

A fast, private, real-time chat app that works right in your browser—no sign-up, no passwords, and no permanent message history. Just pick a name and start chatting.

---

## What You Can Do

- **Join in Seconds**: Enter a display name to jump straight in. Active names are unique—if someone leaves, their name becomes available again. Every session also gets its own unique ID shown in your profile and chats.
- **1-on-1 Private Chats**: Click anyone in the sidebar to start a direct conversation.
- **Group Chat (`Everyone`)**: As soon as **3 or more** people are online, the **Everyone** room unlocks automatically so everyone can chat together.
- **Delivery & Read Ticks (1-on-1)**:
  - **1 tick** — Sent
  - **2 grey ticks** — Delivered to their screen
  - **2 green ticks** — Opened and read
- **Direct File Sharing (Up to 10 MB)**: Send photos, PDFs, or other files directly from your device to another person in a 1-on-1 chat—nothing is stored on a server.
  - Drag and drop a file or click the **paperclip** button.
  - The receiver can **Accept** or **Decline** before the transfer starts.
  - Both sides see a live progress bar showing how much has been sent and how much is left.
- **Copy Messages or Full Chats**: Tap or hover any message to copy it, or click **Copy chat** at the top to copy the entire conversation.
- **Search & Previews**: Quickly filter people by name or ID in the sidebar and see the latest message at a glance.
- **Light & Dark Mode**: Switch between light and dark themes anytime using the sun/moon button.
- **Safe Departed Chats**: If someone leaves while you're chatting, your conversation stays readable (and received files stay downloadable) until you decide to delete it.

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
4. Open **http://localhost:5173** in two or more browser tabs to try chatting and sharing files.
