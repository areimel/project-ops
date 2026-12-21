// The e2e fixture plugin: one screen with saved data, a screen command, a global command and a settings section.
// Plain createElement calls only: no JSX, no imports.
export function activate(ctx) {
  const h = ctx.React.createElement;
  const { useEffect, useState } = ctx.React;

  function Screen() {
    const [saved, setSaved] = useState("loading");
    useEffect(() => {
      let alive = true;
      ctx.data.load().then((v) => { if (alive) setSaved(JSON.stringify(v)); });
      return () => { alive = false; };
    }, []);
    const save = () => ctx.data.save({ greeting: "hi" }).then(() => setSaved(JSON.stringify({ greeting: "hi" })));
    return h("div", { className: "hello-screen" },
      h("h1", null, "Hello screen"),
      h("p", null, `Saved: ${saved}`),
      h(ctx.ui.Button, { onClick: save }, "Save hello"));
  }

  ctx.screens.register({
    name: "Hello",
    icon: "code",
    summary: "Fixture screen",
    component: Screen,
    commands: [{ id: "wave", label: "Wave", keys: ["w"], run: () => ctx.shell.toast("info", "Waved") }],
  });
  ctx.commands.register({ id: "ping", label: "Ping hello", run: () => ctx.shell.toast("info", "Pong") });
  ctx.settings.registerSection({ title: "Hello settings", component: () => h("p", null, "Hello settings body") });
}
