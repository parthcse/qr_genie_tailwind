// A colour as the design editor saves it (#rgb / #rrggbb / #rrggbbaa, rgb()/rgba(), or a colour name). Anything else
// is refused, so a saved design can't smuggle markup or CSS into the SVG, print or download output.
const COLOR = /^(#[0-9a-f]{3,8}|rgba?\(\s*[\d.\s,%]+\)|[a-z]{3,20})$/i;

export const safeColor = (value, fallback) => (typeof value === "string" && COLOR.test(value.trim()) ? value.trim() : fallback);

/**
 * Cleans a design object from the browser before it's saved (api/create-dynamic): colour fields must be colours,
 * other text is capped at 100 characters, and only flat values (text, numbers, true/false, null) are kept. The logo is
 * passed through unchanged; the caller checks it.
 */
export function sanitizeDesign(design) {
  const clean = {};
  for (const [key, value] of Object.entries(design || {})) {
    if (!/^[A-Za-z][A-Za-z0-9]{0,39}$/.test(key)) continue;
    if (key === "logo") clean.logo = value;
    else if (value === null || typeof value === "boolean") clean[key] = value;
    else if (typeof value === "number") { if (Number.isFinite(value)) clean[key] = value; }
    else if (typeof value === "string") {
      if (/color/i.test(key)) { if (COLOR.test(value.trim())) clean[key] = value.trim(); }
      else clean[key] = value.slice(0, 100);
    }
  }
  return clean;
}

// qr-code-styling options for a designed QR code (pattern, colours, corners, logo). Shared by the on-screen
// QR code (components/qr/DesignedQRCode.js) and the downloads (lib/qr/qrDownload.js); no React, so it runs anywhere.

// Directions in radians, as qr-code-styling wants them: 0 is left to right, a quarter turn is top to bottom
const GRADIENT_ROTATION = { horizontal: 0, vertical: Math.PI / 2, diagonal: Math.PI / 4, "inverse-diagonal": (3 * Math.PI) / 4 };

const gradientOf = (direction, color1, color2) => ({
  type: direction === "radial" ? "radial" : "linear",
  rotation: GRADIENT_ROTATION[direction] ?? GRADIENT_ROTATION.diagonal,
  colorStops: [
    { offset: 0, color: color1 },
    { offset: 1, color: color2 },
  ],
});

export const createQRConfig = (size, value, designData) => {
  // Map pattern styles to qr-code-styling types
  const patternTypeMap = {
    classic: "square",
    dots: "dots",
    rounded: "rounded",
    pixels: "extra-rounded",
    grid: "classy",
  };

  // Map corner styles
  const cornerTypeMap = {
    square: "square",
    rounded: "extra-rounded",
    circle: "dot",
    "extra-rounded": "extra-rounded",
  };

  // The pattern's colour, or its gradient
  const patternColor = designData?.patternColor || designData?.qrColor || "#000000";
  const patternGradient =
    designData?.patternUseGradient && designData.patternColor1 && designData.patternColor2
      ? gradientOf(designData.patternGradientType || "vertical", designData.patternColor1, designData.patternColor2)
      : null;

  // The background, unless it's transparent. Its usual gradient runs corner to corner, like the box around the code.
  const isTransparentBg = designData?.patternBgTransparent || designData?.bgTransparent;
  const backgroundColor = designData?.patternBgColor || designData?.bgColor || "#ffffff";
  const backgroundGradient = designData?.patternBgUseGradient
    ? gradientOf(
        designData.patternBgGradientType,
        designData.patternBgColor1 || designData.bgColor1 || backgroundColor,
        designData.patternBgColor2 || designData.bgColor2 || backgroundColor
      )
    : null;

  // Determine corner frame color
  const cornerFrameColor = designData?.cornerFrameColor || designData?.patternColor || "#000000";
  const cornerDotColor = designData?.cornerDotColor || designData?.patternColor || "#000000";

  // Build configuration object for QRCodeStyling
  const qrConfig = {
    width: size,
    height: size,
    type: "svg",
    data: value,
    margin: 1,
    qrOptions: {
      typeNumber: 0,
      mode: "Byte",
      errorCorrectionLevel: designData?.logo ? "H" : "M",
    },
    dotsOptions: {
      type: patternTypeMap[designData?.patternStyle] || "square",
      color: patternColor,
      ...(patternGradient && { gradient: patternGradient }),
    },
    cornersSquareOptions: {
      type: cornerTypeMap[designData?.cornerFrameStyle] || "square",
      color: cornerFrameColor,
    },
    cornersDotOptions: {
      type: cornerTypeMap[designData?.cornerDotStyle] || "square",
      color: cornerDotColor,
    },
  };

  // Only include backgroundOptions if background is not transparent
  // When transparent, omit backgroundOptions entirely to let SVG handle transparency correctly
  if (!isTransparentBg) {
    qrConfig.backgroundOptions = {
      color: backgroundColor,
      ...(backgroundGradient && { gradient: backgroundGradient }),
    };
  }

  // Only add imageOptions and image if logo exists
  if (designData?.logo) {
    qrConfig.image = designData.logo;
    qrConfig.imageOptions = {
      // The logo is already a data URL. The library's own copy of it would be fetched, which the site's security policy
      // blocks, and then nothing is drawn at all.
      saveAsBlob: false,
      hideBackgroundDots: true,
      imageSize: 0.4,
      margin: 0,
      crossOrigin: "anonymous",
    };
  }

  return qrConfig;
};
