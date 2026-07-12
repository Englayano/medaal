// injects the hashed build assets + fonts into dist/sw.js precache list
import fs from "node:fs";
import path from "node:path";

const dist = "dist";
const assets = fs
  .readdirSync(path.join(dist, "assets"))
  .filter((f) => f.startsWith("index-")) // app shell only; xlsx/pdf chunks cache at first use
  .map((f) => "/assets/" + f);
const fonts = fs.readdirSync(path.join(dist, "fonts")).map((f) => "/fonts/" + f);

const swPath = path.join(dist, "sw.js");
let code = fs.readFileSync(swPath, "utf8");
code = code.replace("const BUILD_ASSETS = [];", `const BUILD_ASSETS = ${JSON.stringify([...assets, ...fonts])};`);
fs.writeFileSync(swPath, code);
console.log("sw precache injected:", assets.length + fonts.length, "assets");
