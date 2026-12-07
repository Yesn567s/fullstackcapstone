// src/server.js
// Entry point – starts the Express app
// ---------------------------------------------------------------
const app = require("./app");
// const { runStartupMigrations } = require('./config/migrations');

const PORT = process.env.PORT || 4000;

runStartupMigrations().finally(() => {
  app.listen(PORT, () => {
    console.log(`🚀 API server listening on http://localhost:${PORT}`);
  });
});
