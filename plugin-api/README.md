This folder holds the typed contract for Project Ops plugins: `index.d.ts` describes the `ctx` object that `activate(ctx)` receives.
Plugin API version: 1. It rises only on a breaking change.
Read the plugin guide at `docs/guides/write-a-plugin.md` for how to build, install and enable one.

## `ctx.ai`

`ctx.ai` (typed as `PluginAi`) asks the model the owner set up in Settings > AI:

- `available()`: is AI switched on, with a profile for plugins.
- `profiles()`: the profiles as `{ id, name, model }`.
- `generate({ prompt, system?, profile?, maxOutputTokens? })`: one answer.
- `stream(options, onText)`: the answer in pieces; returns `{ done, stop }`.

It was added in Project Ops 0.14.0. The API version stays 1 because this only adds to `ctx`: a plugin that needs it sets `minAppVersion` to `"0.14.0"`, and one that can do without it checks that `ctx.ai` exists.

```js
export function activate(ctx) {
  async function summarise() {
    if (!ctx.ai || !(await ctx.ai.available())) return ctx.shell.toast("info", "Set up AI in Settings > AI first.");
    const open = (await ctx.tasks.list()).filter((t) => t.status !== "done");
    const answer = await ctx.ai.generate({
      system: "Summarise these tasks in two sentences.",
      prompt: open.map((t) => `- ${t.title} (${t.priority}, due ${t.due ?? "no date"})`).join("\n") || "No open tasks.",
    });
    ctx.shell.toast("success", answer);
  }
  ctx.commands.register({ id: "summary", label: "Summarise open tasks", run: () => {
    summarise().catch((e) => ctx.shell.toast("error", e.message));
  } });
}
```

Limits and privacy:

- A prompt is at most 200,000 characters. A plugin can run 2 streams at once, and the app runs 3 model calls at once.
- The owner's profile and key are used. A plugin never sees the key or the server's address.
- Every `generate` and `stream` sends its prompt to the owner's provider. Say what you send.
- There is no AI permission for each plugin: a code plugin already has the page's full trust.
