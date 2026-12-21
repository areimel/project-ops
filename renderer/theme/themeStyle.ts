// The one <style> element that holds the rules of every plugin theme variant. Only CSS built by
// shared/plugins/themes.ts (`themeRule`, `themeCss`, which validate every ref and #rrggbb value) goes in.
const STYLE_ID = "app-plugin-themes";

export function writeThemeStyle(css: string): void {
  let el = document.getElementById(STYLE_ID);
  if (!el) {
    el = document.createElement("style");
    el.id = STYLE_ID;
    document.head.appendChild(el);
  }
  if (el.textContent !== css) el.textContent = css;
}
