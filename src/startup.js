// Keep startup failures visible even when the module graph cannot load.
import("./app.js").catch(error => {
  console.error("PDFZero startup failed", error);
  const grid = document.getElementById("grid");
  grid.replaceChildren();
  const message = document.createElement("p");
  message.setAttribute("role", "alert");
  message.textContent = "PDFZero could not load its tools. Check your connection, then repair the saved app files.";
  const retry = document.createElement("button");
  retry.textContent = "Repair app and reload";
  retry.onclick = async () => {
    retry.disabled = true;
    try {
      if ("caches" in window) for (const key of await caches.keys()) {
        if (key.startsWith("pdfzero-")) await caches.delete(key);
      }
      if ("serviceWorker" in navigator) for (const registration of await navigator.serviceWorker.getRegistrations()) await registration.unregister();
      location.reload();
    } catch { message.textContent = "Close all PDFZero tabs and clear this site's stored data, then reopen it."; retry.disabled = false; }
  };
  grid.append(message, retry);
});
