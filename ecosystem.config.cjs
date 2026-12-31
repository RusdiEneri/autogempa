module.exports = {
  apps: [{
    name: "bmkg-monitor",
    script: "./src/daemon.js",
    autorestart: true,
    restart_delay: 5000,
    max_restarts: 20,
    env: { NODE_ENV: "production", FETCH_INTERVAL: "60000" },
  }],
};
