// `ctx.ui`: the common components a plugin may use. Anything not listed here is not API.
import { createElement, type ComponentProps, type ReactNode } from "react";
import { Badge } from "../components/common/Badge";
import { Button } from "../components/common/Button";
import { Card, CardBody, CardFooter, CardHeader } from "../components/common/Card";
import { Checkbox } from "../components/common/Checkbox";
import { Dropdown } from "../components/common/Dropdown";
import { EmptyState } from "../components/common/EmptyState";
import { Field } from "../components/common/Field";
import { Icon, ICON_NAMES, type IconName } from "../components/common/Icon";
import { IconButton } from "../components/common/IconButton";
import { SectionHead } from "../components/common/SectionHead";
import { Spinner } from "../components/common/Spinner";
import { Switch } from "../components/common/Switch";
import { TextArea } from "../components/common/TextArea";
import { TextField } from "../components/common/TextField";
import { Toolbar } from "../components/common/Toolbar";

const NAMES = new Set<string>(ICON_NAMES);
/** An icon name a plugin typed: unknown names fall back instead of crashing the screen. */
const icon = (name: unknown, fallback: IconName = "code"): IconName => (typeof name === "string" && NAMES.has(name) ? (name as IconName) : fallback);
const optIcon = (name: unknown): IconName | undefined => (name === undefined || name === null ? undefined : icon(name));

type ButtonProps = Omit<ComponentProps<typeof Button>, "icon"> & { icon?: string };
type IconButtonProps = Omit<ComponentProps<typeof IconButton>, "icon"> & { icon: string };
type EmptyProps = Omit<ComponentProps<typeof EmptyState>, "icon"> & { icon?: string };
type DropdownProps<T extends string | number> = Omit<ComponentProps<typeof Dropdown<T>>, "icon"> & { icon?: string };

export const uiKit = {
  Button: (p: ButtonProps): ReactNode => createElement(Button, { ...p, icon: optIcon(p.icon) }),
  IconButton: (p: IconButtonProps): ReactNode => createElement(IconButton, { ...p, icon: icon(p.icon) }),
  Icon: (p: { name: string; size?: number }): ReactNode => createElement(Icon, { name: icon(p.name), size: p.size }),
  Badge,
  Card,
  CardHeader,
  CardBody,
  CardFooter,
  EmptyState: (p: EmptyProps): ReactNode => createElement(EmptyState, { ...p, icon: optIcon(p.icon) }),
  Field,
  TextField,
  TextArea,
  Switch,
  Checkbox,
  Dropdown: <T extends string | number>(p: DropdownProps<T>): ReactNode =>
    createElement(Dropdown<T>, { ...p, icon: optIcon(p.icon) } as ComponentProps<typeof Dropdown<T>>),
  SectionHead,
  Toolbar,
  Spinner,
  iconNames: ICON_NAMES as readonly string[],
};

export type UiKit = typeof uiKit;
