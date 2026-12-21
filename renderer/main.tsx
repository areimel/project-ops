import { createRoot } from "react-dom/client";
import { App } from "./App";
import { themeRule } from "../shared/plugins/themes";
import { writeThemeStyle } from "./theme/themeStyle";
import "@fontsource/dm-sans/400.css";
import "@fontsource/dm-sans/500.css";
import "@fontsource/dm-sans/600.css";
import "@fontsource/dm-sans/700.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/ibm-plex-mono/600.css";
import "@fontsource/black-ops-one/400.css";
import "./theme/index.css";
import "./styles/index.css";
import "./shell/shell.css";

// Set before the first paint so the window never flashes the wrong theme (main passes it to the preload).
const initial = window.app.initialTheme;
document.documentElement.dataset.theme = initial.theme;
document.documentElement.dataset.mode = initial.mode;
document.documentElement.dataset.contrast = initial.contrast;
// A plugin theme: main sends its palette, so its rule exists before the page has asked for the plugins.
if (initial.tokens) writeThemeStyle(themeRule(initial.theme, initial.mode, initial.contrast, initial.tokens));

createRoot(document.getElementById("root")!).render(<App />);
