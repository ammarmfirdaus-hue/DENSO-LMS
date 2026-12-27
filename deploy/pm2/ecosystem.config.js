// ============================================================================
// DENSO-LMS — PM2 ecosystem (cluster mode) for horizontal Backend scaling
// ----------------------------------------------------------------------------
// Node.js runs single-threaded per process. PM2 cluster mode spawns one
// worker per CPU core behind nginx upstream `denso_backend`.
//
// Usage:
//   npm i -g pm2
//   pm2 start deploy/pm2/ecosystem.config.js
//   pm2 save && pm2 startup        # auto-start on host reboot
//   pm2 scale denso-backend 4      # scale workers up or down dynamically
//
// Multi-instance notes:
//   - Rate limits and presence caches are in-memory per worker; use Redis
//     (see docs/ARCHITECTURE.md) or nginx sticky sessions for shared state.
//   - SSE streams stay isolated safely per worker process.
// ============================================================================
module.exports = {
  apps: [
    {
      // --- Backend Admin/Teacher API (Node/Express) ------------------------
      name: 'denso-backend',
      cwd: __dirname + '/../../Backend-LMS-Admin-Teacher',
      script: 'src/server.js',
      // Spawn one worker per CPU core (or a fixed count such as 4).
      instances: 'max',
      exec_mode: 'cluster',
      // Distinct ports are not needed behind PM2 cluster load balancing.
      env: {
        NODE_ENV: 'production',
        HOST: '0.0.0.0',
        PORT: 3001
      },
      // Restart & observability
      autorestart: true,
      watch: false,                 // keep file watching off in production
      max_memory_restart: '512M',   // recycle worker if memory exceeds 512 MB
      // server.js drains connections cleanly on SIGTERM
      kill_timeout: 10000,
      // Logs
      error_file: '../../logs/backend-error.log',
      out_file: '../../logs/backend-out.log',
      merge_logs: true,
      time: true
    },

    // --- Student Portal (PHP) — optional PM2 entry -------------------------
    // PHP-FPM + nginx is recommended in production; uncomment if running via CLI:
    // {
    //   name: 'denso-student',
    //   cwd: __dirname + '/../../NATIVE-LMS-Student',
    //   script: 'index.php',
    //   interpreter: 'php',
    //   instances: 2,
    //   exec_mode: 'fork',
    //   env: { APP_ENV: 'production' }
    // }
  ]
};
