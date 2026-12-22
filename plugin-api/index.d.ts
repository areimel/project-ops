// Project Ops plugin API, version 1. A plugin's main.js is an ES module that exports `activate(ctx)`
// and, optionally, `deactivate()`. `ctx` is the only supported way to reach the app.
// `window.app` is not part of this API: it is reachable from plugin code but may change in any release.
import type {
  ButtonHTMLAttributes, ComponentType, HTMLAttributes, InputHTMLAttributes, ReactNode, TextareaHTMLAttributes,
} from "react";
import type * as ReactNamespace from "react";

export type Disposer = () => void;
export type ToastKind = "info" | "success" | "error";
export type ShellNavigateTarget = "home" | "settings" | { app: string; record?: string };

/** A screen's own command: active only while the screen is shown, as `<pluginId>.<id>`. Keys that the app or another command already uses are dropped. */
export interface PluginScreenCommand { id: string; label: string; keys?: string[]; run(): void }
/** A command for the palette, on every screen, as `<pluginId>.<id>`. It has no keys. */
export interface PluginCommand { id: string; label: string; run(): void }

export interface PluginScreen {
  name: string;
  /** A Pixelarticons name from `ctx.ui.iconNames`; anything else shows the package icon. (The `icon` props of `ctx.ui` components fall back to the code icon instead.) */
  icon: string;
  summary: string;
  component: ComponentType;
  commands?: PluginScreenCommand[];
}
export interface PluginSettingsSection { title: string; component: ComponentType }

/** The fields of a project a plugin may read. */
export interface PluginProject {
  id: string; name: string; description: string | null; category: string; tags: string[];
  status: "active" | "paused" | "archived"; pinned: boolean; missing: boolean;
  serial: string; folder: string; branch: string | null; lastCommitAt: number | null; dirty: boolean | null;
  stack: string[]; createdAt: number; updatedAt: number;
}
/** The fields of a task a plugin may read. */
export interface PluginTask {
  id: string; title: string; notes: string; status: "backlog" | "todo" | "doing" | "done";
  priority: "low" | "normal" | "high"; due: string | null; tags: string[]; projectId: string | null;
  createdAt: number; updatedAt: number;
}

export interface PluginListing<T> {
  list(): Promise<T[]>;
  /** Called with the new list after every change. Returns a function that stops listening. */
  onChange(cb: (list: T[]) => void): Disposer;
}

export interface PluginAiProfile { id: string; name: string; model: string }

export interface PluginAiRequest {
  /** What to ask. At most 200,000 characters; it is sent to the owner's provider. */
  prompt: string;
  /** Instructions for the model, at most 20,000 characters. Sent with the prompt. */
  system?: string;
  /** A profile id from `ai.profiles()`. Without it, the owner's profile for plugins is used. */
  profile?: string;
  /** A whole number from 1 to 200,000. Without it, the profile's own limit applies. */
  maxOutputTokens?: number;
}

export interface PluginAiStream {
  /** The whole text once the model has finished, or what had arrived when `stop` was called. Rejects on a failure. */
  done: Promise<string>;
  stop(): void;
}

/**
 * The owner's model, with the owner's profile and key. A plugin never sees the key or the server's address.
 * Every `generate` and `stream` sends its prompt to the owner's provider. Added in Project Ops 0.14.0: check
 * `ctx.ai` exists, or set `minAppVersion` to "0.14.0". At most 3 model calls run at once across the app.
 */
export interface PluginAi {
  /** True when AI is switched on and a profile is set up for plugins. */
  available(): Promise<boolean>;
  /** The owner's profiles: names only. */
  profiles(): Promise<PluginAiProfile[]>;
  /** One answer. Rejects with a readable message when AI is off, no profile is set up or the call fails. */
  generate(options: PluginAiRequest): Promise<string>;
  /**
   * The answer in parts: `onText` gets each new piece. At most 2 streams run per plugin; a third one's `done`
   * rejects. A running stream is stopped when the plugin is switched off, removed or updated.
   */
  stream(options: PluginAiRequest, onText: (text: string) => void): PluginAiStream;
}

export interface DropdownOption<T extends string | number> { value: T; label: string }

export interface PluginUi {
  Button(props: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "quiet" | "link" | "danger"; icon?: string }): ReactNode;
  IconButton(props: ButtonHTMLAttributes<HTMLButtonElement> & { icon: string; label: string; active?: boolean }): ReactNode;
  Icon(props: { name: string; size?: number }): ReactNode;
  Badge(props: {
    children: string; variant?: "outline" | "solid" | "quiet" | "tag"; onClick?: () => void; pressed?: boolean;
    count?: number; title?: string; className?: string;
  }): ReactNode;
  Card(props: HTMLAttributes<HTMLElement> & { as?: "article" | "section" | "div" | "li"; muted?: boolean; selected?: boolean }): ReactNode;
  CardHeader(props: { start?: ReactNode; end?: ReactNode; className?: string }): ReactNode;
  CardBody(props: HTMLAttributes<HTMLDivElement>): ReactNode;
  CardFooter(props: HTMLAttributes<HTMLDivElement>): ReactNode;
  EmptyState(props: { icon?: string; title: string; body?: string; action?: ReactNode }): ReactNode;
  Field(props: { label: string; hint?: string; htmlFor?: string; children: ReactNode }): ReactNode;
  TextField(props: Omit<InputHTMLAttributes<HTMLInputElement>, "onChange"> & {
    label: string; hideLabel?: boolean; value: string; onChange(v: string): void; onEnter?(): void;
    type?: "text" | "search" | "number" | "date" | "password"; invalid?: boolean; error?: string;
  }): ReactNode;
  TextArea(props: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "onChange"> & {
    label: string; hideLabel?: boolean; value: string; onChange(v: string): void; mono?: boolean; invalid?: boolean; error?: string;
  }): ReactNode;
  Switch(props: { checked: boolean; label: string; onChange(on: boolean): void; disabled?: boolean }): ReactNode;
  Checkbox(props: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "onChange" | "checked"> & {
    checked: boolean; label: string; onChange(checked: boolean): void; hideLabel?: boolean;
  }): ReactNode;
  Dropdown<T extends string | number>(props: {
    icon?: string; className?: string; label: string; options: DropdownOption<T>[]; selected: T;
    disabled?: boolean; buttonText?: string; onSelect(v: T): void; placement?: "below" | "above";
  }): ReactNode;
  SectionHead(props: { title: string; level?: 2 | 3 | 4; end?: ReactNode; id?: string; className?: string }): ReactNode;
  Toolbar(props: { label: string; children?: ReactNode; end?: ReactNode; className?: string; inset?: "page" }): ReactNode;
  Spinner(props: { label: string }): ReactNode;
  /** Every icon name `icon` props accept. */
  iconNames: readonly string[];
}

export interface PluginContext {
  plugin: { id: string; version: string };
  app: { version: string; apiVersion: number };
  /** The app's own React: use its hooks; do not bundle another copy. */
  React: typeof ReactNamespace;
  ui: PluginUi;
  screens: {
    /** One screen per plugin in this version: a second call throws. Returns a function that removes it. */
    register(screen: PluginScreen): Disposer;
  };
  commands: { register(command: PluginCommand): Disposer };
  settings: { registerSection(section: PluginSettingsSection): Disposer };
  data: {
    /** The plugin's one JSON value (at most 1 MB); null when nothing is saved. */
    load(): Promise<unknown>;
    save(value: unknown): Promise<void>;
  };
  shell: {
    toast(kind: ToastKind, message: string): void;
    confirm(options: { title: string; body?: string; confirmLabel: string; danger?: boolean }): Promise<boolean>;
    navigate(to: ShellNavigateTarget): Promise<boolean>;
  };
  projects: PluginListing<PluginProject>;
  tasks: PluginListing<PluginTask>;
  ai: PluginAi;
  /** Runs when the plugin is disabled, removed or updated, after `deactivate`, in reverse order. Returns a function that cancels it. */
  onDispose(fn: Disposer): Disposer;
}

/** The shape of main.js. */
export declare function activate(ctx: PluginContext): void | Promise<void>;
export declare function deactivate(): void | Promise<void>;
