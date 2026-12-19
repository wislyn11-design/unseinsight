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
const supportedThemes = new Set([...backgroundNames, "gold", "moon", "stars", "starlit", "custom"]);

function text(value: unknown, max: number) {
  return typeof value === "string" && value.length <= max ? value.trim() : "";
}

function clamp(value: number, min: number, max: number, fallback: number) {
  return Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
}

function isAllowedRemoteUrl(rawUrl: string) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host.startsWith("127.") ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.")
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function fetchRemoteImage(url: string) {
  if (!isAllowedRemoteUrl(url)) return null;
  const response = await fetch(url, { cache: "force-cache" });
  if (!response.ok) return null;
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.startsWith("image/")) return null;
  const arrayBuffer = await response.arrayBuffer();
  if (arrayBuffer.byteLength > 15 * 1024 * 1024) return null;
  return Buffer.from(arrayBuffer);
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

async function chooseBackground(requestedName: string, backgroundUrl: string) {
  if (backgroundUrl) {
    const remote = await fetchRemoteImage(backgroundUrl);
    if (remote) return { template: "custom", background: remote };
  }
  const candidates =
    requestedName && requestedName !== "custom" ? [requestedName] : [...backgroundNames];
  while (candidates.length > 0) {
    const [template] = candidates.splice(randomInt(candidates.length), 1);
    const background = await readImage("talisman", template);
    if (background) return { template, background };
  }
  return null;
}

async function chooseGlyph(hanja: string, hanjaImageUrl: string) {
  if (hanjaImageUrl) {
    const remote = await fetchRemoteImage(hanjaImageUrl);
    if (remote) return remote;
  }
  if (hanja && /^\p{Script=Han}$/u.test(hanja)) {
    return readImage("hanja", hanja);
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
  const span = Math.max(1, Math.floor(Math.min(width, height) * 0.07));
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
    if (clear > span * span * 0.15) return false;
    if (neutral >= span * span * 0.7) matteCorners++;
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
    if (bytes > 12288) {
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
  const hanja = text(payload?.hanja, 8);
  const variant = payload?.variant ?? "download";
  const requestedTheme = text(payload?.theme, 12);
  const backgroundUrl = text(payload?.backgroundUrl, 1000);
  const hanjaImageUrl = text(payload?.hanjaImageUrl, 1000);
  const allowTextGlyph = Boolean(payload?.allowTextGlyph);
  const quote = text(payload?.quote, 90);
  const dateLabel = text(payload?.dateLabel, 40);

  // 인장(낙관) 선택 파라미터
  const sealUrl = text(payload?.sealUrl, 1000);
  const sealX = clamp(Number(payload?.sealX), 5, 95, 50);
  const sealY = clamp(Number(payload?.sealY), 5, 95, 84);
  const sealSizeBase = clamp(Number(payload?.sealSize), 50, 320, 110);

  if (
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(monthId) ||
    (!hanja && !hanjaImageUrl) ||
    (payload?.theme != null && (!requestedTheme || !supportedThemes.has(requestedTheme))) ||
    (variant !== "preview" && variant !== "download")
  ) {
    return Response.json({ error: "부적 이미지 요청 정보가 올바르지 않습니다." }, { status: 400 });
  }

  const backgroundName = requestedTheme && !backgroundNames.includes(requestedTheme) && requestedTheme !== "custom"
    ? backgroundNames[(Number(monthId.slice(-2)) - 1) % backgroundNames.length]
    : requestedTheme;
  const preview = variant === "preview";
  const size = preview ? previewSize : downloadSize;
  const scale = (pixels: number) => pixels * size.width / downloadSize.width;
  const glyphSize = Math.round(scale(662));
  const sealW = Math.round(scale(sealSizeBase));

  try {
    const [selection, glyph, sealRaw] = await Promise.all([
      chooseBackground(backgroundName, backgroundUrl),
      chooseGlyph(hanja, hanjaImageUrl),
      sealUrl ? fetchRemoteImage(sealUrl) : Promise.resolve(null),
    ]);

    if (!selection) {
      return Response.json({ error: "부적 배경 이미지를 찾지 못했습니다." }, { status: 404 });
    }
    if (!glyph && !allowTextGlyph) {
      return Response.json({ error: `부적 한자 이미지를 찾지 못했습니다. (${hanjaImageUrl || hanja})` }, { status: 404 });
    }

    const { template, background } = selection;
    const [backgroundPng, brushImage, sealImage, font] = await Promise.all([
      sharp(background, { limitInputPixels: maxInputPixels }).autoOrient()
        .resize(size.width, size.height, { fit: "cover" }).png().toBuffer(),
      glyph ? brushLayer(glyph, glyphSize) : Promise.resolve(null),
      sealRaw ? brushLayer(sealRaw, sealW) : Promise.resolve(null),
      previewFont(),
    ]);

    const sealLeft = Math.round((size.width * sealX) / 100 - sealW / 2);
    const sealTop = Math.round((size.height * sealY) / 100 - sealW / 2);

    // 텍스트 폴백 글자 크기 (1글자 ~ 4글자 자동 조절)
    const charLen = [...hanja].length;
    const textGlyphPx = Math.round(
      scale(charLen <= 1 ? 390 : charLen === 2 ? 250 : charLen === 3 ? 185 : 150),
    );

    const response = new ImageResponse(
      <div style={{ ...size, display: "flex", position: "relative", backgroundColor: "#1A1916", fontFamily: "Talisman Korean" }}>
        <img width={size.width} height={size.height} src={pngData(backgroundPng)} alt="" style={{ position: "absolute", top: 0, left: 0 }} />

        {brushImage ? (
          <img
            width={glyphSize}
            height={glyphSize}
            src={brushImage}
            alt=""
            style={{
              position: "absolute",
              left: (size.width - glyphSize) / 2,
              top: (size.height - glyphSize) / 2,
            }}
          />
        ) : (
          <div
            style={{
              position: "absolute",
              left: Math.round(scale(140)),
              top: Math.round(scale(620)),
              width: size.width - Math.round(scale(280)),
              height: Math.round(scale(640)),
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              textAlign: "center",
              fontSize: textGlyphPx,
              lineHeight: 1.15,
              color: "#EFC874",
              textShadow: "0px 6px 26px rgba(0, 0, 0, 0.85)",
              letterSpacing: charLen > 1 ? Math.round(scale(8)) : 0,
            }}
          >
            {hanja}
          </div>
        )}

        {!preview && <div style={{
          position: "absolute", width: size.width, height: size.height, top: 0, left: 0,
          backgroundImage: "linear-gradient(118deg,transparent 37%,#9BDBEA0D 44%,#E2BCFA20 48%,#FFF0BF27 51%,#FFC97617 55%,transparent 63%)",
          maskImage: "radial-gradient(ellipse at 50% 51%,black 5%,transparent 74%)",
        }} />}

        {/* 처방 글귀 영역 */}
        {quote && (
          <div style={{
            position: "absolute",
            top: Math.round(scale(1305)),
            left: Math.round(scale(92)),
            width: size.width - Math.round(scale(184)),
            height: Math.round(scale(235)),
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: `${Math.round(scale(18))}px ${Math.round(scale(28))}px`,
            borderRadius: Math.round(scale(20)),
            backgroundImage: "linear-gradient(180deg, rgba(14,13,11,0.12) 0%, rgba(14,13,11,0.62) 25%, rgba(14,13,11,0.62) 75%, rgba(14,13,11,0.12) 100%)",
          }}>
            {dateLabel && (
              <div style={{
                display: "flex",
                fontSize: Math.round(scale(24)),
                letterSpacing: Math.round(scale(1.5)),
                color: "#E8C984",
                marginBottom: Math.round(scale(12)),
                textShadow: "0px 2px 6px rgba(0,0,0,0.85)",
              }}>
                {dateLabel}
              </div>
            )}
            <div style={{
              display: "flex",
              fontSize: Math.round(scale(34)),
              lineHeight: 1.48,
              color: "#FFF7E8",
              textAlign: "center",
              wordBreak: "keep-all",
              textShadow: "0px 2px 10px rgba(0,0,0,0.92)",
            }}>
              {`“${quote}”`}
            </div>
          </div>
        )}

        {/* 인장(낙관) 합성 레이어 */}
        {sealImage && (
          <img
            width={sealW}
            height={sealW}
            src={sealImage}
            alt=""
            style={{
              position: "absolute",
              left: sealLeft,
              top: sealTop,
              opacity: 0.94,
            }}
          />
        )}

        {preview && [208, 356, 504].map(top => <div key={top} style={{
          position: "absolute", top, left: 0, width: size.width, height: 48,
          display: "flex", alignItems: "center", justifyContent: "center",
          transform: "rotate(-28deg)", fontSize: 29, letterSpacing: 7,
          color: "#FFF2D9", opacity: 0.35, textShadow: "0px 1px 3px #07070A",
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