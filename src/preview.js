import { pages, batchSize as thumbnailCount } from "./shared.js";

export function createPreview(
  root,
  file,
  spec,
  organize,
  changed,
  detail = false,
) {
  const batchSize = detail ? 1 : thumbnailCount;
  root.hidden = false;
  root.innerHTML = `<div class="toolbar"><strong>Page preview</strong><button type=button id=reset>Reset</button><button type=button id=prev aria-label="Previous pages">←</button><span id=position></span><button type=button id=next aria-label="Next pages">→</button></div>
 <small id=hint></small><div id=thumbs></div><small role=status id=previewStatus></small>`;
  if (detail) {
    for (const el of root.querySelectorAll("[id]")) el.id = "review-" + el.id;
    const close = document.createElement("button");
    close.type = "button";
    close.textContent = "Done";
    close.onclick = () => root.close();
    root.querySelector(".toolbar").append(close);
    root.querySelector("strong").textContent = "Result";
  }
  const get = (id) => root.querySelector((detail ? "#review-" : "#") + id);
  const grid = get("thumbs"),
    status = get("previewStatus");
  let worker,
    count = 0,
    offset = 0,
    order = [],
    selected = [],
    drag = null;
  const urls = new Map();

  get("reset").hidden = !spec;
  const visible = () => order.slice(offset, offset + batchSize);
  function stop() {
    worker?.terminate();
    worker = null;
  }
  function dispose() {
    stop();
    for (const url of urls.values()) URL.revokeObjectURL(url);
    urls.clear();
    root.replaceChildren();
    root.hidden = true;
    if (spec) spec.oninput = null;
  }
  function load() {
    stop();
    const indices = count ? visible().filter((i) => !urls.has(i)) : undefined;
    if (indices?.length === 0) {
      status.textContent = "";
      return;
    }
    status.textContent = "Loading preview…";
    const task = (worker = new Worker("engine.js", { type: "module" }));
    function fail(message) {
      stop();
      status.textContent = "Preview unavailable. " + message;
    }
    task.onerror = () => {
      if (worker === task) fail("Try a smaller document.");
    };
    task.onmessage = ({ data }) => {
      if (task !== worker) return;
      if (data.ready)
        return task.postMessage({
          id: "preview",
          files: [file],
          indices: detail && !indices ? [0] : indices,
          detail,
        });
      if (data.error) return fail(data.error);
      if (data.count && !count) {
        count = data.count;
        order = pages("", count);
        selected = order.slice();
        draw();
        if (spec?.value) {
          sync();
          return;
        }
      }
      if (data.thumb) {
        const url = URL.createObjectURL(
          new Blob([data.thumb], { type: "image/jpeg" }),
        );
        urls.set(data.i, url);
        const img = grid.querySelector('[data-page="' + data.i + '"] img');
        if (img) img.src = url;
      }
      if (data.complete) {
        stop();
        status.textContent = "";
      }
    };
  }
  function sync() {
    if (!count) return;
    try {
      selected = pages(spec.value, count);
      const all = pages("", count);
      order = organize
        ? [...selected, ...all.filter((i) => !selected.includes(i))]
        : all;
      offset = 0;
      draw();
      load();
    } catch (err) {
      stop();
      status.textContent = err.message;
    }
  }
  function commit() {
    changed();
    spec.value = selected.map((i) => i + 1).join(", ");
    draw();
    load();
  }
  function move(from, to) {
    if (from === to || from < 0 || to < 0 || to >= selected.length) return;
    selected.splice(to, 0, selected.splice(from, 1)[0]);
    order = [...selected, ...order.filter((i) => !selected.includes(i))];
    offset = Math.floor(to / batchSize) * batchSize;
    commit();
    grid.querySelector('[data-page="' + selected[to] + '"] .sheet')?.focus();
  }
  function toggle(i) {
    if (selected.includes(i)) {
      if (selected.length === 1) {
        status.textContent = "Keep at least one page.";
        return;
      }
      selected = selected.filter((n) => n !== i);
    } else {
      selected.push(i);
      if (!organize) selected.sort((a, b) => a - b);
    }
    if (organize)
      order = [...selected, ...order.filter((n) => !selected.includes(n))];
    commit();
  }
  function draw() {
    get("prev").disabled = offset === 0;
    get("next").disabled = offset + batchSize >= count;
    get("position").textContent = detail
      ? offset + 1 + " / " + count
      : offset + 1 + "–" + Math.min(offset + batchSize, count) + " / " + count;
    if (spec)
      get("hint").textContent =
        selected.length +
        " selected. " +
        (organize
          ? "Drag or use arrows to reorder. Click to exclude or restore."
          : "Click to exclude or restore.");
    for (const [i, url] of urls) {
      if (!visible().includes(i)) {
        URL.revokeObjectURL(url);
        urls.delete(i);
      }
    }
    grid.replaceChildren();
    for (const i of visible()) {
      const pos = selected.indexOf(i),
        active = pos >= 0;
      const tile = document.createElement("div");
      tile.dataset.page = i;
      tile.className = "tile" + (active ? "" : " excluded");
      const sheet = document.createElement(spec ? "button" : "div");
      sheet.className = "sheet";
      if (spec) {
        sheet.type = "button";
        sheet.setAttribute("aria-pressed", String(active));
        sheet.onclick = () => toggle(i);
      }
      sheet.innerHTML =
        '<img alt="" draggable=false><span>' +
        (active && spec ? "✓ " : "") +
        "Page " +
        (i + 1) +
        "</span>";
      if (urls.has(i)) sheet.firstChild.src = urls.get(i);
      tile.append(sheet);
      if (organize && active) {
        const controls = document.createElement("div");
        controls.className = "moves";
        controls.innerHTML =
          '<button type=button aria-label="Move page ' +
          (i + 1) +
          ' earlier">←</button><span title="Drag to move">⠿</span><button type=button aria-label="Move page ' +
          (i + 1) +
          ' later">→</button>';
        controls.firstChild.disabled = !pos;
        controls.lastChild.disabled = pos === selected.length - 1;
        controls.firstChild.onclick = () => move(pos, pos - 1);
        controls.lastChild.onclick = () => move(pos, pos + 1);
        tile.append(controls);
        tile.draggable = true;
        tile.ondragstart = (e) => {
          drag = pos;
          e.dataTransfer.setData("text/plain", String(i));
          tile.classList.add("moving");
        };
        tile.ondragend = () => {
          drag = null;
          tile.classList.remove("moving");
        };
        tile.ondragover = (e) => {
          if (drag !== null) {
            e.preventDefault();
            tile.classList.add("target");
          }
        };
        tile.ondragleave = () => tile.classList.remove("target");
        tile.ondrop = (e) => {
          e.preventDefault();
          tile.classList.remove("target");
          if (drag !== null) move(drag, pos);
          drag = null;
        };
        const handle = controls.children[1];
        handle.onpointerdown = (e) => {
          if (e.pointerType === "mouse") return;
          handle.setPointerCapture(e.pointerId);
          tile.classList.add("moving");
        };
        handle.onpointermove = (e) => {
          if (!handle.hasPointerCapture(e.pointerId)) return;
          grid.querySelector(".target")?.classList.remove("target");
          document
            .elementFromPoint(e.clientX, e.clientY)
            ?.closest(".tile")
            ?.classList.add("target");
        };
        handle.onlostpointercapture = () => {
          tile.classList.remove("moving");
          grid.querySelector(".target")?.classList.remove("target");
        };
        handle.onpointerup = (e) => {
          if (!handle.hasPointerCapture(e.pointerId)) return;
          const dest = document
            .elementFromPoint(e.clientX, e.clientY)
            ?.closest(".tile");
          if (dest) move(pos, selected.indexOf(Number(dest.dataset.page)));
        };
      }
      grid.append(tile);
    }
  }
  get("prev").onclick = () => {
    offset -= batchSize;
    draw();
    load();
  };
  get("next").onclick = () => {
    offset += batchSize;
    draw();
    load();
  };
  root.onkeydown=(event)=>{
    if(!root.open||event.target.matches("input,select,textarea,button"))return;
    if(event.key==="ArrowLeft"&&offset>0){offset=Math.max(0,offset-batchSize);draw();load();event.preventDefault()}
    if(event.key==="ArrowRight"&&offset+batchSize<count){offset=Math.min(count-batchSize,offset+batchSize);draw();load();event.preventDefault()}
  };
  if (spec)
    get("reset").onclick = () => {
      changed();
      spec.value = "";
      sync();
    };
  if (spec) spec.oninput = sync;
  draw();
  load();
  return {
    dispose,
    pause() {
      if (worker) {
        stop();
        status.textContent = "Preview paused.";
      }
    },
    resume() {
      if (!worker && status.textContent === "Preview paused.") load();
    },
  };
}

export function reviewPDF(blob, name) {
  const root = document.createElement("dialog");
  root.className = "review";
  root.setAttribute("aria-label", "Review processed PDF");
  document.body.append(root);
  const view = createPreview(
    root,
    new File([blob], name, { type: "application/pdf" }),
    null,
    false,
    null,
    true,
  );
  root.onclose = () => {
    view.dispose();
    root.remove();
  };
  root.showModal();
}
