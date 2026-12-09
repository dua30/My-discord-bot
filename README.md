# My Discord Bot

A beginner-friendly Discord bot with general commands, text commands, welcome messages, and music playback.

## Features

- Slash commands: `/help`, `/ping`, `/about`, `/play`, `/skip`, `/stop`, `/queue`
- Text commands: `!help`, `!ping`, `!about`, `!play`, `!skip`, `!stop`, `!queue`
- Song names, supported URLs, and playlists
- Automatic welcome messages
- FFmpeg support through `ffmpeg-static`
- Environment-variable configuration

## Requirements

- Node.js 18 or newer
- A Discord account
- Permission to add an application to your server
- A Discord server with a voice channel

## 1. Create and configure the Discord application

1. Open the [Discord Developer Portal](https://discord.com/developers/applications).
2. Select **New Application** and give it a name.
3. Open **Bot** and select **Add Bot**.
4. Under **Privileged Gateway Intents**, enable:
   - **Server Members Intent**
   - **Message Content Intent**
5. Copy the **Application ID** from **General Information**.
6. In the **Bot** section, reset/view the bot token and copy it privately.

Never send or commit your bot token.

## 2. Give the bot permissions and invite it

1. Open **OAuth2 → URL Generator**.
2. Select `bot` and `applications.commands`.
3. Add these bot permissions:
   - View Channels
   - Send Messages
   - Read Message History
   - Embed Links
   - Connect
   - Speak
4. Copy the generated URL, open it, select your server, and authorize the bot.

## 3. Configure the project

```bash
npm install
cp .env.example .env
```

On Windows Command Prompt use `copy .env.example .env`.

Open `.env` and set:

```env
DISCORD_TOKEN=your_real_bot_token
CLIENT_ID=your_application_id
GUILD_ID=your_development_server_id
WELCOME_CHANNEL_ID=your_welcome_channel_id
COMMAND_PREFIX=!
```

- `DISCORD_TOKEN`: the secret Bot token.
- `CLIENT_ID`: the Application ID.
- `GUILD_ID`: optional. Using a server ID makes slash commands appear faster during testing.
- `WELCOME_CHANNEL_ID`: optional. If omitted, the bot uses the server system channel.
- `COMMAND_PREFIX`: optional text-command prefix.

Enable Developer Mode in Discord, then right-click a server or channel to copy its ID.

## 4. Register commands and start

```bash
npm run deploy
npm start
```

Keep the terminal running. The bot should print `Logged in as <bot-name>`.

Global slash commands can take up to an hour to appear. Guild commands registered with `GUILD_ID` should appear much faster.

## 5. Use the bot

Join a voice channel, then try:

- `/play Never Gonna Give You Up`
- `/play https://www.youtube.com/watch?v=dQw4w9WgXcQ`
- `/skip`
- `/stop`
- `/queue`

Text equivalents:

- `!play song name`
- `!play song URL`
- `!skip`
- `!stop`
- `!queue`

Music playback requires the bot to have **Connect** and **Speak** permission for the voice channel.

## Scripts

- `npm start` — start the bot
- `npm run deploy` — register commands
- `npm run check` — check JavaScript syntax

## Troubleshooting

- **No audio:** confirm the bot has Connect and Speak permissions, and verify Node.js is 18+.
- **Missing audio dependencies:** run `npm install` again; `ffmpeg-static` downloads the FFmpeg binary used by Discord Player.
- **Cannot join voice:** leave/close another voice client using the channel or verify server voice permissions.
- **Music search fails:** try a direct supported URL or another search term.
- **Slash commands missing:** run `npm run deploy`; verify `CLIENT_ID` and `GUILD_ID`.
- **Welcome message missing:** enable Server Members Intent and verify the welcome channel permissions.

Never commit `.env`. The repository `.gitignore` prevents it from being committed.
