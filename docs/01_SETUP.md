# Setup guide (Windows)

## Requirements
- **MySQL 8.0.16 or newer** (the schema uses CHECK constraints, triggers and generated columns) and MySQL Workbench
- **Node.js** current LTS (version 22 or newer). Check with `node -v`
- A browser. The AI assistant is optional and needs a free Groq API key

## 1. Create the database
1. Open MySQL Workbench and connect to your local server.
2. Open `database/job_portal_Final.sql` and run the whole script (the lightning-bolt button).
3. This creates the `job_portal` database with all tables, triggers, procedures, views and demo data (60 users, 15 companies, jobs, applications, payments, tickets). Running it again wipes the database and starts fresh, which is the way to reset the demo data.

## 2. Start the backend
Open a terminal in `backend/backend`.

```
npm install
copy /Y .env.example .env
notepad .env
```
In `.env` set `DB_PASSWORD` to your MySQL password (and `DB_USER` if it is not `root`). Save the file, then:

```
npm run reset-passwords
npm run dev
```
- `reset-passwords` is a **development-only** helper: the generated demo users have unknown passwords, so it gives every account the password `Password123!`.
- Check `http://localhost:3000/api/health`. It must show `"database":"connected"`.

## 3. Start the frontend
Open a second terminal in `frontend/frontend`.

```
npm install
npm run dev
```
Open `http://localhost:5173`.

## .env reference (`backend/backend/.env`)
| Variable | Default | Meaning |
|---|---|---|
| `PORT` | 3000 | API port |
| `DB_HOST`, `DB_PORT` | localhost, 3306 | MySQL server |
| `DB_USER`, `DB_PASSWORD` | root, empty | MySQL login |
| `DB_NAME` | job_portal | Database name |
| `FRONTEND_ORIGIN` | http://localhost:5173 | The only browser origin allowed by CORS |
| `SESSION_DAYS` | 7 | How long a login stays valid |
| `REVOKE_SESSIONS_ON_START` | true | End all sessions whenever the API starts, so restarts log everyone out. Set `false` in production |
| `GROQ_API_KEY` | empty | Enables the AI assistant. Without it the chat answers that it is not configured |
| `GROQ_MODEL` | qwen/qwen3.8-27b | Groq model used by the assistant |
| `NODE_ENV` | unset | `production` disables the demo payment-failure switch and refuses `reset-passwords` |

Never commit `.env`. It is listed in `.gitignore`.

## Optional: AI assistant
Create a free key at the Groq console, put it in `GROQ_API_KEY`, then **restart the backend** (the file is only read at startup).

## Troubleshooting
| Symptom | Cause and fix |
|---|---|
| `Copy-Item is not recognized` | You are in Command Prompt, not PowerShell. Use `copy /Y .env.example .env` |
| `running scripts is disabled` in PowerShell | Run once: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, or use Command Prompt |
| `Access denied for user 'root'@'localhost'` | Wrong `DB_PASSWORD` (or `DB_USER`). Use the password you type into MySQL Workbench. A password containing `#` must be wrapped in double quotes |
| `Unknown database 'job_portal'` | The SQL script was not run. Run `database/job_portal_Final.sql` in Workbench |
| Home page shows no jobs | The backend cannot reach MySQL. Check the backend terminal and the health URL |
| Job deadlines already passed | Demo deadlines are relative to the generation date. Re-run the SQL script or post new jobs |
| Logged out after the backend restarts | Intended (`REVOKE_SESSIONS_ON_START`). Set it to `false` to keep sessions |
| Two users at once in one browser | A browser profile holds one login. Use a private window or a second browser for the other user |
| Port 3000 or 5173 busy | Close the other process, or change `PORT` and the Vite port |
