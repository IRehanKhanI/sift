# Sift

Sift links directly to a **personal WhatsApp account** using **Baileys** (`@whiskeysockets/baileys`) inside a **Bun + Express.js** backend, classifies messages and images in real time with **OpenAI Vision**, stores exact counts in **SQLite**, and displays a clean no-graph count report in **Expo Go**.

Single-user app: no login, no Meta Cloud API, no tunnels, no custom Kotlin native modules.

## Folder Structure

```text
Sift/
├── backend/
│   ├── .env.example
│   ├── data/
│   │   ├── app.db
│   │   └── baileys_auth/
│   ├── uploads/
│   ├── src/
│   │   ├── config.ts
│   │   ├── index.ts
│   │   ├── server.ts
│   │   ├── types/models.ts
│   │   ├── repositories/
│   │   │   ├── interfaces.ts
│   │   │   └── sqlite/
│   │   ├── services/
│   │   │   ├── baileysService.ts
│   │   │   ├── correlationBuffer.ts
│   │   │   ├── imageResizer.ts
│   │   │   ├── ingestionService.ts
│   │   │   └── openaiClassifier.ts
│   │   ├── routes/
│   │   │   ├── categories.ts
│   │   │   ├── contacts.ts
│   │   │   ├── health.ts
│   │   │   ├── ingest.ts
│   │   │   ├── reports.ts
│   │   │   └── whatsapp.ts
│   │   └── middleware/errorHandler.ts
│   └── tests/api.test.ts
└── mobile/
    ├── app.json
    ├── package.json
    └── src/
        ├── App.tsx
        ├── api/client.ts
        ├── components/
        ├── navigation/RootNavigator.tsx
        ├── screens/
        │   ├── ReportScreen.tsx
        │   ├── CategoryItemsScreen.tsx
        │   ├── ContactsScreen.tsx
        │   ├── CategoriesScreen.tsx
        │   └── SettingsScreen.tsx
        ├── storage/settingsStorage.ts
        ├── store/useSiftStore.ts
        ├── theme/tokens.ts
        ├── types/index.ts
        └── utils/
```

## Architecture Flow

```text
Personal WhatsApp Phone
        │ (QR link once via Linked Devices)
        ▼
Bun + Express Backend (0.0.0.0:3000)
 ├── Baileys socket (./data/baileys_auth)
 │     ├── Ignores fromMe, status@broadcast, @g.us
 │     ├── Phone whitelist filter (allowed_contacts)
 │     ├── whatsapp_message_id idempotency check
 │     ├── downloadMediaMessage + sharp resize (max 1024px)
 │     ├── SHA-256 cache lookup (duplicates still counted)
 │     ├── 45s per-contact correlation_group_id
 │     └── OpenAI Vision (gpt-6-luna default)
 ├── SQLite (./data/app.db via repository layer)
 └── ./uploads/ (served at /uploads/:filename)
        │
        ▼
Expo Go Mobile App (Android)
 ├── Report     (Server + WhatsApp status, gear icon, exact counts)
 ├── Contacts   (Phone picker or manual + country code)
 ├── Categories (Dynamic categories)
 └── Settings   (WhatsApp QR link, backend URL, OpenAI model/key)
```

---

## Arch Linux Quick Start

### 1. Configure Backend `.env`

```bash
cd backend
cp .env.example .env
```

Edit `backend/.env`:

```env
OPENAI_API_KEY=your_openai_api_key_here
OPENAI_MODEL=gpt-6-luna
PORT=3000
```

Set `OPENAI_MODEL=gpt-6.2-sol` to switch models.

### 2. Start Backend & Scan Baileys QR Once

```bash
cd backend
bun install
bun test
bun run start
```

1. A QR code prints directly in your Arch Linux terminal.
2. On your phone, open **WhatsApp → Linked Devices → Link a Device** and scan it.
3. Auth credentials save to `./data/baileys_auth` so you only scan once.

*(You can also view the live QR code inside the app under **Settings → WhatsApp Link Status**.)*

### 3. Run Expo Go on Android

#### Option A: Over USB (`adb reverse` — most reliable)

```bash
adb reverse tcp:8081 tcp:8081
adb reverse tcp:3000 tcp:3000
cd mobile
bun install
bunx expo start --localhost --android
```

In Sift, the default backend URL is already `http://localhost:3000`.

#### Option B: Over Wi-Fi / Hotspot

1. Find your laptop LAN IP:
   ```bash
   ip a
   ```
2. Open port `3000` if firewall is enabled:
   ```bash
   sudo ufw allow 3000/tcp
   ```
3. Start Expo:
   ```bash
   cd mobile
   bun run start
   ```
4. Scan the QR code with **Expo Go**, open **Settings (gear icon)**, set `http://<YOUR_LAN_IP>:3000`, tap **Save URL**, and tap **Test Connection**.

## API Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Server status, timestamp, item count, WhatsApp state |
| `GET` | `/api/whatsapp/status` | `connected`, `connecting`, `qr_ready`, `disconnected` + QR data URL |
| `POST` | `/api/whatsapp/logout` | Unlink and reset `./data/baileys_auth` for a new QR |
| `GET` | `/api/reports/counts` | Exact SQL `COUNT(*)` per active category |
| `GET` | `/api/reports/in-all-categories` | Items in every active category |
| `GET` | `/api/categories/:id/items` | Underlying messages/images for a category |
| `GET/POST/PATCH/DELETE` | `/api/contacts` | Whitelisted phone numbers |
| `GET/POST/PATCH/DELETE` | `/api/categories` | Dynamic categories |
| `GET` | `/uploads/:filename` | Saved image thumbnails |

## Swapping SQLite to PostgreSQL / Supabase

All SQL lives inside `backend/src/repositories/sqlite/`. Implement the five interfaces in `backend/src/repositories/interfaces.ts` and swap the factory in `backend/src/index.ts`.
