# My Discord Bot

A beginner-friendly Discord bot with:

- Slash commands: `/help`, `/ping`, and `/about`
- Text commands: `!help`, `!ping`, and `!about`
- Replies to messages that mention or ping the bot
- Welcome messages for newly joined members
- Environment-variable configuration
- Clear startup and command error handling

## Requirements

- Node.js 18 or newer
- A Discord account
- A server where you can add the bot

## 1. Create the Discord application

1. Open the [Discord Developer Portal](https://discord.com/developers/applications).
2. Select **New Application**, give it a name, and open it.
3. Open **Bot**, select **Add Bot**, and reset/copy the bot token.
4. Under **Bot** → **Privileged Gateway Intents**, enable:
   - **Server Members Intent**
   - **Message Content Intent**
5. Open **OAuth2** → **URL Generator**.
6. Select the `bot` and `applications.commands` scopes.
7. Under **Bot Permissions**, grant at least:
   - View Channels
   - Send Messages
   - Read Message History
   - Embed Links
8. Open the generated URL and add the bot to your server.

Keep the bot token secret. If it is ever exposed, reset it in the Developer Portal.

## 2. Configure the project

```bash
npm install
cp .env.example .env
```

On Windows Command Prompt, use `copy .env.example .env` instead.

Open `.env` and enter your values:

```env
DISCORD_TOKEN=your_real_bot_token
CLIENT_ID=your_application_id
GUILD_ID=your_server_id
WELCOME_CHANNEL_ID=your_welcome_channel_id
COMMAND_PREFIX=!
```

- `DISCORD_TOKEN`: the token from the Developer Portal → Bot page.
- `CLIENT_ID`: the Application ID from the Developer Portal → General Information page.
- `GUILD_ID`: optional while developing. Add it to register slash commands quickly in one server. Remove it or leave it empty to use global commands.
- `WELCOME_CHANNEL_ID`: optional. If omitted, the bot uses the server system channel.
- `COMMAND_PREFIX`: optional text-command prefix; it defaults to `!`.

To find an ID in Discord, enable **Advanced** → **Developer Mode** in Discord settings. Then right-click a server or channel and choose **Copy Server ID** or **Copy Channel ID**.

## 3. Register and start the bot

```bash
npm run deploy
npm start
```

Keep the terminal running. It should print `Logged in as <your bot name>`.

Global slash commands may take up to one hour to appear. Guild commands with `GUILD_ID` are usually immediate.

## 4. Test the bot

In Discord, try:

- `/ping`
- `/help`
- `/about`
- `!ping`
- `!help`
- `!about`
- Pinging or mentioning the bot

## Available scripts

- `npm start` — start the bot
- `npm run deploy` — register slash commands
- `npm run check` — check JavaScript syntax

## Troubleshooting

- **Missing Access / cannot send messages:** verify the bot role can view and send messages in the welcome or target channel.
- **Slash commands do not appear:** run `npm run deploy`; add `GUILD_ID` while testing or wait for global commands to propagate.
- **Bot is offline:** verify `DISCORD_TOKEN` and make sure no extra spaces or quotes were added.
- **Message commands do not work:** enable **Message Content Intent** in both the Developer Portal and this bot, then restart the bot.
- **The startup fails:** run `node --version` and confirm Node.js 18 or newer is installed.

Never commit `.env` or share bot tokens. The included `.gitignore` prevents `.env` from being committed.
