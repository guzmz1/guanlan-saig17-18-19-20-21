import { chromium } from "playwright";
import "tsx/cjs";
import { createRequire } from "node:module";
const { parseBatch, samples } = createRequire(import.meta.url)(
  "../../核心业务/记账与备料引擎.ts",
);
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage();
  p.on("pageerror", (e) => console.log(e.message));

  await p.route("http://localhost:9091/**", (r) => {
    const file = r.request().url().split("/").pop();
    return file
      ? r.fulfill({
          path: file.endsWith(".wav")
            ? "work/voice-test/" + file
            : "public/speech/" + file,
        })
      : r.fulfill({
          contentType: "text/html",
          body: '<script src="/vosk.js"></script>',
        });
  });
  await p.goto("http://localhost:9091/");
  const out = await p.evaluate(async () => {
    const model = await Vosk.createModel("/cn.tar.gz", -1);
    const c = new AudioContext({ sampleRate: 16000 });
    const out = [];
    const words = (await (await fetch("/words.txt")).text())
      .trim()
      .split(/\s+/)
      .map((w) => w.replaceAll("$", " "));
    for (let i = 0; i < 10; i++) {
      const buf = await c.decodeAudioData(
        await (await fetch("/" + i + ".wav")).arrayBuffer(),
      );
      const rec = new model.KaldiRecognizer(
        c.sampleRate,
        JSON.stringify(words),
      );
      const text = await new Promise((r) => {
        rec.on("result", (v) => r(v.result.text.replaceAll(" ", "")));
        rec.acceptWaveform(buf);
        rec.retrieveFinalResult();
      });
      rec.remove();
      console.log(i, text);
      out.push(text);
    }
    return out;
  });
  let passed = 0;
  out.forEach((text, i) => {
    const [, kind, cents] = samples[i];
    let ok = false;
    try {
      const rows = parseBatch(text);
      ok =
        rows.length === 1 &&
        rows[0].amountCents === cents &&
        rows[0].kind === kind;
    } catch {}
    if (ok) passed++;
    console.log(ok ? "✓" : "×", text);
  });
  console.log("合成语音收支与金额符合预期", passed, "/10");
  if (passed < 9) process.exitCode = 1;
} finally {
  await b.close();
}
