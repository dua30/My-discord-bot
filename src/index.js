const {
  Client,
  GatewayIntentBits,
  EmbedBuilder,
  ActivityType,
} = require('discord.js');
const { Player, QueryType } = require('discord-player');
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
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.MessageContent,
  ],
});

const player = new Player(client);

async function initializePlayer() {
  await player.extractors.loadDefault();
}

function createHelpEmbed() {
  return new EmbedBuilder()
    .setTitle('My Discord Bot - Help')
    .setDescription('General and music commands')
    .setColor(0x5865F2)
    .addFields(
      { name: 'General', value: '`/help` · `/ping` · `/about`' },
      { name: 'Music', value: '`/play` · `/skip` · `/stop` · `/queue`' },
      { name: 'Text music', value: `\`${COMMAND_PREFIX}play <song>\` · \`${COMMAND_PREFIX}skip\` · \`${COMMAND_PREFIX}stop\` · \`${COMMAND_PREFIX}queue\`` },
    );
}

async function requireVoiceChannel(interactionOrMessage) {
  const member = interactionOrMessage.member;
  if (!member?.voice?.channel) {
    return null;
  }
  return member.voice.channel;
}

async function playMusic(target, query) {
  const voiceChannel = await requireVoiceChannel(target);
  if (!voiceChannel) {
    const reply = 'Join a voice channel first, then use this command.';
    if (target.reply) await target.reply(reply);
    return;
  }

  const searchResult = await player.search(query, {
    requestedBy: target.user ?? target.author,
    searchEngine: QueryType.AUTO,
  });

  if (!searchResult.hasTracks()) {
    const reply = 'No matching song or valid URL was found.';
    if (target.reply) await target.reply(reply);
    return;
  }

  const queue = player.nodes.create(target.guild, {
    metadata: target.channel,
    leaveOnEmpty: true,
    leaveOnEmptyCooldown: 300000,
    leaveOnEnd: true,
    leaveOnEndCooldown: 300000,
    selfDeaf: true,
  });

  try {
    if (!queue.connection) await queue.connect(voiceChannel);
  } catch (error) {
    console.error('Could not join the voice channel:', error);
    player.nodes.delete(target.guild);
    const reply = 'I could not join that voice channel. Check my voice permissions.';
    if (target.reply) await target.reply(reply);
    return;
  }

  if (searchResult.playlist) {
    queue.addTrack(searchResult.tracks);
  } else {
    queue.addTrack(searchResult.tracks[0]);
  }

  if (!queue.isPlaying()) await queue.node.play();

  const trackTitle = searchResult.playlist
    ? `${searchResult.tracks.length} tracks from **${searchResult.playlist.title}**`
    : `**${searchResult.tracks[0].title}**`;

  if (target.reply) {
    await target.reply(`Added ${trackTitle} to the queue.`);
  }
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
      await interaction.reply('I am a beginner-friendly Discord bot built with Discord.js and Discord Player.');
    } else if (interaction.commandName === 'play') {
      await playMusic(interaction, interaction.options.getString('query', true));
    } else if (interaction.commandName === 'skip') {
      const queue = player.nodes.get(interaction.guild);
      if (!queue?.isPlaying()) {
        await interaction.reply('There is nothing playing right now.');
      } else {
        queue.node.skip();
        await interaction.reply('Skipped the current song.');
      }
    } else if (interaction.commandName === 'stop') {
      const queue = player.nodes.get(interaction.guild);
      if (!queue) {
        await interaction.reply('The music queue is already empty.');
      } else {
        queue.delete();
        await interaction.reply('Stopped playback and cleared the queue.');
      }
    } else if (interaction.commandName === 'queue') {
      const queue = player.nodes.get(interaction.guild);
      if (!queue?.isPlaying()) {
        await interaction.reply('The music queue is empty.');
      } else {
        const tracks = queue.tracks.toArray().slice(0, 10);
        const lines = tracks.map((track, index) => `${index + 1}. ${track.title}`);
        const nowPlaying = `Now playing: **${queue.currentTrack.title}**`;
        const upcoming = lines.length ? `\n${lines.join('\n')}` : '\nNo more tracks queued.';
        await interaction.reply(nowPlaying + upcoming);
      }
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

  try {
    if (command === 'help') {
      await message.reply({ embeds: [createHelpEmbed()] });
    } else if (command === 'ping') {
      await message.reply(`Pong! Bot latency: ${Math.round(client.ws.ping)} ms`);
    } else if (command === 'about') {
      await message.reply('I am a beginner-friendly Discord bot built with Discord.js and Discord Player.');
    } else if (command === 'play') {
      const query = args.join(' ').trim();
      if (!query) {
        await message.reply(`Usage: \`${COMMAND_PREFIX}play <song name or URL>\``);
      } else {
        await playMusic(message, query);
      }
    } else if (command === 'skip') {
      const queue = player.nodes.get(message.guild);
      if (!queue?.isPlaying()) {
        await message.reply('There is nothing playing right now.');
      } else {
        queue.node.skip();
        await message.reply('Skipped the current song.');
      }
    } else if (command === 'stop') {
      const queue = player.nodes.get(message.guild);
      if (!queue) {
        await message.reply('The music queue is already empty.');
      } else {
        queue.delete();
        await message.reply('Stopped playback and cleared the queue.');
      }
    } else if (command === 'queue') {
      const queue = player.nodes.get(message.guild);
      if (!queue?.isPlaying()) {
        await message.reply('The music queue is empty.');
      } else {
        const tracks = queue.tracks.toArray().slice(0, 10);
        const lines = tracks.map((track, index) => `${index + 1}. ${track.title}`);
        await message.reply(`Now playing: **${queue.currentTrack.title}**${lines.length ? `\n${lines.join('\n')}` : '\nNo more tracks queued.'}`);
      }
    }
  } catch (error) {
    console.error(`Error handling text command ${command}:`, error);
    await message.reply('Sorry, something went wrong while running that command.').catch(() => {});
  }
});

initializePlayer()
  .then(() => client.login(DISCORD_TOKEN))
  .catch((error) => {
    console.error('Failed to initialize the bot or music extractors:', error);
    process.exitCode = 1;
  });
