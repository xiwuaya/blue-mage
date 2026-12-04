export {};

// The static page remains readable before the interactive map is requested.
const dialog = document.querySelector<HTMLDialogElement & { readonly open: boolean; showModal(): void; close(): void }>("#detail-map-dialog");
if (dialog && typeof dialog.showModal === "function") {
  const panel = dialog;
  const host = panel.querySelector<HTMLElement>(".map-host")!;
  const status = panel.querySelector<HTMLElement>(".map-status")!;
  const message = status.querySelector<HTMLElement>('[role="status"]')!;
  const close = () => panel.close();
  let unmount: (() => void) | undefined;
  let request = 0;

  status.querySelector("button")!.addEventListener("click", close);
  panel.addEventListener("click", event => {
    if (event.target === panel) close();
  });
  panel.addEventListener("close", () => {
    if (panel.open) return;
    ++request;
    unmount?.();
    unmount = undefined;
  });

  document.addEventListener("click", async event => {
    const link = event.target instanceof Element && event.target.closest<HTMLAnchorElement>("a[data-detail-map]");
    if (!link || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const current = ++request;
    unmount?.();
    unmount = undefined;
    status.hidden = false;
    message.textContent = "地图加载中…";
    link.focus({ preventScroll: true });
    panel.showModal();
    try {
      const [{ createApp }, { default: MapModal }, { resolveMapLink }] = await Promise.all([
        import("vue"), import("./components/MapModal.vue"), import("./lib/mapLink")
      ]);
      if (current !== request || !panel.open) return;
      const target = resolveMapLink(new URL(link.href).searchParams);
      if (!target) throw new Error("Unknown map target");
      const app = createApp(MapModal, { ...target, inline: true, show: true, onClose: close });
      unmount = () => app.unmount();
      app.mount(host);
      status.hidden = true;
      host.querySelector<HTMLButtonElement>(".close-btn")?.focus();
    } catch {
      if (current === request && panel.open) message.textContent = "地图加载失败，请关闭后重试";
    }
  });
}
