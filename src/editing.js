export const extraTools = [
  ["watermark", "Watermark PDF", "Add translucent text.", "droplets"],
  ["number", "Page numbers", "Number selected pages.", "list-ordered"],
  ["crop", "Crop PDF", "Trim visible page margins.", "crop"],
  ["sign", "Sign PDF", "Draw your signature.", "pen-tool"],
  ["annotate", "Annotate PDF", "Highlight, draw or add notes.", "highlighter"],
  ["ocr", "OCR scanned PDF", "Recognize English text.", "scan-text"],
  ["metadata", "Remove metadata", "Clear document properties.", "eraser"],
];
const $ = (s) => document.querySelector(s);
const color = (value) =>
  `<label>Color<input name=color type=color value="${value}"></label>`;
const numeric = (name, title, value, min, max) =>
  `<label>${title}<input type=number name="${name}" value="${value}" min="${min}" max="${max}" required></label>`;
export function settingsFor(id) {
  switch (id) {
    case "watermark":
      return `<label>Watermark text<input name=label maxlength=80 value="CONFIDENTIAL" required></label>
 <div class=fields><label>Direction<select name=direction><option value=diagonal>Diagonal</option><option value=level>Horizontal</option></select></label>
 ${numeric("size", "Size (pt)", 54, 6, 180)}${numeric("opacity", "Opacity (%)", 25, 1, 100)}${color("#2563eb")}</div>
 <small>Centered on selected pages. Large text shrinks to fit.</small>`;
    case "number":
      return `<div class=fields><label>Position<select name=position>${["bottom", "top"].flatMap((edge) => ["center", "left", "right"].map((align) => `<option value="${edge}-${align}">${edge === "top" ? "Top" : "Bottom"} ${align}</option>`)).join("")}</select></label>
 <label>Format<select name=format><option value=page>Page 1</option><option value=plain>1</option><option value=total>1 / 5</option></select></label>
 ${numeric("start", "Start at", 1, 1, 999999)}${numeric("size", "Size (pt)", 12, 6, 72)}${color("#17233b")}</div>
 <small>Numbers follow the order in the Pages field.</small>`;
    case "crop":
      return `<div class=fields>${["top", "right", "bottom", "left"].map((key) => numeric(key, key[0].toUpperCase() + key.slice(1) + " (%)", 5, 0, 99)).join("")}</div>
 <small>Margins are percentages of the visible page. Cropping hides content. It can still be recovered.</small>`;
    case "metadata":
      return "Removes document properties and document and page XMP metadata. Comments, attachments, image metadata and visible content remain.";
    case "ocr":
      return `<label>English OCR output<select name=output><option value=pdf>Searchable PDF</option><option value=txt>Plain text (.txt)</option></select></label><small>Use upright, scanned pages. Searchable PDF adds an invisible text layer to selected pages and keeps the rest. Select only scans to avoid duplicate text. Check recognition for errors.</small>`;
    case "sign":
      return "Draw your signature directly on the page. This adds a visible mark without a digital certificate.";
    case "annotate":
      return "Drag to highlight or draw. For a note, enter text and tap its location. Notes open in PDF readers that support comments.";
    case "headerfooter":
      return `<label>Header<input name=header maxlength=100 placeholder="Optional"></label><label>Footer<input name=footer maxlength=100 placeholder="Optional"></label>${color("#17233b")}`;
    case "bates":
      return `<label>Prefix<input name=prefix maxlength=20 value="PDF-" required></label>${numeric("start", "Start at", 1, 0, 999999999)}${numeric("digits", "Digits", 6, 1, 12)}${color("#17233b")}`;
  }
}
export function readOptions(id, editor) {
  if (["sign", "annotate"].includes(id)) {
    const marks = editor?.marks;
    return marks?.length
      ? { marks }
      : { error: "Add at least one mark on the page." };
  }
  const options = {};
  for (const input of document.querySelectorAll(".options [name]"))
    options[input.name] = input.type === "checkbox" ? input.checked : input.type === "number" ? input.valueAsNumber : input.value.trim();
  if (id === "watermark" && !/^[ -~\u00a0-\u00ff]+$/.test(options.label))
    return {
      error:
        "Enter watermark text using Latin letters, numbers or basic punctuation.",
    };
  if (
    id === "crop" &&
    (options.top + options.bottom >= 100 || options.left + options.right >= 100)
  )
    return { error: "Opposite margins must add up to less than 100%." };
  return options;
}

export function createEditor(root, file, id, changed) {
  const signing = id === "sign";
  root.hidden = false;
  root.innerHTML = `<div class=editor>
 <div class=toolbar><button type=button id=prev aria-label="Previous page">←</button>
 <strong id=position>Loading…</strong><button type=button id=next aria-label="Next page">→</button>
 <button type=button id=undo>Undo</button><button type=button id=erase>Clear page</button></div>
 <div class=fields>
 ${signing ? "" : "<label>Mark<select id=mode><option value=highlight>Highlight</option><option value=pen>Pen</option><option value=note>Note</option></select></label>"}
 ${color(signing ? "#172554" : "#ffd600")}
 <label id=weightLabel>Stroke<select id=weight><option value=1>Thin</option><option selected value=2>Medium</option><option value=4>Bold</option></select></label>
 </div>
 <label id=noteLabel hidden>Comment<input id=note maxlength=500 placeholder="Enter a note, then tap the page"></label>
 <small role=status id=editorStatus></small>
 <div class=paper hidden><img alt="Page to edit"><canvas tabindex=0 aria-label="Draw on this page. Use arrow keys to move the pointer and Enter to place a point. Press Escape to stop."></canvas></div>
 <div class="keyboard-draw" role=group aria-label="Keyboard drawing controls"><button type=button id=keyLeft aria-label="Move drawing cursor left">←</button><button type=button id=keyUp aria-label="Move drawing cursor up">↑</button><button type=button id=keyDown aria-label="Move drawing cursor down">↓</button><button type=button id=keyRight aria-label="Move drawing cursor right">→</button><button type=button id=keyPoint>Place point</button><button type=button id=keyFinish>Finish stroke</button></div></div>`;
  const marks = [],
    canvas = $(".paper canvas"),
    ctx = canvas.getContext("2d"),
    img = $(".paper img"),
    status = $("#editorStatus");
  const mode = () => $("#mode")?.value || "pen";
  const ink = $(".editor [name=color]");
  const keyCursor={x:.5,y:.5,active:false};
  let index = 0,
    count = 0,
    worker,
    url,
    current,
    pointer,
    ready = false,
    pageWidth = 1,
    paused = false;
  function update() {
    $("#position").textContent = count ? index + 1 + " / " + count : "Loading…";
    $("#prev").disabled = !index;
    $("#next").disabled = index + 1 >= count;
    const empty = !marks.some((mark) => mark.page === index);
    $("#undo").disabled = empty;
    $("#erase").disabled = empty;
    $("#weightLabel").hidden = mode() !== "pen";
    $("#noteLabel").hidden = mode() !== "note";
  }
  function paint() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const mark of current ? [...marks, current] : marks) {
      if (mark.page !== index) continue;
      const pts = mark.points.map(([x, y]) => [
        x * canvas.width,
        y * canvas.height,
      ]);
      const [x, y] = pts[0],
        [u, v] = pts.at(-1);
      ctx.save();
      ctx.strokeStyle = ctx.fillStyle = mark.color;
      ctx.lineWidth = (mark.weight * canvas.width) / pageWidth;
      ctx.lineCap = ctx.lineJoin = "round";
      if (mark.mode === "pen") {
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (const p of pts) ctx.lineTo(...p);
        ctx.stroke();
      } else if (mark.mode === "highlight") {
        ctx.globalAlpha = 0.48;
        ctx.fillRect(x, y, u - x, v - y);
      } else {
        const size = (18 * canvas.width) / pageWidth;
        ctx.fillRect(x - size / 2, y - size / 2, size, size);
        ctx.strokeStyle = "#111827";
        ctx.strokeRect(x - size / 2, y - size / 2, size, size);
      }
      ctx.restore();
    }
  }
  function stop() {
    worker?.terminate();
    worker = null;
    if (url) URL.revokeObjectURL(url);
    url = null;
  }
  function load() {
    stop();
    current = null;
    ready = false;
    $(".paper").hidden = true;
    status.textContent = "Loading page…";
    update();
    const task = (worker = new Worker("engine.js", { type: "module" }));
    const fail = (message) => {
      if (task !== worker) return;
      stop();
      status.textContent = message;
    };
    task.onerror = () => fail("Cannot preview this file.");
    task.onmessage = ({ data }) => {
      if (task !== worker) return;
      if (data.ready)
        task.postMessage({
          files: [file],
          id: "preview",
          indices: [index],
          detail: true,
        });
      if (data.error) fail(data.error);
      if (data.count) {
        count = data.count;
        update();
      }
      if (data.thumb) {
        pageWidth = data.w;
        img.onload = () => {
          if (task !== worker) return;
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          $(".paper").hidden = false;
          ready = true;
          status.textContent = "";
          paint();
          stop();
        };
        img.onerror = () => fail("Page preview failed.");
        url = URL.createObjectURL(
          new Blob([data.thumb], { type: "image/jpeg" }),
        );
        img.src = url;
      }
    };
  }
  function point(e) {
    const r = canvas.getBoundingClientRect();
    const clamp = (n) => Math.min(1, Math.max(0, n));
    return [
      clamp((e.clientX - r.left) / r.width),
      clamp((e.clientY - r.top) / r.height),
    ];
  }
  canvas.onpointerdown = (e) => {
    if (!ready || current || e.button !== 0 || $("fieldset").disabled) return;
    const note = $("#note").value.trim();
    if (mode() === "note" && !note) {
      status.textContent = "Enter a comment first.";
      $("#note").focus();
      return;
    }
    if (marks.length >= 500) {
      status.textContent = "Save this batch before adding more marks.";
      return;
    }
    changed();
    status.textContent = "";
    pointer = e.pointerId;
    canvas.setPointerCapture(pointer);
    current = {
      mode: mode(),
      note: mode() === "note" ? note : "",
      page: index,
      color: ink.value,
      weight: Number($("#weight").value),
      points: [point(e)],
    };
    paint();
  };
  canvas.onpointermove = (e) => {
    if (!current || e.pointerId !== pointer) return;
    if (current.mode === "pen") current.points.push(point(e));
    if (current.mode === "highlight") current.points[1] = point(e);
    paint();
  };
  canvas.onpointerup = (e) => {
    if (!current || e.pointerId !== pointer) return;
    canvas.onpointermove(e);
    const [x, y] = current.points[0],
      [u, v] = current.points.at(-1);
    if (
      current.mode === "highlight" &&
      (Math.abs(u - x) < 0.001 || Math.abs(v - y) < 0.001)
    )
      status.textContent = "Drag a rectangle over the text.";
    else if (
      current.mode === "pen" &&
      current.points.every(([a, b]) => a === x && b === y)
    )
      status.textContent = "Drag to draw a stroke.";
    else marks.push(current);
    current = null;
    paint();
    update();
  };
  canvas.onpointercancel = () => {
    current = null;
    paint();
  };
  function keyboardPoint(){
    const p=[keyCursor.x,keyCursor.y]
    if(!keyCursor.active){keyCursor.active=true;current={mode:mode(),note:$("#note")?.value.trim()||"",page:index,color:ink.value,weight:Number($("#weight").value),points:[p]};changed();canvas.focus()}
    else current.points.push(p)
    paint()
  }
  function finishKeyboard(){
    if(!current)return
    if(current.mode==="highlight"&&current.points.length<2)current.points.push([Math.min(1,current.points[0][0]+.2),current.points[0][1]])
    if(current.mode==="note"&&!current.note){status.textContent="Enter a comment first.";current=null;keyCursor.active=false;return}
    marks.push(current);current=null;keyCursor.active=false;update();paint()
  }
  const nudge=(dx,dy)=>{keyCursor.x=Math.max(0,Math.min(1,keyCursor.x+dx));keyCursor.y=Math.max(0,Math.min(1,keyCursor.y+dy));if(keyCursor.active)keyboardPoint();else{ctx.save();paint();ctx.restore();status.textContent="Cursor "+Math.round(keyCursor.x*100)+"%, "+Math.round(keyCursor.y*100)+"%. Activate Place point to begin.";canvas.focus()}}
  $("#keyLeft").onclick=()=>nudge(-.02,0);$("#keyRight").onclick=()=>nudge(.02,0);$("#keyUp").onclick=()=>nudge(0,-.02);$("#keyDown").onclick=()=>nudge(0,.02);$("#keyPoint").onclick=keyboardPoint;$("#keyFinish").onclick=finishKeyboard;
  canvas.onkeydown=(e)=>{if(e.key==="Escape"){current=null;keyCursor.active=false;paint();e.preventDefault()}};
  $("#prev").onclick = () => {
    index--;
    load();
  };
  $("#next").onclick = () => {
    index++;
    load();
  };
  function remove(all) {
    changed();
    for (let i = marks.length - 1; i >= 0; i--)
      if (marks[i].page === index) {
        marks.splice(i, 1);
        if (!all) break;
      }
    update();
    paint();
  }
  $("#undo").onclick = () => remove(false);
  $("#erase").onclick = () => remove(true);
  if (!signing)
    $("#mode").onchange = () => {
      ink.value = mode() === "pen" ? "#1854ca" : "#ffd600";
      update();
    };
  load();
  return {
    marks,
    dispose() {
      stop();
      root.replaceChildren();
      root.hidden = true;
    },
    pause() {
      paused = !ready;
      if (paused) stop();
    },
    resume() {
      if (paused) {
        paused = false;
        load();
      }
    },
  };
}
