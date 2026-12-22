import { DEFAULT_APP_ICON, isAppIconId, type AppIconId } from "./appIcon";
import { brand } from "./brand";
import { isObject } from "./collections/heal";
import { isRecordId } from "./collections/base";
import { text } from "./collections/heal";
import { NEWS_AGENT_LIMITS } from "./ai/newsAgent";
import { healAiRoles, type AiRoleMap } from "./ai/roles";
import { healFeatures, type FeatureOverrides } from "./features";
import { healCategoryCodes } from "./projects/serial";
import { isEditorId, isTerminalId, type EditorId, type TerminalId } from "./launchers";
import { DEFAULT_THEME, isBuiltinTheme, isContrast, isThemeRef, type Contrast, type ThemeRef } from "./theme";
import { isVersion } from "./update";

export type ModeSetting = "system" | "light" | "dark";
export interface Settings {
  lightTheme: ThemeRef;      // from shared/theme.ts; used while the mode in force is light
  darkTheme: ThemeRef;       // used while the mode in force is dark; a plugin reference is kept while the plugin is missing
  mode: ModeSetting;
  lightContrast: Contrast;   // "soft" or "hard", used while the mode in force is light
  darkContrast: Contrast;
  accent: string | null;     // ^#[0-9a-f]{6}$ override of --accent, null = theme accent
  closeToTray: boolean;      // default false
  editor: EditorId | null;   // shared/launchers.ts id; null = the first one installed
  terminal: TerminalId | null;
  usageRefreshHours: number; // integer 0..168, hours between usage refreshes; 0 = off
  categoryCodes: Record<string, string>; // per-category serial code overrides keyed by categoryKey; {} = all auto
  newsRefreshMinutes: number; // integer 0 or 5..1440, minutes between news refreshes; 0 = off
  newsStrip: boolean;        // the scrolling news strip in the footer; default true
  autoScan: boolean;         // rescan the scan folders on a schedule; default true
  autoScanMinutes: number;   // integer 1..1440, minutes between automatic scans; kept while autoScan is off
  appIcon: AppIconId;        // shared/appIcon.ts: the window, tray and (packaged Linux) dock icon; default charcoal
  updateCheck: boolean;      // look for a newer release once a day; default true (Settings > About)
  updateSkippedVersion: string;   // a release the owner chose to skip (isVersion), "" = none; a newer one shows again
  features: FeatureOverrides;   // shared/features.ts: the owner's overrides only; {} = every default
  aiDefaultProfile: string | null;   // an AI profile id; null (or a removed one) = the first profile
  aiRoles: AiRoleMap;        // shared/ai/roles.ts: a profile per role; a role without one uses the default
  aiNewsTriage: boolean;     // score new news items after each news refresh; default true
  aiNewsInterests: string;   // the owner's own words on what news matters; at most 1000 characters
  aiNewsReportHour: number;  // integer 0..23, the local hour from which the daily report is written; default 7
}
// file settings.json = { version, values }. Adding a key with a default needs no bump: an older file simply
// lacks it and heals to the default. Bump only when a stored key changes meaning, with a migration here.
export const SETTINGS_VERSION = 1;

const MODES: readonly ModeSetting[] = ["system", "light", "dark"];
const HEX = /^#[0-9a-fA-F]{6}$/;

export function defaultSettings(): Settings {     // themes/mode from brand
  const theme = DEFAULT_THEME;
  return {
    lightTheme: theme, darkTheme: theme,
    mode: brand.defaultMode,
    lightContrast: "hard", darkContrast: "hard",
    accent: null, closeToTray: false,
    editor: null, terminal: null,
    usageRefreshHours: 6,
    categoryCodes: {},
    newsRefreshMinutes: 30, newsStrip: true,
    autoScan: true, autoScanMinutes: 15,
    appIcon: DEFAULT_APP_ICON,
    updateCheck: true, updateSkippedVersion: "",
    features: {},
    aiDefaultProfile: null, aiRoles: {},
    aiNewsTriage: true, aiNewsInterests: "", aiNewsReportHour: 7,
  };
}

/** Keeps only the keys whose value is valid, so a patch and a stored file share one rule set. */
export function healSettingsPatch(raw: unknown): Partial<Settings> {
  const out: Partial<Settings> = {};
  if (!isObject(raw)) return out;
  // A legacy single `theme` fills whichever per-mode key the input does not itself carry validly.
  if (isThemeRef(raw.lightTheme)) out.lightTheme = raw.lightTheme;
  else if (isBuiltinTheme(raw.theme)) out.lightTheme = raw.theme;
  if (isThemeRef(raw.darkTheme)) out.darkTheme = raw.darkTheme;
  else if (isBuiltinTheme(raw.theme)) out.darkTheme = raw.theme;
  if (MODES.includes(raw.mode as ModeSetting)) out.mode = raw.mode as ModeSetting;
  if (isContrast(raw.lightContrast)) out.lightContrast = raw.lightContrast;
  if (isContrast(raw.darkContrast)) out.darkContrast = raw.darkContrast;
  if (raw.accent === null) out.accent = null;
  else if (typeof raw.accent === "string" && HEX.test(raw.accent)) out.accent = raw.accent.toLowerCase();
  if (typeof raw.closeToTray === "boolean") out.closeToTray = raw.closeToTray;
  if (raw.editor === null || isEditorId(raw.editor)) out.editor = raw.editor;
  if (raw.terminal === null || isTerminalId(raw.terminal)) out.terminal = raw.terminal;
  if (typeof raw.usageRefreshHours === "number" && Number.isInteger(raw.usageRefreshHours) && raw.usageRefreshHours >= 0 && raw.usageRefreshHours <= 168) {
    out.usageRefreshHours = raw.usageRefreshHours;
  }
  if (isObject(raw.categoryCodes)) out.categoryCodes = healCategoryCodes(raw.categoryCodes);
  if (typeof raw.newsRefreshMinutes === "number" && Number.isInteger(raw.newsRefreshMinutes) && (raw.newsRefreshMinutes === 0 || raw.newsRefreshMinutes >= 5) && raw.newsRefreshMinutes <= 1440) {
    out.newsRefreshMinutes = raw.newsRefreshMinutes;
  }
  if (typeof raw.newsStrip === "boolean") out.newsStrip = raw.newsStrip;
  if (typeof raw.autoScan === "boolean") out.autoScan = raw.autoScan;
  if (typeof raw.autoScanMinutes === "number" && Number.isInteger(raw.autoScanMinutes) && raw.autoScanMinutes >= 1 && raw.autoScanMinutes <= 1440) {
    out.autoScanMinutes = raw.autoScanMinutes;
  }
  if (isAppIconId(raw.appIcon)) out.appIcon = raw.appIcon;
  if (typeof raw.updateCheck === "boolean") out.updateCheck = raw.updateCheck;
  if (raw.updateSkippedVersion === "" || isVersion(raw.updateSkippedVersion)) out.updateSkippedVersion = raw.updateSkippedVersion;
  if (isObject(raw.features)) out.features = healFeatures(raw.features);
  if (raw.aiDefaultProfile === null || isRecordId(raw.aiDefaultProfile)) out.aiDefaultProfile = raw.aiDefaultProfile;
  if (isObject(raw.aiRoles)) out.aiRoles = healAiRoles(raw.aiRoles);
  if (typeof raw.aiNewsTriage === "boolean") out.aiNewsTriage = raw.aiNewsTriage;
  if (typeof raw.aiNewsInterests === "string") out.aiNewsInterests = text(raw.aiNewsInterests, NEWS_AGENT_LIMITS.interests);
  if (typeof raw.aiNewsReportHour === "number" && Number.isInteger(raw.aiNewsReportHour) && raw.aiNewsReportHour >= 0 && raw.aiNewsReportHour <= 23) {
    out.aiNewsReportHour = raw.aiNewsReportHour;
  }
  return out;
}

/**
 * What a parsed settings.json is: usable (`ok`, including a bare values object), written by a newer
 * version (`newer`: read defaults, never overwrite), or not settings at all (`damaged`).
 */
export function classifySettingsFile(raw: unknown): "ok" | "newer" | "damaged" {
  if (!isObject(raw)) return "damaged";
  if (!isObject(raw.values)) return "values" in raw || "version" in raw ? "damaged" : "ok";
  if (typeof raw.version !== "number") return "damaged";
  return raw.version > SETTINGS_VERSION ? "newer" : "ok";
}

/**
 * Accepts the stored envelope `{ version, values }` or a bare values object. A file written by a newer
 * version (higher `version`) is not understood and gives the defaults; missing or bad keys get defaults.
 */
export function healSettings(raw: unknown): Settings {
  let values: unknown = raw;
  if (isObject(raw) && isObject(raw.values)) {
    if (typeof raw.version !== "number" || raw.version > SETTINGS_VERSION) return defaultSettings();
    values = raw.values;
  }
  return { ...defaultSettings(), ...healSettingsPatch(values) };
}
