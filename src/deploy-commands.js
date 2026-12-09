const { REST, Routes } = require('discord.js');
require('dotenv').config();

const commands = [
  { name: 'help', description: 'Show the available bot commands' },
  { name: 'ping', description: 'Check whether the bot is online' },
  { name: 'about', description: 'Learn about this bot' },
  {
    name: 'play',
    description: 'Play a song or playlist',
    options: [{
      name: 'query',
      description: 'A song name or supported URL',
      type: 3,
      required: true,
    }],
  },
  { name: 'skip', description: 'Skip the current song' },
  { name: 'stop', description: 'Stop playback and clear the queue' },
  { name: 'queue', description: 'Show the current music queue' },
];

async function deployCommands() {
  const { DISCORD_TOKEN, CLIENT_ID, GUILD_ID } = process.env;

  if (!DISCORD_TOKEN || DISCORD_TOKEN === 'your_discord_bot_token_here') {
    throw new Error('DISCORD_TOKEN is missing. Copy .env.example to .env and add your token.');
  }

  if (!CLIENT_ID || CLIENT_ID === 'your_application_client_id_here') {
    throw new Error('CLIENT_ID is missing. Copy .env.example to .env and add your application ID.');
  }

  const rest = new REST({ version: '10' }).setToken(DISCORD_TOKEN);

  if (GUILD_ID && GUILD_ID !== 'your_development_server_id_here') {
    await rest.put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), { body: commands });
    console.log(`Successfully registered ${commands.length} commands for guild ${GUILD_ID}.`);
  } else {
    await rest.put(Routes.applicationCommands(CLIENT_ID), { body: commands });
    console.log(`Successfully registered ${commands.length} global commands.`);
  }
}

deployCommands().catch((error) => {
  console.error('Failed to deploy commands:', error);
  process.exitCode = 1;
});
