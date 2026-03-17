// Launches Electron with ELECTRON_RUN_AS_NODE unset.
// VS Code sets ELECTRON_RUN_AS_NODE=1 in its terminals (because VS Code itself
// is an Electron app). This makes Electron behave as plain Node.js, breaking
// require("electron"). This script spawns Electron with a clean env.
const { spawn } = require("child_process");
const electronPath = require("electron");

delete process.env.ELECTRON_RUN_AS_NODE;

const child = spawn(electronPath, ["."], {
  stdio: "inherit",
  env: process.env,
});

child.on("close", (code) => process.exit(code));
