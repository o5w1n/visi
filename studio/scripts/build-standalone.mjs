import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const studioRoot = path.resolve(__dirname, "..");
const repoRoot = path.resolve(studioRoot, "..");

const FAVICON =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Cdefs%3E%3CradialGradient id='g' cx='35%25' cy='30%25' r='70%25'%3E%3Cstop offset='0%25' stop-color='%2393c5fd'/%3E%3Cstop offset='55%25' stop-color='%233b82f6'/%3E%3Cstop offset='100%25' stop-color='%231d4ed8'/%3E%3C/radialGradient%3E%3C/defs%3E%3Ccircle cx='16' cy='16' r='15' fill='url(%23g)'/%3E%3Crect x='10.5' y='11.5' width='3.5' height='8' rx='1.75' fill='%23fff'/%3E%3Crect x='18' y='11.5' width='3.5' height='8' rx='1.75' fill='%23fff'/%3E%3C/svg%3E";

const result = await build({
  entryPoints: [path.join(studioRoot, "src/main.tsx")],
  bundle: true,
  minify: true,
  write: false,
  format: "iife",
  target: ["es2020"],
  jsx: "automatic",
  define: {
    "process.env.NODE_ENV": '"production"',
  },
  alias: {
    "visi-react": path.join(repoRoot, "src/react/index.ts"),
    "@visi-core": path.join(repoRoot, "src/core"),
    react: path.join(studioRoot, "node_modules/react"),
    "react-dom": path.join(studioRoot, "node_modules/react-dom"),
  },
  outdir: path.join(studioRoot, "dist-single"),
});

let jsCode = "";
let cssCode = "";
for (const file of result.outputFiles) {
  if (file.path.endsWith(".js")) jsCode += file.text;
  else if (file.path.endsWith(".css")) cssCode += file.text;
}

const safeJs = jsCode.replace(/<\/script/gi, "<\\/script");
const safeCss = cssCode.replace(/<\/style/gi, "<\\/style");

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>visi · Avatar Studio — Live WebGL Agent Avatar Workbench</title>
  <link rel="icon" type="image/svg+xml" href="${FAVICON}" />
  <style>${safeCss}
  html, body, #root { height: 100%; min-height: 100vh; }
  </style>
</head>
<body>
  <div id="root"></div>
  <script>${safeJs}</script>
</body>
</html>
`;

const outDir = path.join(studioRoot, "dist");
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, "visi-avatar-studio.html");
fs.writeFileSync(outFile, html, "utf8");
console.log(`Built standalone studio: ${outFile} (${Math.round(html.length / 1024)} kB)`);
