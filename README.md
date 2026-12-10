# IMVU Radio DJ

A mobile-friendly Node.js internet-radio application that replaces the original Discord bot. It does not use Discord and never requests or stores IMVU credentials.

## Features

- Continuous, genuine MP3 audio at `GET /live.mp3` (including silence while idle or paused)
- Browser DJ dashboard with library management and play, pause, skip, and queue controls
- Automatic sequential playlist playback from the library when the queue is empty
- Public song requests held for DJ approval; requests cannot control playback
- All DJ/admin APIs protected by `ADMIN_TOKEN`
- `/health` endpoint suitable for a Render health check
- FFmpeg bundled through `ffmpeg-static`
- JSON library/queue/request persistence; configure a Render disk to persist it across deploys

## Requirements and local setup

Use Node.js 18 or newer and npm. `ffmpeg-static` 5.x provides platform-specific FFmpeg binaries and is compatible with the project's Node.js 18+ engine requirement. FFmpeg is installed as an npm dependency; no system FFmpeg install is needed on supported platforms.

```bash
npm install
cp .env.example .env
```

Generate a strong admin token and put it in `.env` (minimum 24 characters):

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Set local configuration:

```env
PORT=3000
ADMIN_TOKEN=paste_a_generated_secret_here
MUSIC_DIR=./music
MUSIC_DATA_FILE=./data/radio.json
```

Put your licensed audio files under `music/`, then run:

```bash
npm run check
npm start
```

Visit `http://localhost:3000/`, enter the same `ADMIN_TOKEN` in the DJ token field, and click **Connect**. The public stream is `http://localhost:3000/live.mp3`; health status is `http://localhost:3000/health`.

## Music rights and accepted sources

Use only music you own or are explicitly licensed to broadcast, including rights required for online radio and the intended audience. Add a direct HTTP(S) audio URL from a public host, or a local audio file placed inside `MUSIC_DIR`. The app does not download from YouTube, social networks, or other streaming pages. You are responsible for confirming the source and your broadcast rights. Requests are reviewed by the DJ before entering the queue.

## Dashboard and playback

- **Music library:** add, edit, remove, and queue licensed tracks.
- **Queue:** queued tracks play first. If the queue is empty, the library is played in sequential rotation; if no music is configured, a continuous MP3 silence stream is sent.
- **Playback controls:** Play resumes a paused track or starts the next queued/automatic track. Pause pauses the current FFmpeg process; the stream continues with silence. Skip advances to the next queued or playlist track.
- **Requests:** visitors can submit a title and source. A DJ must approve or dismiss each pending request before it can be played.

## API

Public endpoints:

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/live.mp3` | Continuous `audio/mpeg` response |
| `GET` | `/health` | Health and playback summary |
| `GET` | `/api/status` | Public current track and queue/library summary |
| `POST` | `/api/requests` | Submit a request for DJ review, JSON `{ "title": "...", "source": "..." }` |

Every `/api/admin/*` endpoint requires `x-admin-token: <ADMIN_TOKEN>` or `Authorization: Bearer <ADMIN_TOKEN>`:

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/admin/state` | Admin view including pending requests |
| `POST` | `/api/admin/library` | Add `{title, source}` |
| `PATCH` | `/api/admin/library/:id` | Edit `{title}` and/or `{source}` |
| `DELETE` | `/api/admin/library/:id` | Remove a library item |
| `POST` | `/api/admin/queue` | Queue `{libraryId}` or `{title, source}` |
| `DELETE` | `/api/admin/queue/:id` | Remove a queued item |
| `POST` | `/api/admin/requests/:id/approve` | Approve a pending request and queue it |
| `DELETE` | `/api/admin/requests/:id` | Dismiss a request |
| `POST` | `/api/admin/play` | Start or resume playback |
| `POST` | `/api/admin/pause` | Pause playback while keeping the stream alive |
| `POST` | `/api/admin/skip` | Skip current track |

## Deploy on Render Web Services

1. Push the repository to GitHub and sign in to [Render](https://render.com/).
2. Select **New + → Web Service**, connect this repository, and choose the Node runtime.
3. Set **Build Command** to `npm install` and **Start Command** to `npm start`.
4. Add environment variables in Render service settings:
   - `ADMIN_TOKEN`: a newly generated random secret (do not reuse a public/example value).
   - `MUSIC_DIR`: `/var/data/music` when storing local music on the persistent disk; otherwise omit it.
   - `MUSIC_DATA_FILE`: `/var/data/radio.json`.
5. For persistent JSON and local audio, attach a persistent disk mounted at `/var/data`. Without a disk, Render's instance filesystem is ephemeral and library data/local music may be lost on restart or deployment. Disk availability depends on your Render plan.
6. Configure the service health-check path as `/health`, then deploy.
7. Open the Render service URL, connect in the dashboard with `ADMIN_TOKEN`, and add legally licensed sources.

Render terminates HTTPS for Web Services automatically. Use the resulting URLs:

```text
https://YOUR-SERVICE.onrender.com/
https://YOUR-SERVICE.onrender.com/live.mp3
https://YOUR-SERVICE.onrender.com/health
```

The stream response uses `Content-Type: audio/mpeg` and remains open, continuously sending MP3 frames. Render/proxy connection limits and idle policies depend on the selected service plan; verify long-running listener connections in your deployment. For production broadcasting, use an always-on service and persistent disk.

## Security and operations

- Never commit `.env` or put the admin token in source code. Set it in Render's environment configuration.
- The dashboard keeps the token in tab-scoped `sessionStorage`; use HTTPS in production.
- Admin endpoints use constant-time token comparison. All library, queue, request moderation, and transport controls require authentication. Public song requests are limited to request submission only.
- Remote URLs must use HTTP(S) and resolve to public addresses; local paths must resolve inside `MUSIC_DIR`.
- This project does not collect or store IMVU account passwords or Discord credentials.
