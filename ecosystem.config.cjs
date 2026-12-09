// pm2 process file:  pm2 start ecosystem.config.cjs && pm2 save
// Restarts the server if it crashes and on reboot (after "pm2 startup").
module.exports = {
  apps: [{
    name: 'invoicex',
    script: 'server.js',
    env: { NODE_ENV: 'production' },
    max_memory_restart: '600M',
    time: true,
  }],
};
