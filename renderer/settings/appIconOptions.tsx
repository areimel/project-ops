import { APP_ICONS, type AppIconId } from "../../shared/appIcon";
import type { SegmentOption } from "../components/common/Segmented";

// The exported SVG masters (scripts/make-icons.mjs writes assets/app-icon/<id>.svg from shared/appIcon.ts).
const FILES = import.meta.glob<string>("../../assets/app-icon/*.svg", { eager: true, query: "?url", import: "default" });
const urlOf = (id: AppIconId): string | undefined => FILES[`../../assets/app-icon/${id}.svg`];

/** One option per app icon, each with its preview; the picker in Settings and the styleguide both use it. */
export const APP_ICON_OPTIONS: SegmentOption<AppIconId>[] = APP_ICONS.map((v) => {
  const url = urlOf(v.id);
  return { value: v.id, label: v.label, media: url ? <img src={url} alt="" width={40} height={40} /> : undefined };
});
