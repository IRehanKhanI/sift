# Sift

Sift links to a **personal WhatsApp account** using **Baileys** inside a **Bun + Express.js** backend, parses handwritten multi-slip photos and texts in real time with the **Google Gemini Free API** (`gemini-3.8-flash` default), computes exact entry counts and total costs in **SQLite**, and displays a Material 3 ledger in **Expo Go** (no graphs or charts).

## Default Slip Categories

1. **Single Digit** — single digit entries (`0`–`9`), e.g., `1x`, `x1`, `5x`.
2. **Double Digit** — two-digit entries (`00`–`99`), e.g., `57`, `89`, `00`.
3. **Triple Digit** — three-digit entries (`000`–`999`), e.g., `449x`, `478x`, `119x`.
4. **Triple into Single** — triple digit multiplied by a single digit, e.g., `478x6`, `237x6`, `190x0`, `790x6`.
5. **Unclear / Needs Review** — fallback for ambiguous shorthand (e.g., `X X - 100`) and circled subtotal mismatches.

## One-Click Windows Setup (For Friends)

If you are testing Sift on Windows, you do not need to configure IPs manually:

1. Download or copy `start-windows.bat` and `start-windows.ps1` (or clone `https://github.com/IRehanKhanI/sift.git`).
2. Double-click **`start-windows.bat`** (or run `powershell -ExecutionPolicy Bypass -File .\start-windows.ps1`).
3. The script automatically:
   - Installs **Git** and **Bun** if missing.
   - Clones `https://github.com/IRehanKhanI/sift.git` if not already inside the repo.
   - Detects your Windows LAN IPv4 address and writes `mobile/.env` (`EXPO_PUBLIC_BACKEND_URL=http://<YOUR_LAN_IP>:3000`).
   - Copies `backend/.env.example` to `backend/.env` and optionally asks for your free `GEMINI_API_KEY` (you can skip and paste it later in the app).
   - Opens TCP port `3000` in Windows Firewall if run as Administrator.
   - Installs backend and mobile dependencies with `bun`, launches the backend in a separate window, waits for `/health`, prints your backend URL, and starts `bunx expo start --host lan`.
4. Open **Expo Go** on Android (same Wi-Fi or hotspot) and scan the QR code. The backend URL is pre-configured automatically, and the in-app **Getting Started** checklist guides you through linking WhatsApp, picking a contact, and sending a test message (like `510-30`).

## Arch Linux Setup

### 1. Configure Backend `.env`

Copy `backend/.env.example` to `backend/.env`:

```env
PORT=3000
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-3.8-flash
```

Get a free API key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey). You can switch models (`gemini-3.8-flash`, `gemini-4-hydrogen`, `gemini-3.5-flash-lite`) and optionally override `GEMINI_API_KEY` from **Settings** in the app.

### 2. Start Backend

```bash
cd backend
bun install
NO_PROXY=127.0.0.1,localhost bun test
bun run start
```

Session credentials are saved to `backend/data/baileys_auth`. Incoming slip photos are resized to max `1024px`, SHA-256 cached (reusing parsed JSON for identical re-sent images while inserting new counted rows), and queued cleanly with exponential backoff and fallback for Gemini `429`/`503` errors.

### 3. Run Expo Go on Android

#### USB (`adb reverse`)

```bash
adb reverse tcp:8081 tcp:8081
adb reverse tcp:3000 tcp:3000
cd mobile
bun install
bunx expo start --localhost --android
```

#### Wi-Fi / Hotspot

1. Find your laptop LAN IP with `ip a`.
2. Open port `3000` if firewall is enabled: `sudo ufw allow 3000/tcp`.
3. Run `cd mobile && bun run start` and scan the QR in **Expo Go**. The app auto-detects the backend URL from Expo's host IP (or `EXPO_PUBLIC_BACKEND_URL`), and you can override or reset it anytime under **Settings → Developer Settings**.

## First-Run App Flow

When you open Sift for the first time, a live **Getting Started** checklist on the Report screen tracks progress automatically:

1. **Connect to local backend**
2. **Link your WhatsApp account** (via 8-character pairing code in Settings)
3. **Pick a contact to track** (Contacts → Import from WhatsApp)
4. **Send a test slip or text** (e.g., `510-30`)

You can dismiss it anytime or reopen it under **Settings → Setup Guide**.

## API Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Server status, entry count, Gemini model, WhatsApp state |
| `GET/PATCH` | `/api/ai/settings` | View or update Gemini model & optional key override |
| `GET` | `/api/whatsapp/status` | Baileys connection state & pairing code / QR status |
| `POST` | `/api/whatsapp/pair` | Request 8-character WhatsApp pairing code |
| `GET` | `/api/whatsapp/contacts` | Search synced individual WhatsApp contacts |
| `POST` | `/api/whatsapp/contacts/sync` | Ask WhatsApp to resend contact list |
| `POST` | `/api/whatsapp/contacts/select` | Whitelist selected WhatsApp contacts |
| `POST` | `/api/whatsapp/logout` | Unlink and reset `backend/data/baileys_auth` |
| `GET` | `/api/reports/counts` | SQL `entry_count`, `total_cost`, `needs_review_count`, and `grand_total` |
| `GET` | `/api/reports/in-all-categories` | Slips spanning every active category |
| `GET` | `/api/reports/items` | All ingested slips with extracted entries |
| `GET` | `/api/reports/search` | Search by `raw_text`, `slip_ref`, `slip_date`, cost, contact, or category |
| `GET` | `/api/categories/:id/items` | Extracted entries for a category |
| `GET/POST/PATCH/DELETE` | `/api/contacts` | Whitelisted phone numbers |
| `GET/POST/PATCH/DELETE` | `/api/categories` | Manage categories |
| `GET` | `/uploads/:filename` | Saved slip images |
