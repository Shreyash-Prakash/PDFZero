import m from "./mupdf.js";

// Map the top-left preview coordinates back through crop, rotation and UserUnit.
function decimal(n) {
  if (!Number.isFinite(n)) throw Error("Invalid page geometry.");
  return String(Number(n.toFixed(5)));
}
function rgb(hex) {
  return hex
    .slice(1)
    .match(/../g)
    .map((s) => parseInt(s, 16) / 255);
}
function copyDictionary(doc, source) {
  const copy = doc.newDictionary();
  if (source.isDictionary())
    source.forEach((value, key) => copy.put(key, value));
  return copy;
}
// Give the page private resources so inherited fonts and sibling pages remain intact.
export function overlay(doc, page, opacity = 1) {
  const obj = page.getObject();
  const res = copyDictionary(doc, obj.getInheritable("Resources"));
  function resource(group, base, value) {
    const sub = copyDictionary(doc, res.get(group));
    let name = base;
    while (!sub.get(name).isNull()) name += "Z";
    sub.put(name, value);
    res.put(group, sub);
    return "/" + name;
  }
  const state = resource("ExtGState", "PZOpacity", {
    ca: opacity,
    CA: opacity,
  });
  const font = resource("Font", "PZText", {
    Type: "Font",
    Subtype: "Type1",
    BaseFont: "Helvetica",
    Encoding: "WinAnsiEncoding",
  });
  const metrics = new m.Font("Helvetica");
  const transform = m.Matrix.invert(page.getTransform()).map(decimal).join(" ");
  const commands = ["q " + transform + " cm " + state + " gs"];
  return {
    text(
      value,
      x,
      y,
      size,
      align = "left",
      angle = 0,
      color = "#111827",
      hidden = false,
      width = 0,
    ) {
      const chars = Array.from(value);
      const encoded = chars
        .map((c) => c.charCodeAt(0).toString(16).padStart(2, "0"))
        .join("");
      const natural =
        chars.reduce(
          (w, c) => w + metrics.advanceGlyph(metrics.encodeCharacter(c)),
          0,
        ) * size;
      const length = width || natural;
      const offset =
        align === "left" ? 0 : align === "center" ? length / 2 : length;
      const cos = Math.cos(angle),
        sin = Math.sin(angle),
        stretch = width ? width / (natural || 1) : 1;
      const tm = [
        cos * stretch,
        sin * stretch,
        sin,
        -cos,
        x - offset * cos,
        y - offset * sin,
      ]
        .map(decimal)
        .join(" ");
      commands.push(
        "BT " +
          font +
          " " +
          decimal(size) +
          " Tf " +
          (hidden ? 3 : 0) +
          " Tr " +
          rgb(color).map(decimal).join(" ") +
          " rg " +
          tm +
          " Tm <" +
          encoded +
          "> Tj ET",
      );
    },
    stroke(points, color, weight) {
      commands.push(
        rgb(color).map(decimal).join(" ") +
          " RG " +
          decimal(weight) +
          " w 1 J 1 j",
      );
      for (const [i, p] of points.entries())
        commands.push(p.map(decimal).join(" ") + (i ? " l" : " m"));
      commands.push("S");
    },
    finish() {
      metrics.destroy();
      obj.put("Resources", res);
      const original = obj.get("Contents");
      const contents = doc.newArray();
      contents.push(doc.addStream("q\n", {}));
      if (original.isArray()) original.forEach((item) => contents.push(item));
      else if (!original.isNull()) contents.push(original);
      contents.push(doc.addStream("\nQ\n" + commands.join("\n") + "\nQ\n", {}));
      obj.put("Contents", contents);
    },
  };
}
function annotate(page, mark, points) {
  const type = { pen: "Ink", highlight: "Highlight", note: "Text" }[mark.mode];
  const a = page.createAnnotation(type);
  const [x, y] = points[0],
    [u, v] = points.at(-1);
  a.setColor(rgb(mark.color));
  if (type === "Ink") {
    a.setInkList([points]);
    a.setBorderWidth(mark.weight);
  } else if (type === "Highlight") {
    const l = Math.min(x, u),
      r = Math.max(x, u),
      t = Math.min(y, v),
      b = Math.max(y, v);
    a.setQuadPoints([[l, t, r, t, l, b, r, b]]);
    a.setOpacity(0.48);
  } else {
    a.setRect([x - 9, y - 9, x + 9, y + 9]);
    a.setContents(mark.note);
  }
  a.setFlags(4);
  a.update();
}
export function editPDF(doc, id, selected, o, progress) {
  if (id === "metadata") {
    const trailer = doc.getTrailer();
    trailer.delete("Info");
    trailer.get("Root").delete("Metadata");
    for (let i = 0; i < doc.countPages(); i++) {
      if (i % 25 === 0) progress("Clearing page metadata", i, doc.countPages());
      doc.findPage(i).delete("Metadata");
    }
    return "metadata-removed";
  }
  const drawing = id === "sign" || id === "annotate";
  if (drawing) selected = [...new Set(o.marks.map((mark) => mark.page))];
  if (!selected.length) throw Error("Draw on a page first.");
  for (const [index, i] of selected.entries()) {
    progress(
      "Editing page " +
        (i + 1) +
        " · " +
        (index + 1) +
        " of " +
        selected.length,
      index,
      selected.length,
    );
    const page = doc.loadPage(i);
    const [x, y, X, Y] = page.getBounds(),
      w = X - x,
      h = Y - y;
    if (id === "crop") {
      const box = [
        x + (w * o.left) / 100,
        y + (h * o.top) / 100,
        X - (w * o.right) / 100,
        Y - (h * o.bottom) / 100,
      ];
      if (box[2] - box[0] < 1 || box[3] - box[1] < 1)
        throw Error("Leave at least one point of page width and height.");
      page.setPageBox("CropBox", box);
    } else if (drawing) {
      const layer = id === "sign" ? overlay(doc, page) : null;
      for (const mark of o.marks.filter((mark) => mark.page === i)) {
        const points = mark.points.map(([a, b]) => [x + a * w, y + b * h]);
        if (layer) layer.stroke(points, mark.color, mark.weight);
        else annotate(page, mark, points);
      }
      layer?.finish();
    } else if (id === "watermark") {
      const layer = overlay(doc, page, o.opacity / 100);
      const angle = o.direction === "diagonal" ? -Math.atan2(h, w) : 0;
      const max = angle ? Math.hypot(w, h) * 0.78 : w * 0.88;
      const size = Math.min(o.size, max / o.label.length, h * 0.4);
      layer.text(
        o.label,
        x + w / 2 - Math.sin(angle) * size * 0.34,
        y + h / 2 + Math.cos(angle) * size * 0.34,
        size,
        "center",
        angle,
        o.color,
      );
      layer.finish();
    } else if (id === "number") {
      const layer = overlay(doc, page);
      const [edge, align] = o.position.split("-");
      const n = o.start + index;
      const value =
        o.format === "total"
          ? n + " / " + (o.start + selected.length - 1)
          : o.format === "page"
            ? "Page " + n
            : String(n);
      const size = Math.min(o.size, (w * 0.8) / value.length, h * 0.16);
      const margin = Math.min(24, w * 0.08, h * 0.08);
      layer.text(
        value,
        align === "center"
          ? x + w / 2
          : align === "left"
            ? x + margin
            : X - margin,
        edge === "top" ? y + margin + size : Y - margin,
        size,
        align,
        0,
        o.color,
      );
      layer.finish();
    } else if (id === "headerfooter" || id === "bates") {
      const layer = overlay(doc, page);
      const size = Math.min(o.size || 10, w * 0.08, h * 0.1);
      const margin = Math.min(24, w * 0.06, h * 0.06);
      if (id === "headerfooter") {
        if (o.header) layer.text(o.header, x + w / 2, y + margin + size, size, "center", 0, o.color);
        if (o.footer) layer.text(o.footer, x + w / 2, Y - margin, size, "center", 0, o.color);
      } else {
        const digits = Math.max(1, Math.min(12, o.digits || 6));
        const value = o.prefix + String(o.start + index).padStart(digits, "0");
        layer.text(value, X - margin, Y - margin, size, "right", 0, o.color);
      }
      layer.finish();
    }
    page.destroy();
  }
  return {
    sign: "signed",
    annotate: "annotated",
    watermark: "watermarked",
    crop: "cropped",
    number: "numbered",
    headerfooter: "headerfooter",
    bates: "bates",
  }[id];
}
