// ============================================================
// PHINE-ERP — brand asset rasterizer.
// Renders public/brand/logo-mark.svg (64-unit viewBox) into:
//   public/brand/logo.png      512×512 transparent (legacy references:
//                              server exports, PDF/XLSX embed, Entity.logoUrl)
//   public/brand/logo-512.png  512×512 transparent
//   src/app/apple-icon.png     180×180 transparent (Apple touch icon)
// Run: bun scripts/build-brand-assets.ts
// ============================================================
import sharp from "sharp";
import path from "path";

const BRAND = path.join(process.cwd(), "public", "brand");
const MARK = path.join(BRAND, "logo-mark.svg");

async function render(size: number) {
  // 64-unit viewBox → density scaled so librsvg rasterizes the SVG natively at size
  const density = Math.round(72 * (size / 64));
  return sharp(MARK, { density }).resize(size, size).png().toBuffer();
}

async function main() {
  const buf512 = await render(512);
  await sharp(buf512).toFile(path.join(BRAND, "logo.png"));
  await sharp(buf512).toFile(path.join(BRAND, "logo-512.png"));

  // Apple touch icon: rendered at 512 then resized to 180 — alpha preserved
  const buf180 = await sharp(buf512).resize(180, 180).png().toBuffer();
  await sharp(buf180).toFile(path.join(process.cwd(), "src", "app", "apple-icon.png"));

  for (const f of ["logo.png", "logo-512.png"]) {
    const meta = await sharp(path.join(BRAND, f)).metadata();
    console.log(`${f}: ${meta.width}x${meta.height} alpha=${meta.hasAlpha}`);
  }
  const apple = await sharp(path.join(process.cwd(), "src", "app", "apple-icon.png")).metadata();
  console.log(`apple-icon.png: ${apple.width}x${apple.height} alpha=${apple.hasAlpha}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
