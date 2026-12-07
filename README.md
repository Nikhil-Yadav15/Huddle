# Zesting Web

A modern, real-time web chat application inspired by [Zesting](https://github.com/Nikhil-Yadav15/Zesting), built in plain **JavaScript** with cleanly separated `client/` (React + Vite + Tailwind CSS + Zustand) and `server/` (Node.js + Express + Socket.IO) directories.

---

## Features

- **Unique Active Usernames & Persistent Session IDs**: Active display names are unique (case-insensitive) and automatically freed when a user leaves. Every join receives a distinct, never-reused server ID (`u-<seq>-<uuid8>`) displayed in your profile and chat headers so past departed chats never mix with new sessions.
- **1-on-1 Direct Messages & `"Everyone"` Room**: Private DMs between any two online participants, plus a shared **Everyone** group room that unlocks when **3 or more** users are online.
- **Live Typing Indicators**: Real-time typing status for both DMs and the Everyone room, automatically cleared on message send, timeout, or disconnect.
- **Departed Chat Preservation**: If a peer leaves mid-conversation, their chat remains open and readable with the message composer removed and a clear **Delete chat** option in both the chat view and sidebar.
- **WhatsApp-Style Copy Controls**: One-click **Copy** on individual message bubbles (touch-friendly on mobile/tablets and hover-revealed on desktop) plus a **Copy chat** transcript button in the chat header.
- **Light & Dark Mode**: Persistent theme toggle (`localStorage` + system preference fallback) with WCAG AA contrast across both themes.
- **Responsive & Resilient UI**: Uses `h-dvh` for mobile keyboard/toolbar stability, mobile single-pane navigation with a back button, smart auto-scroll with a **New messages** jump pill, IME-safe `Enter` / `Shift+Enter` composer, and auto re-join on reconnect.
- **Security & Frictionless Rate Limits**: `helmet` headers, strict `CLIENT_ORIGIN` CORS, server-derived sender identity, `32 KB` Socket.IO payload cap, `20` sockets/IP cap, and a burst-friendly token bucket (`15` messages burst, `2.5/s` refill) that preserves your message draft on cooldown.

---

## Tech Stack

| Layer | Directory | Technologies |
| :--- | :--- | :--- |
| **Frontend** | `client/` | React, Vite, Tailwind CSS v4, Zustand, `socket.io-client`, `lucide-react` |
| **Backend** | `server/` | Node.js (ESM), Express, Socket.IO, `helmet`, `cors`, `express-rate-limit`, `dotenv` |

---

## Project Structure

```text
ChatApp/
├── client/                 # Vite + React JS frontend (deployable to Vercel)
│   ├── .env.example
│   ├── vercel.json         # SPA fallback rewrite & security headers
│   └── src/
│       ├── components/     # JoinScreen, ParticipantsPanel, ChatWindow, MessageBubble, NoChat, etc.
│       ├── lib/            # Socket.IO client singleton & clipboard helper
│       └── store/          # Zustand store (useChatStore)
├── server/                 # Express + Socket.IO backend (deployable to Render / Railway / Fly.io)
│   ├── .env.example
│   └── src/
│       ├── index.js        # Express app, CORS, helmet, /health, Socket.IO setup
│       ├── rateLimiter.js  # Per-IP & token-bucket rate limiting
│       └── socketHandlers.js
├── PROTOCOL.md             # Socket.IO event & validation contract
├── DESIGN.md               # Color tokens, typography & UI checklist
└── package.json            # Root dev convenience scripts (concurrently)
```

---

## Getting Started Locally

### Prerequisites
- **Node.js** (v18+ recommended)

### 1. Install Dependencies
From the repository root:
```bash
npm install
npm --prefix server install
npm --prefix client install
```
*(Or on Windows PowerShell if script execution policy blocks `npm.ps1`, use `npm.cmd run install:all`.)*

### 2. Configure Environment (Optional for Local Defaults)
- **Server** (`server/.env`, optional — defaults shown in `server/.env.example`):
  ```env
  PORT=3001
  CLIENT_ORIGIN=http://localhost:5173
  MAX_CLIENTS=500
  MAX_SOCKETS_PER_IP=20
  ```
- **Client** (`client/.env`, optional — defaults shown in `client/.env.example`):
  ```env
  VITE_SERVER_URL=http://localhost:3001
  ```

### 3. Run Both Apps
From the repository root:
```bash
npm run dev
```
Or run them in two separate terminals:
```bash
# Terminal 1 (Backend)
npm --prefix server run dev

# Terminal 2 (Frontend)
npm --prefix client run dev
```

Open `http://localhost:5173` in two or more browser tabs to test 1-on-1 DMs, typing indicators, departed-chat handling, and the **Everyone** room (with 3+ tabs).

---

## Deployment

Because Socket.IO requires a persistent WebSocket server, deploy the backend and frontend separately:

1. **Deploy `server/`** to **Render**, **Railway**, or **Fly.io**:
   - Root directory: `server`
   - Build command: `npm install`
   - Start command: `npm start`
   - Health check path: `/health`
   - Set `CLIENT_ORIGIN` to your deployed frontend URL (comma-separated if multiple).
2. **Deploy `client/`** to **Vercel**:
   - Root directory: `client`
   - Build command: `npm run build`
   - Output directory: `dist`
   - Set `VITE_SERVER_URL` to your deployed backend URL (e.g. `https://your-zesting-server.onrender.com`).

