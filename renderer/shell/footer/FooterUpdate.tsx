import { Icon } from "../../components/common/Icon";

/** The update notice in the footer: an accent button that opens the update dialog. Shown only while a release is worth pointing at. */
export function FooterUpdate({ label, onOpen }: { label: string; onOpen(): void }) {
  return (
    <button type="button" className="shell-footer-cell shell-footer-update label" title="View the update" onClick={onOpen}>
      <Icon name="package" size={14} />
      {label}
    </button>
  );
}
