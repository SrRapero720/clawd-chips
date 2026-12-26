![Clawd Chips board](docs/board.svg)

<p align="center" style="text-align: center;">
<a href="CHANGELOG.md"><img src="https://img.shields.io/badge/VERSION-2.0.0-e04e14?style=for-the-badge&labelColor=2d2d2d" alt="Version 2.0.0"></a>
<img src="https://img.shields.io/badge/CLAUDE%20CODE-2.1.358-d97757?style=for-the-badge&logo=claude&logoColor=white&labelColor=2d2d2d" alt="Tested on Claude Code 2.1.358">
<br><br>
<img src="https://img.shields.io/badge/CREATED%20BY-CLAUDE-34495e?style=for-the-badge" alt="Created by Claude">
<img src="https://img.shields.io/badge/PROMPTED%20BY-J--RAP-34495e?style=for-the-badge" alt="Prompted by J-RAP">
</p>

<h1 style="color: #EB622B;"><strong>🔌 OVERVIEW</strong></h1>

Clawd Chips is an animated theme for Claude: a circuit board behind your chat where Clawd works nonstop inside a chip
for every model. The model you talk to sits in the center, its agents wake up around it, and bits of light run between
them as fast as they think.

It brings its own orange colors, for dark and light mode. The board draws in the Code tab of the Claude desktop app.

<h1 style="color: #EB622B;"><strong>📦 INSTALL</strong></h1>

Pick one way, then start a new session and send it a message to see it. If you used `install.cmd` before
and want another way now, uninstall it first.

<h3 style="color: #EB622B;"><strong>🖥️ From the Claude app</strong></h3>

1. In a Code session, press **+** next to the message box, open **Plugins** and choose **Browse plugins** (**Add
   plugins** if you have none yet).
2. Press **Add plugin** (**Add** on some versions), choose **Add marketplace** and type `SrRapero720/clawd-chips`.
3. Find Clawd Chips and install it.

<h3 style="color: #EB622B;"><strong>⌨️ From a terminal</strong></h3>

```
claude plugin install clawd-chips --marketplace SrRapero720/clawd-chips
```

<h3 style="color: #EB622B;"><strong>💾 On Windows, without commands</strong></h3>

1. On this page, press **Code**, then **Download ZIP**.
2. Unzip it and open `install.cmd`.

The installer keeps its own copy in `.claude\mods\clawd-chips`, inside your user folder, so you can delete the
download.

<h2 style="color: #EB622B;"><strong>🔄 UPDATE</strong></h2>

```
claude plugin marketplace update clawd-chips
claude plugin update clawd-chips@clawd-chips
```

Then start a new session and send it a message.

If you used `install.cmd`, download the ZIP again and open the new one.

<h2 style="color: #EB622B;"><strong>🗑️ UNINSTALL</strong></h2>

```
claude plugin uninstall clawd-chips@clawd-chips
claude plugin marketplace remove clawd-chips
```

If you used `install.cmd`, delete `.claude\mods\clawd-chips` from your user folder too.

<h1 style="color: #EB622B;"><strong>🛠️ FEATURES</strong></h1>

<h3 style="color: #EB622B;"><strong>🧠 Chips</strong></h3>

- 🎯 Center socket for the model you talk to. Its chip slides in from the right, and slides out when you switch models
- 🧩 Adapters that fit smaller chips in the king size socket. Mythos and Fable need none
- 💤 Outer chips for Mythos / Fable, Opus, Sonnet and Haiku, from biggest to smallest. Asleep until an agent runs on
  that model, with only one faint dot on their bus
- 🔧 Small chips named after AI tools near the edges: MCP, API, SDK, CLI, LSP, RAG, GPU, HOOK and SKILL, plus two
  transistors. The model you talk to trades bits with them, faster while it works
- 👴 A tiny Opus 3 under the socket, retired. Its only track carries nothing

<h3 style="color: #EB622B;"><strong>💡 Bits</strong></h3>

- 🔁 While the model you talk to works, half the tracks of a bus send bits and the other half bring the answers back.
  While it waits for its agents, all of them run to the center. They slow down before turning around
- ⚡ Speed follows the thinking level: the higher, the faster. Every chip follows its own
- 🚇 Tracks near the edges always move. Some dive under others, so a bit goes in on one side and comes out later on the
  other. Some fold in a zigzag to delay the signal

<h3 style="color: #EB622B;"><strong>🚦 Signals</strong></h3>

- 🔥 Red heat: `ultrathink` or `ultracode` is on for that chip. Its bits also run x3 faster
- ✋ `HOLD` on a chip: a permission is waiting for you. It stays for up to 30 s
- ⭕ Ring on the center chip: the turn ended. A red ring on any chip means an error there
- 🔋 Amber light on the socket: a usage limit is at 85% or more

<h3 style="color: #EB622B;"><strong>📋 Command</strong></h3>

- 🔎 `/chips` lists the loops running now: the model you talk to and its agents, each with its thinking level

<h1 style="color: #EB622B;"><strong>🧩 COMPATIBILITY</strong></h1>

<table width="100%" style="width: 100%">
  <tr><th>Where</th><th>Board</th><th>Notes</th></tr>
  <tr><td>Claude desktop app, Code tab</td><td>✅</td><td>Tested on Windows with Claude Code 2.1.358</td></tr>
  <tr><td>Claude mobile app</td><td>⚠️</td><td>Made to draw there, not tested</td></tr>
  <tr><td>Terminals and editors</td><td>❌</td><td>They draw no themes. <code>/chips</code> still works</td></tr>
</table>

<h1 style="color: #EB622B;"><strong>⁉️ FAQ</strong></h1>

- **¿Why don't I see the board?**
  - *Start a new session and send it a message. The ones already open keep their old look*
- **¿Why does the board stand still?**
  - *The app holds it still when your computer draws it too slowly, when it runs without graphics acceleration, and
    when its **Motion** setting is **Reduced** or your system asks for less motion*
- **¿Does it spend tokens?**
  - *Almost none. It draws what the session already reports and never calls a model. Only `/chips` adds one word to
    the chat*
- **¿Does it send my data anywhere?**
  - *No. It has no network calls and it doesn't read your files*
- **¿Is it official?**
  - *No. It is a fan theme. Claude and Clawd belong to Anthropic*
- **¿Where do I report bugs?**
  - *On [GitHub Issues](../../issues)*

<h1 style="color: #EB622B;"><strong>💻 FOR DEVELOPERS</strong></h1>

- `clawd-chips/`: the theme and its tests
- `drafts/`: the layouts of the board
- `tools/`: what previews, draws and packs it. The commands are in [tools/README.md](tools/README.md)

<h1 style="color: #EB622B;"><strong>⚖️ LICENSE</strong></h1>

Clawd Chips is under the [_MIT License_](LICENSE.md). Copyright J-RAP.

Use it, change it and sell it, as long as you keep that notice. It doesn't cover the names and looks of Claude and
Clawd, which belong to Anthropic, nor `clawd-chips/hooks/make-colors.js`, which comes with Claude Code.
