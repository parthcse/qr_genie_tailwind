// lib/qr/qrVector.js
// Saves a designed QR code as an SVG or a PDF made of shapes, not a picture, so it stays sharp at any print size and
// opens in design and print programs. It's laid out like the preview on the create page. Only a logo is a picture, and,
// in a PDF, a frame text the PDF's built-in font can't write (emoji, Hindi and other non-Latin scripts). Browser only.
import { createQRConfig, safeColor } from "@/lib/qr/qrConfig";

const SVG_NS = "http://www.w3.org/2000/svg";

// The preview's measurements, in px
const QR_SIZE = 200;
const QR_PADDING = 16;
const FRAME_BORDER = 4;
const FRAME_PADDING = 16;
const LABEL_FONT = 14;
const LABEL_HEIGHT = 28;
const LABEL_GAP = 8;
const LABEL_SIDE = 12;
const LABEL_PICTURE_SCALE = 12;

// Corner radius per frame: top left, top right, bottom right, bottom left
const FRAME_CORNERS = { bubble: [24, 24, 24, 24], badge: [12, 12, 12, 12], tag: [8, 8, 8, 0] };
const DEFAULT_CORNERS = [8, 8, 8, 8];

// What the PDF's built-in font can write
const PLAIN_TEXT = /^[\x20-\x7E\xA0-\xFF]*$/;

const svgNode = (name, attributes = {}) => {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  return node;
};

const roundedPath = (x, y, width, height, [tl, tr, br, bl]) =>
  [
    `M${x + tl} ${y}`,
    `H${x + width - tr}`,
    tr ? `A${tr} ${tr} 0 0 1 ${x + width} ${y + tr}` : "",
    `V${y + height - br}`,
    br ? `A${br} ${br} 0 0 1 ${x + width - br} ${y + height}` : "",
    `H${x + bl}`,
    bl ? `A${bl} ${bl} 0 0 1 ${x} ${y + height - bl}` : "",
    `V${y + tl}`,
    tl ? `A${tl} ${tl} 0 0 1 ${x + tl} ${y}` : "",
    "Z",
  ].join(" ");

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Couldn't load an image for the PDF"));
    image.src = src;
  });

// The PDF library can't read every image type (WebP, SVG), so a logo goes in as a PNG
const asPng = async (src) => {
  const image = await loadImage(src);
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth || 512;
  canvas.height = image.naturalHeight || 512;
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png");
};

const labelFont = (size) => `600 ${size}px ui-sans-serif, system-ui, sans-serif`;

const measureLabel = (text) => {
  const context = document.createElement("canvas").getContext("2d");
  context.font = labelFont(LABEL_FONT);
  return Math.ceil(context.measureText(text).width);
};

const labelPicture = (text, width, color) => {
  const canvas = document.createElement("canvas");
  canvas.width = width * LABEL_PICTURE_SCALE;
  canvas.height = LABEL_HEIGHT * LABEL_PICTURE_SCALE;
  const context = canvas.getContext("2d");
  context.font = labelFont(LABEL_FONT * LABEL_PICTURE_SCALE);
  context.fillStyle = color;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(text, canvas.width / 2, canvas.height / 2);
  return canvas.toDataURL("image/png");
};

/** The QR code itself as an <svg> element, with any logo as a PNG inside it. */
async function drawCode(value, design) {
  const QRCodeStyling = (await import("qr-code-styling")).default;
  const blob = await new QRCodeStyling(createQRConfig(QR_SIZE, value, design)).getRawData("svg");
  const code = new DOMParser().parseFromString(await blob.text(), "image/svg+xml").documentElement;
  if (code.nodeName !== "svg") throw new Error("The QR code couldn't be drawn");
  // The library draws square modules clockwise and rounded ones the other way. Drawn in opposite directions, neighbours
  // show a hairline gap between them in PDF viewers, so the squares are turned round too.
  for (const square of code.querySelectorAll("clipPath rect")) {
    const [x, y, width, height] = ["x", "y", "width", "height"].map((name) => Number(square.getAttribute(name)) || 0);
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", `M${x} ${y}v${height}h${width}v${-height}z`);
    if (square.hasAttribute("transform")) path.setAttribute("transform", square.getAttribute("transform"));
    square.replaceWith(path);
  }
  for (const image of code.querySelectorAll("image")) {
    const png = await asPng(design.logo);
    image.removeAttribute("xlink:href");
    image.setAttribute("href", png);
  }
  return document.importNode(code, true);
}

/** The whole design (frame, text, background, code) as one <svg>: { svg, width, height }, in preview px. */
async function drawDesign(value, design, { forPdf = false } = {}) {
  const framed = !!design.frameStyle && design.frameStyle !== "none";
  const text = framed ? String(design.frameText || "").trim() : "";
  const edge = framed ? FRAME_BORDER + FRAME_PADDING : 0;
  const box = QR_SIZE + QR_PADDING * 2;
  const textWidth = text ? measureLabel(text) : 0;
  const inner = Math.max(box, text ? textWidth + LABEL_SIDE * 2 : 0);
  const width = inner + edge * 2;
  const height = box + edge * 2 + (text ? LABEL_HEIGHT + LABEL_GAP : 0);

  const svg = svgNode("svg", { viewBox: `0 0 ${width} ${height}`, width, height });
  const defs = svg.appendChild(svgNode("defs"));

  // A colour, or a gradient from the top left to the bottom right like CSS "linear-gradient(135deg, …)"
  const fill = (id, x, y, w, h, color, gradient) => {
    if (!gradient) return color;
    const reach = (w + h) / 4;
    const [cx, cy] = [x + w / 2, y + h / 2];
    const node = svgNode("linearGradient", { id, gradientUnits: "userSpaceOnUse", x1: cx - reach, y1: cy - reach, x2: cx + reach, y2: cy + reach });
    node.append(svgNode("stop", { offset: 0, "stop-color": gradient[0] }), svgNode("stop", { offset: 1, "stop-color": gradient[1] }));
    defs.appendChild(node);
    return `url(#${id})`;
  };

  if (framed) {
    const border = safeColor(design.frameColor, "#000000");
    const corners = FRAME_CORNERS[design.frameStyle] || DEFAULT_CORNERS;
    const background = design.frameBgTransparent
      ? "none"
      : fill("frame-background", 0, 0, width, height, safeColor(design.frameBgColor, "#ffffff"),
          design.frameBgUseGradient && [safeColor(design.frameBgColor1, "#ffffff"), safeColor(design.frameBgColor2, "#ffffff")]);
    const half = FRAME_BORDER / 2;
    svg.appendChild(svgNode("path", {
      d: roundedPath(half, half, width - FRAME_BORDER, height - FRAME_BORDER, corners.map((radius) => Math.max(0, radius - half))),
      fill: background,
      stroke: border,
      "stroke-width": FRAME_BORDER,
    }));
    if (text) {
      const color = safeColor(design.frameTextColor, border);
      // An SVG is shown with the reader's own fonts, which write any script
      if (!forPdf || PLAIN_TEXT.test(text)) {
        const label = svgNode("text", {
          x: width / 2, y: edge + LABEL_HEIGHT / 2 + LABEL_FONT * 0.36,
          "text-anchor": "middle", "font-family": "helvetica, Arial, sans-serif", "font-weight": "bold", "font-size": LABEL_FONT, fill: color,
        });
        label.textContent = text;
        svg.appendChild(label);
      } else {
        svg.appendChild(svgNode("image", { x: edge, y: edge, width: inner, height: LABEL_HEIGHT, href: labelPicture(text, inner, color) }));
      }
    }
  }

  const boxX = (width - box) / 2;
  const boxY = height - edge - box;
  if (!design.patternBgTransparent && !design.bgTransparent) {
    const base = safeColor(design.patternBgColor, safeColor(design.bgColor, "#ffffff"));
    svg.appendChild(svgNode("path", {
      d: roundedPath(boxX, boxY, box, box, DEFAULT_CORNERS),
      fill: fill("code-background", boxX, boxY, box, box, base,
        (design.patternBgUseGradient || design.useGradientBg) &&
          [safeColor(design.patternBgColor1, safeColor(design.bgColor1, base)), safeColor(design.patternBgColor2, safeColor(design.bgColor2, base))]),
    }));
  }

  const code = await drawCode(value, design);
  code.setAttribute("x", String(boxX + QR_PADDING));
  code.setAttribute("y", String(boxY + QR_PADDING));
  code.setAttribute("width", String(QR_SIZE));
  code.setAttribute("height", String(QR_SIZE));
  svg.appendChild(code);
  return { svg, width, height };
}

/**
 * Downloads a designed QR code as a PDF.
 * @param {string} value - what the code holds
 * @param {object} design - its design (frame, colours, logo)
 * @param {{ filename?: string, size?: number }} options - size: the page's longest side in px, 96 to the inch
 */
export async function downloadQrPdf(value, design, { filename = "qr-code", size = 1024 } = {}) {
  const [{ jsPDF }, { svg2pdf }, { svg, width, height }] = await Promise.all([
    import("jspdf"),
    import("svg2pdf.js"),
    drawDesign(value, design || {}, { forPdf: true }),
  ]);
  const points = (size / Math.max(width, height)) * 0.75;
  const page = { width: width * points, height: height * points };
  const pdf = new jsPDF({ orientation: width > height ? "landscape" : "portrait", unit: "pt", format: [page.width, page.height], compress: true });
  await svg2pdf(svg, pdf, { x: 0, y: 0, ...page });
  pdf.save(`${filename}.pdf`);
}

/** Downloads a designed QR code as an SVG; the options are those of downloadQrPdf. */
export async function downloadQrSvg(value, design, { filename = "qr-code", size = 1024 } = {}) {
  const { svg, width, height } = await drawDesign(value, design || {});
  // The size it opens at; being shapes, it can be resized to anything
  const scale = size / Math.max(width, height);
  svg.setAttribute("width", String(Math.round(width * scale)));
  svg.setAttribute("height", String(Math.round(height * scale)));
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${filename}.svg`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
