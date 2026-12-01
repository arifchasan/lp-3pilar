'use strict';

/**
 * PM2 process definition.
 *
 *   pm2 start ecosystem.config.js --env production
 *   pm2 reload ecosystem.config.js --env production   # zero-downtime
 *   pm2 save && pm2 startup
 *
 * Cluster mode relies on the MySQL-backed session store, so every worker
 * shares authentication state.
 */
module.exports = {
  apps: [
    {
      name: 'tiga-pilar',
      script: 'src/server.js',
      cwd: __dirname,
      instances: process.env.PM2_INSTANCES || 'max',
      exec_mode: 'cluster',
      watch: false,
      autorestart: true,
      max_memory_restart: '400M',
      restart_delay: 3000,
      max_restarts: 10,
      min_uptime: '20s',
      wait_ready: true,
      listen_timeout: 15000,
      kill_timeout: 12000,
      // Listens on 127.0.0.1:3005 only; Nginx is the public entry point
      // (deployment/nginx/3pilar.conf proxies to this port).
      env: {
        NODE_ENV: 'development',
        APP_HOST: '127.0.0.1',
        APP_PORT: 3005,
      },
      env_production: {
        NODE_ENV: 'production',
        APP_HOST: '127.0.0.1',
        APP_PORT: 3005,
        TRUST_PROXY: 1,
      },
      error_file: './logs/pm2-error.log',
      out_file: './logs/pm2-out.log',
      merge_logs: true,
      time: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    },
  ],
};
