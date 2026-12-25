// config/config.js
// Reads the suite's configuration from environment variables.
// A local .env file is loaded when present; real environment variables win.
const fs = require("node:fs");
const path = require("node:path");

const envFile = path.join(__dirname, "..", ".env");
if (fs.existsSync(envFile)) {
    process.loadEnvFile(envFile);
}

const REQUIRED_VARS = ["BASE_URL", "ADMIN_USERNAME", "ADMIN_PASSWORD"];
const missingVars = REQUIRED_VARS.filter((name) => !(process.env[name] || "").trim());

if (missingVars.length > 0) {
    throw new Error(
        `Missing required environment variable(s): ${missingVars.join(", ")}. ` +
        "Copy .env.example to .env and fill in the values, or set them in your environment."
    );
}

module.exports = {
    baseUrl: process.env.BASE_URL.trim().replace(/\/+$/, ""),
    admin: {
        username: process.env.ADMIN_USERNAME.trim(),
        password: process.env.ADMIN_PASSWORD
    }
};
