/** How long the message stays next to the button. */
const MESSAGE_MS = 4000;

/** Wires the button of CopyLink.astro: it copies the link that `link` returns. */
export function setupCopyLink(id: string, link: () => string) {
  const container = document.getElementById(id);
  const button = container?.querySelector("button");
  const status = container?.querySelector<HTMLElement>('[role="status"]');
  if (!button || !status) return;
  let timer: number | undefined;

  button.addEventListener("click", async () => {
    let message = "Enlace copiado";
    try {
      await navigator.clipboard.writeText(link());
    } catch (reason) {
      console.error("No se pudo copiar el enlace:", reason);
      // The page keeps the same link in its own URL.
      message = "No se pudo copiar. Podés usar la dirección de esta página.";
    }
    status.textContent = message;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => (status.textContent = ""), MESSAGE_MS);
  });
}
