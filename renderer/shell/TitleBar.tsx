import type { ReactNode } from "react";
import { brand } from "../../shared/brand";
import type { ModeSetting } from "../../shared/settings";
import { Icon, type IconName } from "../components/common/Icon";
import { Popover } from "../components/common/Popover";
import { ThemeControls } from "../settings/ThemeControls";
import { IconButton } from "../components/common/IconButton";
import { Kbd } from "../components/common/Kbd";

const MODE_ICON: Record<ModeSetting, IconName> = { system: "monitor", light: "sun", dark: "moon" };

interface Props {
  /** The current view ("Settings", an app's name), shown after the wordmark. */
  name: string;
  mode: ModeSetting;
  /** Tooltip text per command id, from the command table. */
  hintOf(id: string): string;
  /** The palette command's key, from the command table. */
  paletteKey?: string;
  onPalette(): void;
  onSettings(): void;
  /** The wordmark: back to the home screen. */
  onHome(): void;
  /** True while Settings is open, so the settings button reads as "back". */
  inSettings: boolean;
  /** The menu button, between Appearance and Settings. */
  menu: ReactNode;
  /** The window buttons (render nothing on macOS or in fullscreen). */
  windowControls: ReactNode;
}

/** The window's title bar (the window has no OS frame): the wordmark, where you are, the command palette, mode, the menu, settings and the window buttons. */
export function TitleBar({ name, mode, hintOf, paletteKey, onPalette, onSettings, onHome, inSettings, menu, windowControls }: Props) {
  return (
    <header className="titlebar">
      <div className="titlebar-start">
        <button type="button" className="titlebar-wordmark" onClick={onHome} aria-label="Go home" title={hintOf("shell.home")}>
          {brand.name}<span className="titlebar-wordmark-stop" aria-hidden="true">.</span>
        </button>
        <span className="titlebar-name label">{name}</span>
      </div>
      <div className="titlebar-actions">
        <button type="button" className="titlebar-palette label" onClick={onPalette} title={hintOf("shell.palette")}>
          <Icon name="search" size={18} />
          <span>Search commands</span>
          {paletteKey && <Kbd k={paletteKey} />}
        </button>
        <Popover icon={MODE_ICON[mode]} label="Appearance" title={hintOf("shell.cycleMode")} openOnHover panelClassName="titlebar-appearance">
          <p className="titlebar-appearance-head label">Appearance</p>
          <ThemeControls compact />
        </Popover>
        {menu}
        <IconButton icon="settings" label={inSettings ? "Close settings" : hintOf("shell.settings")} active={inSettings} onClick={onSettings} />
        {windowControls}
      </div>
    </header>
  );
}
