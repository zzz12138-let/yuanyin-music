/**
 * PM2 进程配置：单实例 + 崩溃自动重启 + 日志按天分割
 * 启动：pm2 start ecosystem.config.js
 */
module.exports = {
  apps: [
    {
      name: 'yuanyin-music',
      script: 'src/index.js',
      cwd: __dirname,
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: '500M',
      watch: false,
      time: true,
      merge_logs: true,
      out_file: 'logs/pm2-out.log',
      error_file: 'logs/pm2-error.log',
      env: {
        NODE_ENV: 'production',
      },
    },
  ],
};
