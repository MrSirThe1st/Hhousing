const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { test } = require("node:test");
const ts = require("typescript");

function load(file, imports) {
  const path = resolve(__dirname, "..", file);
  const { outputText } = ts.transpileModule(readFileSync(path, "utf8"), {
    fileName: path,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  });
  const exports = {};
  new Function("require", "exports", outputText)((key) => imports[key] ?? {}, exports);
  return exports;
}

const photos = load("src/lib/upload-maintenance-photo.ts", {
  "./supabase": { supabase: { storage: { from: () => ({}) } } }
});

test("maintenance photo format keeps jpeg default and supported picker types", () => {
  assert.deepEqual(photos.resolveMaintenancePhotoFormat(null, "file://shot"), {
    ext: "jpg",
    contentType: "image/jpeg"
  });
  assert.deepEqual(photos.resolveMaintenancePhotoFormat("image/png", "file://shot"), {
    ext: "png",
    contentType: "image/png"
  });
  assert.deepEqual(photos.resolveMaintenancePhotoFormat("image/heic", "file://shot.HEIC"), {
    ext: "heic",
    contentType: "image/heic"
  });
  assert.deepEqual(photos.resolveMaintenancePhotoFormat("image/webp", "file://shot.webp"), {
    ext: "webp",
    contentType: "image/webp"
  });
});

test("maintenance photo object path stays organization and user scoped", () => {
  assert.equal(
    photos.buildMaintenancePhotoObjectPath("org-1", "user-1", "jpg", "1710000000-abc"),
    "org-1/maintenance/user-1/1710000000-abc.jpg"
  );
});

test("maintenance submit reuses uploaded paths and deletes them on cancel", () => {
  const source = readFileSync(resolve(__dirname, "..", "app/maintenance/index.tsx"), "utf8");
  assert.match(source, /photo\.uploadedPath\s*\?\? await uploadMaintenancePhoto/);
  assert.match(source, /deleteMaintenancePhotos\(uploadedPaths\)/);
  assert.match(source, /pending=\{submitting\}/);
});
