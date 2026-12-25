# Chatterbox

WhatsApp-style messenger with real accounts, live chat, reactions, read ticks, voice and video calls, and an iOS "Liquid Glass" look. No npm dependencies. Needs Node 18 or newer.

## What it does

- Sign up and log in with a username and password (passwords are hashed with scrypt; sessions use an HttpOnly cookie).
- People tab searches every registered account by name or @username.
- One-to-one chat in real time, replies, emoji reactions, delete for everyone, typing indicator, unread badges, read ticks, online and last seen.
- Voice and video calls between two people, with mute and camera toggle, ring, accept, decline, busy, missed and a call history. Audio and video go directly between the two phones (WebRTC). The server only passes the setup messages.
- Settings in the Me tab: theme, reduced glass effects, online status and read receipt privacy, blocked people, edit profile, change password, delete account.
- Installable on iPhone: open the site in Safari, tap Share, then Add to Home Screen.

## Run it on your computer

    node server.js

Open http://localhost:3000. Calls and microphone access only work on https or on localhost, so to test with a phone use a tunnel, for example:

    npx cloudflared tunnel --url http://localhost:3000

## Put it online (free tiers work)

The site must be served over https for calls to work. Every option below gives you https automatically.

**Render** (simplest): create a new Web Service from a GitHub repo containing this folder. Runtime: Node. Build command: leave empty. Start command: `node server.js`. Add a Disk mounted at `/data` and set the environment variable `DATA_DIR=/data` so accounts and chats survive restarts. Without a disk, data is erased on every deploy.

**Fly.io**: run `fly launch` in this folder (it picks up the Dockerfile), then `fly volumes create data --size 1` and add to fly.toml:

    [mounts]
      source = "data"
      destination = "/data"

**Railway**: deploy the repo (it uses the Dockerfile), add a Volume mounted at `/data`.

## Environment variables

| Name | Purpose | Default |
| --- | --- | --- |
| PORT | Port to listen on | 3000 |
| DATA_DIR | Folder for db.json (accounts, chats, calls) | ./data |
| ICE_SERVERS | JSON list of STUN/TURN servers for calls | Google public STUN |
| GIPHY_KEY | Optional. Turns on GIF search (free key from developers.giphy.com). Without it you can still paste GIPHY or Tenor GIF links | off |
| ANTHROPIC_API_KEY | Optional. Makes CharAi answer with Claude. Without it CharAi runs in a small built-in basic mode (jokes, time, coin, dice, maths) | basic mode |
| AI_MODEL | Optional. Claude model CharAi uses | claude-haiku-5-5 |

## If calls connect on Wi-Fi but fail on mobile data

Some mobile networks block direct phone to phone connections. Add a TURN relay. Free options: Metered.ca or Cloudflare Calls. Then set for example:

    ICE_SERVERS=[{"urls":"stun:stun.l.google.com:19302"},{"urls":"turn:YOUR_TURN_HOST:443?transport=tcp","username":"USER","credential":"PASS"}]

## Limits

- Data is one JSON file, which is fine for friends and family (hundreds of people), not for thousands.
- Two-person calls only. No group chats, images, voice notes or push notifications when the app is closed yet.
- Messages are stored unencrypted on your server, so only host it somewhere you trust.


## What's new
- Classic white and green look by default. Me, then Appearance, then Liquid Glass (Beta) switches to the glass look.
- Emoji picker next to the message box.
- Message yourself (People, top row): notes to self, echoed back.

## Alerts when the app is closed

Chatterbox can send a notification for incoming calls and messages when the app is closed (web push).
- On iPhone: open the site in Safari, tap Share, Add to Home Screen, open Chatterbox from the Home Screen, then turn on alerts when asked (or in Me, Settings, Notifications). iOS 16.4 or newer.
- iPhone shows a normal notification, not the full-screen call screen that WhatsApp has. A web app cannot use the phone's call screen. Tap the notification and the call screen opens in the app.
- Keys are made automatically. To keep alerts working after a restart, set VAPID_PUBLIC and VAPID_PRIVATE to the values you want to keep (optional).
- On Render's free plan the server sleeps after 15 minutes without visits, which also resets saved accounts. A paid plan with a disk keeps them.
