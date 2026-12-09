const {
  Client,
  GatewayIntentBits,
  EmbedBuilder,
  ActivityType,
} = require('discord.js');
require('dotenv').config();

const {
  DISCORD_TOKEN,
  WELCOME_CHANNEL_ID,
  COMMAND_PREFIX = '!',
} = process.env;

if (!DISCORD_TOKEN || DISCORD_TOKEN === 'your_discord_bot_token_here') {
  throw new Error('DISCORD_TOKEN is missing. Copy .env.example to .env and add your bot token.');
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

function createHelpEmbed() {
  return new EmbedBuilder()
    .setTitle('My Discord Bot - Help')
    .setDescription('Here are the commands you can use.')
    .setColor(0x5865F2)
    .addFields(
      { name: 'Slash commands', value: '`/help` · `/ping` · `/about`' },
      { name: 'Text commands', value: `\`${COMMAND_PREFIX}help\` · \`${COMMAND_PREFIX}ping\` · \`${COMMAND_PREFIX}about\`` },
    );
}

client.once('ready', () => {
  console.log(`Logged in as ${client.user.tag}`);
  client.user.setPresence({
    activities: [{ name: '/help', type: ActivityType.Watching }],
    status: 'online',
  });
});

client.on('guildMemberAdd', async (member) => {
  let welcomeChannel = null;

  if (WELCOME_CHANNEL_ID) {
    welcomeChannel = member.guild.channels.cache.get(WELCOME_CHANNEL_ID);
  }

  welcomeChannel ??= member.guild.systemChannel;

  if (!welcomeChannel?.isTextBased()) {
    console.warn(`Could not find a text channel for the welcome message in ${member.guild.name}.`);
    return;
  }

  try {
    await welcomeChannel.send(`Welcome to **${member.guild.name}**, ${member}! We are happy you joined.`);
  } catch (error) {
    console.error('Could not send the welcome message:', error);
  }
});

client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  try {
    if (interaction.commandName === 'help') {
      await interaction.reply({ embeds: [createHelpEmbed()] });
    } else if (interaction.commandName === 'ping') {
      const started = Date.now();
      await interaction.reply('Pong!');
      await interaction.editReply(`Pong! Latency: ${Date.now() - started} ms`);
    } else if (interaction.commandName === 'about') {
      await interaction.reply('I am a beginner-friendly Discord bot built with Discord.js.');
    }
  } catch (error) {
    console.error(`Error handling /${interaction.commandName}:`, error);

    const response = 'Sorry, something went wrong while running that command.';
    if (interaction.deferred || interaction.replied) {
      await interaction.editReply(response).catch(() => {});
    } else {
      await interaction.reply({ content: response, ephemeral: true }).catch(() => {});
    }
  }
});

client.on('messageCreate', async (message) => {
  if (message.author.bot) return;

  const botMention = `<@${client.user.id}>`;
  const botMentionWithNickname = `<@!${client.user.id}>`;

  if (message.content === botMention || message.content === botMentionWithNickname) {
    await message.reply(`Hello! Use \`${COMMAND_PREFIX}help\` or \`/help\` to see my commands.`);
    return;
  }

  if (!message.content.startsWith(COMMAND_PREFIX)) return;

  const args = message.content.slice(COMMAND_PREFIX.length).trim().split(/\s+/);
  const command = args.shift()?.toLowerCase();

  if (command === 'help') {
    await message.reply({ embeds: [createHelpEmbed()] });
  } else if (command === 'ping') {
    await message.reply(`Pong! Bot latency: ${Math.round(client.ws.ping)} ms`);
  } else if (command === 'about') {
    await message.reply('I am a beginner-friendly Discord bot built with Discord.js.');
  }
});

client.login(DISCORD_TOKEN).catch((error) => {
  console.error('Failed to log in. Check DISCORD_TOKEN and the Discord Developer Portal settings:', error);
  process.exitCode = 1;
});
