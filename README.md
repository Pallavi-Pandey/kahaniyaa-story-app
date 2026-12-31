# Kahaniyaa

Create stories in English, Hindi and Tamil from an idea, a picture or a few characters. Read them, or listen to them.

**Try it:** https://kahaniyaa.vercel.app

Visitors can make 3 stories without an account. After that they sign up, and their stories move into the account.

## Run it on your computer

You need Docker.

1. Create your settings file:
   ```bash
   cp .env.example .env
   ```
2. Fill in two values in `.env`:
   - `LLM_API_KEY`: a free key from [console.groq.com/keys](https://console.groq.com/keys)
   - `JWT_SECRET_KEY`: the output of `openssl rand -hex 32`
3. Start the app and open http://localhost:3000:
   ```bash
   docker compose -f docker-compose.microservices.yml up -d --build
   ```

## Put it online with Vercel

1. Import this repository at [vercel.com/new](https://vercel.com/new). Keep the root folder and the suggested settings.
2. In the project's **Storage** tab, add a free Neon Postgres database. This sets `DATABASE_URL`.
3. In **Settings → Environment Variables**, add `LLM_API_KEY` and a new `JWT_SECRET_KEY`.
4. Redeploy.

## Good to know

- **AI provider:** Groq by default. Any OpenAI-compatible API works, including Ollama on your own computer.
- **Reading aloud:** uses the browser's voices. For more natural voices, add `AZURE_SPEECH_KEY` and `AZURE_SPEECH_REGION` from a free [Azure Speech](https://portal.azure.com/) resource to `.env` or to Vercel's environment variables. If Azure fails or its allowance runs out, the browser's voices take over.
- **Tamil:** the AI still makes mistakes, so read those stories before you share them.
- **Forgotten passwords:** the app sends no email. The owner can set a new password:
  ```bash
  docker compose -f docker-compose.microservices.yml exec auth-service python main.py reset-password someone@example.com
  ```

All settings, including the daily limits, are explained in [.env.example](.env.example).

## Code

| Folder | What it is |
|---|---|
| `frontend/` | React app |
| `services/` | FastAPI services: gateway, accounts, stories, pictures, narration |
| `api/` | Runs those services as one function on Vercel |
| `backend/` | Older version, not used by the app |

To work on the frontend, start the app with Docker, then run `npm install && npm run dev` in `frontend/`.
