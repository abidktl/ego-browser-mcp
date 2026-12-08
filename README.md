# Ego Browser MCP Server (`ego-browser-mcp`)

A Model Context Protocol (MCP) server for **Citrolabs Ego Lite Chromium Browser**. It lets AI agents (Claude Code, Claude Desktop, Antigravity, Cursor, Windsurf, Claude Hub) directly inspect profiles, check authenticated logins (LinkedIn, Google, Facebook, Twitter/X, Instagram), search content, and run fast browser automations without cold CLI lock contention or token-heavy HTML dumps.

Compatible with **Windows**, **macOS**, and **Linux**.

---

## ✨ Features

- **`ego_list_profiles`**: List all configured Ego Lite browser profiles, profile IDs, and default profile status.
- **`ego_check_account`**: Instant check if a profile is currently logged into LinkedIn, Google, Facebook, Instagram, Twitter/X, YouTube, or custom platforms.
- **`ego_find_profile`**: Open any target profile (e.g. LinkedIn `in/username`) inside an authenticated profile and extract clean structured data (headline, location, about).
- **`ego_search_content`**: Perform real-time search queries on LinkedIn or Google directly through your authenticated browser session.
- **`ego_run_script`**: Run high-performance inline JavaScript automation snippets using the Ego Lite browser engine (`page.goto()`, `page.evaluate()`, `task.finish()`).

---

## 🛠️ Prerequisites

1. **Node.js**: Node.js 18+ installed on your system.
2. **Citrolabs Ego Lite**: Installed and initialized on your system.
   - **macOS / Linux**: Usually located at `~/.local/bin/ego-browser` or `/usr/local/bin/ego-browser`.
   - **Windows**: Installed via Citrolabs installer or added to your system `PATH` (typically in `%LOCALAPPDATA%\Programs\ego-browser\ego-browser.exe`).

> **Optional**: You can explicitly set the environment variable `EGO_BROWSER_PATH` if your Ego Lite binary is located in a custom path:
> - **Windows (PowerShell)**: `$env:EGO_BROWSER_PATH = "C:\Path\To\ego-browser.exe"`
> - **macOS / Linux**: `export EGO_BROWSER_PATH="/path/to/ego-browser"`

---

## 🚀 Installation & Build

### 1. Clone the repository
```bash
git clone https://github.com/abidktl/ego-browser-mcp.git
cd ego-browser-mcp
```

### 2. Install dependencies & build
```bash
npm install
npm run build
```

The compiled entrypoint will be available at `./dist/index.js`.

---

## ⚙️ Configuration

### 1. Claude Desktop

#### **Windows:**
Open `%APPDATA%\Claude\claude_desktop_config.json` and add:

```json
{
  "mcpServers": {
    "ego-browser": {
      "command": "node",
      "args": [
        "C:\\path\\to\\ego-browser-mcp\\dist\\index.js"
      ]
    }
  }
}
```

#### **macOS / Linux:**
Open `~/Library/Application Support/Claude/claude_desktop_config.json` (or `~/.config/Claude/claude_desktop_config.json`) and add:

```json
{
  "mcpServers": {
    "ego-browser": {
      "command": "node",
      "args": [
        "/absolute/path/to/ego-browser-mcp/dist/index.js"
      ]
    }
  }
}
```

---

### 2. Claude Code CLI

Add to your `~/.claude.json` under `"mcpServers"`:

```json
{
  "mcpServers": {
    "ego-browser": {
      "type": "stdio",
      "command": "node",
      "args": [
        "/path/to/ego-browser-mcp/dist/index.js"
      ]
    }
  }
}
```

Or run via the Claude Code CLI:
```bash
claude mcp add ego-browser node /path/to/ego-browser-mcp/dist/index.js
```

---

### 3. Gemini CLI / Antigravity

Add to `~/.gemini/config/mcp_config.json`:

```json
{
  "mcpServers": {
    "ego-browser": {
      "command": "node",
      "args": [
        "/path/to/ego-browser-mcp/dist/index.js"
      ]
    }
  }
}
```

---

## 🧰 Available Tools Reference

### `ego_list_profiles`
Lists all local browser profiles configured in Ego Lite.
- **Inputs**: None.
- **Example Output**:
  ```json
  [
    { "id": "Default", "name": "Your ego", "isDefault": false },
    { "id": "Profile 18", "name": "tanveer", "isDefault": false }
  ]
  ```

### `ego_check_account`
Quickly checks if a profile is logged into a platform.
- **Inputs**:
  - `profile` (string): Profile ID or name (e.g. `"Profile 18"`, `"Default"`).
  - `platform` (string): `"linkedin" | "google" | "facebook" | "instagram" | "twitter" | "youtube" | "custom"`.
  - `customUrl` (string, optional): Target URL if `platform` is `"custom"`.

### `ego_find_profile`
Opens an account profile (LinkedIn or other URLs) in the chosen profile and extracts headline, bio, location, and key details.
- **Inputs**:
  - `profile` (string): Profile ID or name.
  - `targetUrlOrHandle` (string): Profile URL or handle (e.g. `"in/tanveer"`).

### `ego_search_content`
Performs a search query on LinkedIn or Google using the active profile session.
- **Inputs**:
  - `profile` (string): Profile ID or name.
  - `query` (string): Search keywords.
  - `platform` (string, optional): `"linkedin"` (default) or `"google"`.

### `ego_run_script`
Executes custom automation inside the profile's page context.
- **Inputs**:
  - `profile` (string): Profile ID or name.
  - `scriptBody` (string): JavaScript automation body accessing `page` and `task`.

---

## 📄 License
MIT License. Created by [Mohammad Tanveer](https://github.com/abidktl).
