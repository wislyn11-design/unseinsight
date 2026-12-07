import { randomInt } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";

export const runtime = "nodejs";

const downloadSize = { width: 1080, height: 1920 };
const previewSize = { width: 432, height: 768 };
const extensions = ["png", "webp", "jpg", "jpeg", "PNG", "WEBP", "JPG", "JPEG"];
const backgroundNames = ["bg-talisman1", "bg-talisman2", "bg-talisman3", "bg-talisman4", "bg-talisman5"];
const maxInputPixels = 24_000_000;
const supportedThemes = new Set([...backgroundNames, "gold", "moon", "stars", "starlit"]);

function text(value: unknown, max: number) {
  return typeof value === "string" && value.length <= max ? value.trim() : "";
}

async function readImage(folder: "talisman" | "hanja", name: string) {
  const root = join(process.cwd(), "public");
  const directories = folder === "talisman"
    ? [join(root, "talisman")]
    : [join(root, "images", "hanja"), join(root, "hanja")];
  for (const directory of directories) {
    for (const extension of extensions) {
      try {
        return await readFile(join(directory, `${name}.${extension}`));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
    }
  }
  return null;
}

async function chooseBackground(requestedName: string) {
  const candidates = requestedName ? [requestedName] : [...backgroundNames];
  while (candidates.length > 0) {
    const [template] = candidates.splice(randomInt(candidates.length), 1);
    const background = await readImage("talisman", template);
    if (background) return { template, background };
  }
  return null;
}

function pngData(bytes: Buffer) {
  return `data:image/png;base64,${bytes.toString("base64")}`;
}

function isNeutralMatte(r: number, g: number, b: number) {
  return Math.min(r, g, b) >= 155 && Math.max(r, g, b) - Math.min(r, g, b) <= 24;
}

function hasLightMatte(data: Buffer, width: number, height: number) {
  const span = Math.max(1, Math.floor(Math.min(width, height) * .07));
  let matteCorners = 0;
  for (const [left, top] of [[0, 0], [width - span, 0], [0, height - span], [width - span, height - span]]) {
    let clear = 0;
    let neutral = 0;
    for (let y = top; y < top + span; y++) {
      for (let x = left; x < left + span; x++) {
        const i = (y * width + x) * 4;
        if (data[i + 3] < 32) clear++;
        else if (isNeutralMatte(data[i], data[i + 1], data[i + 2])) neutral++;
      }
    }
    if (clear > span * span * .15) return false;
    if (neutral >= span * span * .7) matteCorners++;
  }
  return matteCorners >= 3;
}

async function brushLayer(bytes: Buffer, size: number) {
  const { data, info: { width, height } } = await sharp(bytes, { limitInputPixels: maxInputPixels })
    .autoOrient()
    .resize({ width: 1300, height: 1300, fit: "inside", withoutEnlargement: true })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (hasLightMatte(data, width, height)) {
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const span = Math.max(r, g, b) - Math.min(r, g, b);
      // Opaque light gray/white tiles are baked into some gold source images.
      // Keep the warm foil and soften its partly matted edges.
      if (isNeutralMatte(r, g, b)) {
        data[i + 3] = 0;
      } else if (Math.min(r, g, b) >= 155 && span < 44) {
        const alpha = (span - 24) / 20;
        data[i + 3] = Math.round(data[i + 3] * alpha);
        for (let channel = 0; channel < 3; channel++) {
          data[i + channel] = Math.max(0, Math.min(255, Math.round(240 + (data[i + channel] - 240) / alpha)));
        }
      }
    }
  }
  return pngData(await sharp(data, { raw: { width, height, channels: 4 } })
    .resize(size, size, { fit: "contain", background: "#00000000" })
    .png()
    .toBuffer());
}

async function readPayload(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let payload = "";
  let bytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) return JSON.parse(payload + decoder.decode());
    bytes += value.byteLength;
    if (bytes > 4096) {
      await reader.cancel();
      return null;
    }
    payload += decoder.decode(value, { stream: true });
  }
}

let koreanFont: Promise<ArrayBuffer> | undefined;
function previewFont() {
  koreanFont ??= readFile(join(process.cwd(), "public/fonts/talisman/NotoSansKR-Medium.ttf"))
    .then(bytes => Uint8Array.from(bytes).buffer)
    .catch(error => {
      koreanFont = undefined;
      throw error;
    });
  return koreanFont;
}

export async function POST(request: Request) {
  const payload = await readPayload(request).catch(() => null);
  const monthId = text(payload?.monthId, 7);
  const hanja = text(payload?.hanja, 2);
  const variant = payload?.variant ?? "download";
  const requestedTheme = text(payload?.theme, 12);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(monthId) || !/^\p{Script=Han}$/u.test(hanja)
      || (payload?.theme != null && (!requestedTheme || !supportedThemes.has(requestedTheme)))
      || (variant !== "preview" && variant !== "download")) {
    return Response.json({ error: "부적 이미지 요청 정보가 올바르지 않습니다." }, { status: 400 });
  }
  const backgroundName = requestedTheme && !backgroundNames.includes(requestedTheme)
    ? backgroundNames[(Number(monthId.slice(-2)) - 1) % backgroundNames.length]
    : requestedTheme;
  const preview = variant === "preview";
  const size = preview ? previewSize : downloadSize;
  const scale = (pixels: number) => pixels * size.width / downloadSize.width;
  const glyphSize = Math.round(scale(662));
  try {
    const [selection, glyph] = await Promise.all([chooseBackground(backgroundName), readImage("hanja", hanja)]);
    if (!selection || !glyph) {
      const file = !selection ? backgroundName || "bg-talisman1~5" : hanja;
      return Response.json({ error: `부적 이미지 파일을 찾지 못했습니다. (${file})` }, { status: 404 });
    }
    const { template, background } = selection;
    const [backgroundPng, brushImage, font] = await Promise.all([
      sharp(background, { limitInputPixels: maxInputPixels }).autoOrient()
        .resize(size.width, size.height, { fit: "cover" }).png().toBuffer(),
      brushLayer(glyph, glyphSize),
      previewFont(),
    ]);
    const response = new ImageResponse(
      <div style={{ ...size, display: "flex", position: "relative", backgroundColor: "#1A1916", fontFamily: "Talisman Korean" }}>
        <img width={size.width} height={size.height} src={pngData(backgroundPng)} alt="" style={{ position: "absolute", top: 0, left: 0 }} />
        <img width={glyphSize} height={glyphSize} src={brushImage} alt="" style={{
          position: "absolute", left: (size.width - glyphSize) / 2, top: (size.height - glyphSize) / 2,
        }} />
        {!preview && <div style={{
          position: "absolute", width: size.width, height: size.height, top: 0, left: 0,
          backgroundImage: "linear-gradient(118deg,transparent 37%,#9BDBEA0D 44%,#E2BCFA20 48%,#FFF0BF27 51%,#FFC97617 55%,transparent 63%)",
          maskImage: "radial-gradient(ellipse at 50% 51%,black 5%,transparent 74%)",
        }} />}
        {preview && [208, 356, 504].map(top => <div key={top} style={{
          position: "absolute", top, left: 0, width: size.width, height: 48,
          display: "flex", alignItems: "center", justifyContent: "center",
          transform: "rotate(-28deg)", fontSize: 29, letterSpacing: 7,
          color: "#FFF2D9", opacity: .35, textShadow: "0px 1px 3px #07070A",
        }}>운세인사이트</div>)}
      </div>,
      {
        ...size,
        fonts: [{ name: "Talisman Korean", data: font, weight: 400, style: "normal" }],
        headers: { "Cache-Control": "no-store", "X-Talisman-Template": template },
      },
    );
    return new Response(await response.arrayBuffer(), { headers: response.headers });
  } catch (error) {
    console.error("부적 이미지 생성 실패", error);
    return Response.json({ error: "부적 이미지를 만들지 못했습니다." }, { status: 500 });
  }
}
