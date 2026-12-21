import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";
import { brand } from "../../shared/brand";
import { Spinner } from "../components/common/Spinner";
import { ToastHost, useToasts } from "../components/common/Toast";
import { useWindowState } from "../hooks/useWindowState";
import { onSettingsSaveFailed, useSetting } from "../hooks/useSettings";
import { useTheme } from "../theme/useTheme";
import { CREDITS } from "../utils/credits";
import { IS_MAC } from "../utils/platform";
import { CommandPalette } from "./CommandPalette";
import { ErrorBoundary } from "./ErrorBoundary";
import { ShellProvider, type ShellApi, type ShellInternals, type TitleInfo } from "./ShellContext";
import { ShortcutHelp } from "./ShortcutHelp";
import { AppMenu } from "./AppMenu";
import { Sidebar } from "./Sidebar";
import { useNewsStripModel } from "./ShellNewsStrip";
import { ShellFooter } from "./footer/ShellFooter";
import { footerModel } from "./footer/footerModel";
import { SidebarActions } from "./SidebarActions";
import { useNavBadges } from "./useNavBadges";
import { isCollapsed, loadSidebarState, saveSidebarState } from "./sidebarState";
import { WindowControls } from "./WindowControls";
import { TitleBar } from "./TitleBar";
import { activeCommands, hintFor, keyFor } from "./commandTable";
import { createHandlerRegistry } from "./handlerRegistry";
import { fire } from "./ipcSafe";
import { useConfirm } from "./useConfirm";
import { useShellCommands } from "./useShellCommands";
import { useShellEvents } from "./useShellEvents";
import { useSettingsEscape } from "./useSettingsEscape";
import { useShellNav } from "./useShellNav";
import { useUpdateNotice } from "./update/useUpdateNotice";
import { PluginHost } from "../plugins/PluginHost";
import { usePluginCommands, useApps } from "./registry/appRegistry";
import { usePluginHandlers } from "./registry/usePluginHandlers";

const SettingsScreen = lazy(() => import("../settings/SettingsScreen").then((m) => ({ default: m.SettingsScreen })));

/** The frame: title bar, the app or Settings, and the footer with the news strip and the status cells. */
export function AppShell() {
  useTheme();
  const toasts = useToasts();
  const confirm = useConfirm();
  const { route, navigate, setGuard, guardMessage } = useShellNav(confirm.confirm);
  const [registry] = useState(createHandlerRegistry);
  const [titleInfo, setTitleInfo] = useState<TitleInfo | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [mode] = useSetting("mode");
  const win = useWindowState();
  const [collapsed, setCollapsed] = useState(() => isCollapsed(loadSidebarState(), window.innerWidth));
  const toggleSidebar = useCallback(() => {
    setCollapsed((c) => { saveSidebarState({ collapsed: !c }); return !c; });
  }, []);

  // A settings change that main could not save is not made; the owner is told here, whichever screen asked.
  useEffect(() => onSettingsSaveFailed((message) => toasts.push("error", message)), [toasts.push]);

  const badges = useNavBadges();
  const newsStrip = useNewsStripModel();

  const apps = useApps();
  const pluginCommands = usePluginCommands();
  const app = route.view === "app" ? apps.find((a) => a.id === route.appId) ?? null : null;
  const commands = useMemo(() => activeCommands(app, apps, pluginCommands), [app, apps, pluginCommands]);
  const update = useUpdateNotice({ registry, toast: toasts.push });
  const togglePalette = useCallback(() => setPaletteOpen((v) => !v), []);
  const toggleHelp = useCallback(() => setHelpOpen((v) => !v), []);

  useShellCommands({
    registry, commands, activeApp: app, apps, navigate, togglePalette, toggleHelp,
    commandsEnabled: !paletteOpen && !helpOpen && !confirm.open && !update.open,
  });
  useSettingsEscape(route.view === "settings" && !paletteOpen && !helpOpen && !confirm.open && !update.open, () => navigate({ type: "home" }));
  usePluginHandlers(registry, app, pluginCommands, toasts.push);
  useShellEvents({ navigate, confirm: confirm.confirm, guardMessage });

  const name = route.view === "settings" ? "Settings" : app?.name ?? brand.name;
  useEffect(() => { document.title = route.view === "settings" || app ? `${name} - ${brand.name}` : brand.name; }, [route.view, app, name]);

  const hintOf = useCallback((id: string) => hintFor(commands, id, IS_MAC), [commands]);
  // A link click drops a quick action still waiting for its screen (one a leave-guard cancelled).
  const openApp = useCallback((id: string) => { registry.clearPending(); navigate({ type: "open", appId: id }); }, [registry, navigate]);
  // A quick action: open the screen, then run its command once the screen has registered it.
  // Queued only once the move is made, so a leave-guard answered "Stay here" leaves nothing waiting.
  const runQuick = useCallback((appId: string, commandId: string) => {
    registry.clearPending();
    void navigate({ type: "open", appId }).then((moved) => { if (moved) registry.runWhenReady(commandId); });
  }, [registry, navigate]);
  const api = useMemo<ShellApi>(() => ({
    route, navigate, toast: toasts.push, confirm: confirm.confirm, hint: hintOf, openUpdate: update.openDialog,
  }), [route, navigate, toasts.push, confirm.confirm, hintOf, update.openDialog]);
  const internals = useMemo<ShellInternals>(() => ({ registry, setTitleInfo, setGuard }), [registry, setGuard]);

  const logError = (e: Error) => fire(() => window.app.invoke("log:write", "error", `${app?.plugin ? `plugin ${app.plugin}: ` : ""}${name}: ${e.stack ?? e.message}`.slice(0, 2000)), "Writing the log");
  const appIds = useMemo(() => apps.map((a) => a.id), [apps]);
  const runnable = paletteOpen ? commands.filter((c) => registry.has(c.id)) : [];

  const Screen = app ? app.component : SettingsScreen;
  const content = (
    <ErrorBoundary resetKey={app?.id ?? "settings"} onError={logError}>
      <Suspense fallback={<div className="app-root shell-loading"><Spinner label={`Loading ${name}`} /></div>}><Screen /></Suspense>
    </ErrorBoundary>
  );

  return (
    <ShellProvider api={api} internals={internals}>
      <PluginHost />
      <div className="shell" data-view={route.view} data-window-focused={win.focused} data-platform={window.app.platform} data-sidebar={collapsed ? "folded" : "open"} data-news={newsStrip ? "on" : "off"}>
        <TitleBar
          name={name} mode={mode} hintOf={hintOf} paletteKey={keyFor(commands, "shell.palette")} onPalette={togglePalette}
          onSettings={() => navigate({ type: route.view === "settings" ? "home" : "settings" })}
          onHome={() => navigate({ type: "home" })} inSettings={route.view === "settings"}
          menu={<AppMenu registry={registry} activeApp={app} maximized={win.maximized} onAbout={() => navigate({ type: "settings", page: "about" })} />}
          windowControls={<WindowControls state={win} />}
        />
        <Sidebar
          apps={apps} activeApp={app?.id ?? null} onOpenApp={openApp}
          hintOf={hintOf} collapsed={collapsed} onToggle={toggleSidebar} badges={badges}
        >
          <SidebarActions appIds={appIds} collapsed={collapsed} hintOf={hintOf} onRun={runQuick} />
        </Sidebar>
        <main className="shell-content" id="content">{content}</main>
        <ShellFooter news={newsStrip} model={footerModel(route, titleInfo ?? {}, CREDITS.version)} update={update.cell} />
        {paletteOpen && <CommandPalette commands={runnable} onRun={(id) => registry.run(id)} onClose={() => setPaletteOpen(false)} />}
        {helpOpen && <ShortcutHelp commands={commands} onClose={() => setHelpOpen(false)} />}
        {update.node}
        {confirm.node}
        <ToastHost items={toasts.items} onDismiss={toasts.dismiss} />
      </div>
    </ShellProvider>
  );
}
