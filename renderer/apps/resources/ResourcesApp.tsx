import { useEffect, useMemo, useState } from "react";
import { RESOURCE_LIMITS } from "../../../shared/resources/links";
import { SERVICE_LIMITS, isLiveProvider } from "../../../shared/usage/services";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { Mosaic, MosaicCell } from "../../components/common/Mosaic";
import { Spinner } from "../../components/common/Spinner";
import { useAttempt } from "../../hooks/useAttempt";
import { useFeatureFlags } from "../../hooks/useFeatures";
import { useResourceLinks } from "../../hooks/useResourceLinks";
import { useServices, useUsageRefreshState } from "../../hooks/useServices";
import { useCommandHandlers, useShell, useTitleInfo } from "../../shell/ShellContext";
import { LinkDialog } from "./LinkDialog";
import { NewsSection } from "./news/NewsSection";
import { NewsSourceDialog } from "./news/NewsSourceDialog";
import { NewsSourcesDialog } from "./news/NewsSourcesDialog";
import { useNewsWiring } from "./news/useNewsWiring";
import { knownGroups } from "./linksModel";
import { RenewalsPanel } from "./RenewalsPanel";
import { ResourceLinks } from "./ResourceLinks";
import { ResourcesPlate } from "./ResourcesPlate";
import { plateReadouts, renewalRows, sortServices, titleCount } from "./resourcesModel";
import { ServiceDialog, type ServiceChange } from "./ServiceDialog";
import { UsagePanel } from "./UsagePanel";
import "./resources.css";

/** Usage meters, renewals and the owner's links, under one plate. */
export default function ResourcesApp() {
  const api = useServices();
  const links = useResourceLinks();
  const refresh = useUsageRefreshState();
  const { confirm, toast } = useShell();
  const attempt = useAttempt();
  const f = useFeatureFlags();
  const news = useNewsWiring(f.news);
  /** Each dialog: null = closed, "new", or the id being edited. */
  const [serviceDialog, setServiceDialog] = useState<string | null>(null);
  const [linkDialog, setLinkDialog] = useState<string | null>(null);
  // Relative times and countdowns follow the clock as well as the data.
  const [tick, setTick] = useState(0);
  useEffect(() => { const t = setInterval(() => setTick((n) => n + 1), 60_000); return () => clearInterval(t); }, []);
  const { services, status } = api;
  const now = useMemo(() => Date.now(), [services, refresh, tick]);

  const sorted = useMemo(() => sortServices(services), [services]);
  const counts = useMemo(() => plateReadouts(services, now), [services, now]);
  const renewals = useMemo(() => renewalRows(services, now), [services, now]);
  const groups = useMemo(() => knownGroups(links.links), [links.links]);
  const canRefresh = services.some((s) => isLiveProvider(s.provider) && s.hasToken);
  const servicesFull = services.length >= SERVICE_LIMITS.max;
  const linksFull = links.links.length >= RESOURCE_LIMITS.max;

  useTitleInfo({ count: f.usage && status === "ready" ? titleCount(counts) : undefined });

  const refreshAll = () => void attempt(() => api.refresh(null), "Usage refreshed");
  useCommandHandlers({
    ...(f.usage && canRefresh && !refresh.running ? { "resources.refresh": refreshAll } : {}),
    ...(f.usage && !servicesFull ? { "resources.add-service": () => setServiceDialog("new") } : {}),
    ...(linksFull ? {} : { "resources.add-link": () => setLinkDialog("new") }),
  });

  const editingService = serviceDialog && serviceDialog !== "new" ? services.find((s) => s.id === serviceDialog) ?? null : null;
  const editingLink = linkDialog && linkDialog !== "new" ? links.links.find((l) => l.id === linkDialog) ?? null : null;

  /** Create or update, then the token. A failure throws into the dialog, except a token that fails after a create. */
  const saveService = async ({ patch, token }: ServiceChange): Promise<void> => {
    let id = editingService?.id ?? "";
    if (!editingService) id = (await api.create(patch)).id;
    else if (Object.keys(patch).length > 0) await api.update(id, patch);
    if (token !== undefined) {
      try { await api.setToken(id, token); }
      catch (e) {
        if (editingService) throw e;
        toast("error", `The service was added, but its token was not saved. ${e instanceof Error ? e.message : ""}`.trim());
        return;
      }
    }
    toast("success", editingService ? "Saved" : "Service added");
  };
  const removeService = async (id: string, name: string) => {
    if (!(await confirm({ title: `Remove ${name}?`, body: "The service and its saved token are deleted.", confirmLabel: "Remove", danger: true }))) return;
    setServiceDialog(null);
    void attempt(() => api.remove(id), "Service removed");
  };
  const removeLink = async (id: string, name: string) => {
    if (!(await confirm({ title: `Remove ${name}?`, body: "The link is taken off the board.", confirmLabel: "Remove", danger: true }))) return;
    setLinkDialog(null);
    void attempt(() => links.remove(id), "Link removed");
  };

  if (f.usage && status === "loading") {
    return <div className="app-root resources resources-center"><Spinner label="Loading resources" /></div>;
  }

  const empty = f.usage && status === "ready" && services.length === 0;
  const loadError = f.usage && status === "error"
    ? <>Your services could not be loaded: {api.error} <Button variant="link" onClick={() => void api.reload()}>Try again</Button></>
    : undefined;

  return (
    <div className="app-root resources">
      <div className="scroll-area resources-page">
        <ResourcesPlate counts={counts} refresh={refresh} now={now} canRefresh={canRefresh} onRefresh={refreshAll} usage={f.usage} />
        <Mosaic aria-label="Resources">
          {f.usage && (empty ? (
            <MosaicCell label="Usage">
              <EmptyState icon="speed-medium" title="No services yet"
                body="Add GitHub or Cloudflare to watch Actions minutes or Workers requests against your plan, or a custom service to track a limit by hand. Renewal dates show here too."
                action={<Button variant="primary" icon="plus" onClick={() => setServiceDialog("new")}>Add service</Button>} />
            </MosaicCell>
          ) : (<>
            <UsagePanel services={sorted} now={now} refreshing={refresh.running} full={servicesFull} error={loadError} span={8} narrowSpan={12}
              onAdd={() => setServiceDialog("new")} onEdit={setServiceDialog}
              onOpen={(id) => void attempt(() => api.open(id))} onRefresh={(id) => void attempt(() => api.refresh(id), "Usage refreshed")} />
            <RenewalsPanel rows={renewals} span={4} narrowSpan={12} onEdit={setServiceDialog} />
          </>))}
          {f.news && <NewsSection onOpenSources={() => news.setCatalogue(true)} />}
          <ResourceLinks links={links.links} full={linksFull} onAdd={() => setLinkDialog("new")} onEdit={setLinkDialog}
            onOpen={(id) => void attempt(() => links.open(id))}
            error={links.status === "error" ? <>Your links could not be loaded: {links.error} <Button variant="link" onClick={() => void links.reload()}>Try again</Button></> : undefined} />
        </Mosaic>
      </div>

      {f.news && news.catalogue && news.editing === null && (
        <NewsSourcesDialog sources={news.api.sources} create={news.api.create} update={news.api.update}
          onEdit={news.setEditing} onAdd={() => news.setEditing("new")} onClose={() => news.setCatalogue(false)} />
      )}
      {f.news && (news.editing === "new" || news.source) && (
        <NewsSourceDialog key={news.editing} source={news.source} onSave={news.save} test={news.api.test}
          onRemove={() => void news.remove()} onClose={() => news.setEditing(null)} />
      )}
      {f.usage && (serviceDialog === "new" || editingService) && (
        <ServiceDialog key={serviceDialog} service={editingService} onSave={saveService} onClose={() => setServiceDialog(null)}
          onRemove={() => { if (editingService) void removeService(editingService.id, editingService.name); }} />
      )}
      {(linkDialog === "new" || editingLink) && (
        <LinkDialog key={linkDialog} link={editingLink} groups={groups} onClose={() => setLinkDialog(null)}
          onRemove={() => { if (editingLink) void removeLink(editingLink.id, editingLink.name); }}
          onSave={(patch) => attempt(() => (editingLink ? links.update(editingLink.id, patch) : links.create(patch)), editingLink ? "Saved" : "Link added")} />
      )}
    </div>
  );
}
