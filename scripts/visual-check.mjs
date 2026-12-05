import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputDir = process.env.VISUAL_OUTPUT_DIR
  ? path.resolve(root, process.env.VISUAL_OUTPUT_DIR)
  : path.join(root, "artifacts", "visual-browser");
let baseUrl;
let origin;
const viewports = [
  { name: "small-smartphone", width: 320, height: 844, isMobile: true },
  { name: "compact-smartphone", width: 360, height: 844, isMobile: true },
  { name: "375px", width: 375, height: 812, isMobile: true },
  { name: "smartphone", width: 390, height: 844, isMobile: true },
  { name: "430px", width: 430, height: 932, isMobile: true },
  { name: "768px", width: 768, height: 1024, isMobile: false },
  { name: "tablet", width: 820, height: 1180, isMobile: false },
  { name: "1024px", width: 1024, height: 768, isMobile: false },
  { name: "desktop", width: 1440, height: 900, isMobile: false },
  { name: "wide", width: 1920, height: 1080, isMobile: false },
];
const studioViewports = viewports.filter((viewport) => viewport.width >= 375);
const prompt7Viewports = viewports.filter((viewport) => viewport.width === 390 || viewport.width === 1440);
const interfaceMode = process.env.VISUAL_PROFILE === "interface-refinement";
const materiaOnly = process.argv.includes("--materia");
const studioMaterialsOnly = process.argv.includes("--studio-materials");
const enforcePrompt7 = process.env.VISUAL_EXPECT_PROMPT7 !== "false";

let viteProcess;
let viteOutput = "";
let browser;
const report = {
  generatedAt: new Date().toISOString(),
  viewports: [],
  prompt7Captures: [],
  materia: [],
  blockedExternalRequests: [],
  pageErrors: [],
};

function contrastRatio(foreground, background) {
  function luminance(cssColor) {
    const rgb = cssColor.match(/\d+(?:\.\d+)?/g).slice(0, 3).map((component) => Number(component) / 255);
    const linear = rgb.map((value) => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
    return linear[0] * .2126 + linear[1] * .7152 + linear[2] * .0722;
  }
  const a = luminance(foreground);
  const b = luminance(background);
  return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function findAvailablePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  assert.ok(address && typeof address === "object", "Impossibile allocare una porta locale per Vite.");
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return address.port;
}

async function waitForVite(url) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    if (viteProcess.exitCode !== null) {
      throw new Error(`La fixture Vite si è chiusa all'avvio.\n${viteOutput}`);
    }
    try {
      const response = await fetch(url);
      if (response.ok && viteProcess.exitCode === null) {
        const document = await response.text();
        if (document.includes("/src/visual-preview/main.tsx")) return;
      }
    } catch {
      // Il server non è ancora in ascolto.
    }
    await delay(250);
  }
  throw new Error(`Timeout avviando la fixture Vite.\n${viteOutput}`);
}

async function newIsolatedPage(viewport, { reducedMotion = true } = {}) {
  const page = await browser.newPage();
  await page.setViewport({
    width: viewport.width,
    height: viewport.height,
    deviceScaleFactor: 1,
    isMobile: viewport.isMobile,
    hasTouch: viewport.isMobile,
  });
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: reducedMotion ? "reduce" : "no-preference" }]);
  await page.setRequestInterception(true);
  page.on("request", (request) => {
    const requestUrl = request.url();
    let requestOrigin = "";
    try {
      requestOrigin = new URL(requestUrl).origin;
    } catch {
      // Schemi non HTTP (data:, blob:, about:) non hanno un origin standard.
    }

    if (requestOrigin === origin || /^(data|blob|about):/.test(requestUrl)) {
      void request.continue().catch(() => {});
      return;
    }

    report.blockedExternalRequests.push(requestUrl);
    void request.abort("blockedbyclient").catch(() => {});
  });
  page.on("pageerror", (error) => {
    report.pageErrors.push(`${viewport.name}: ${error.message}`);
  });
  return page;
}

async function openFixture(page, view) {
  await page.goto(`${baseUrl}/visual-preview.html?view=${view}`, {
    waitUntil: "domcontentloaded",
    timeout: 30_000,
  });
  await page.waitForFunction(
    () => document.documentElement.dataset.visualReady === "true",
    { timeout: 30_000 },
  );
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => document.querySelector("main") !== null);
  await delay(120);
}

async function assertNoHorizontalOverflow(page, label) {
  const widths = await page.evaluate(() => ({
    viewportWidth: window.innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    bodyWidth: document.body.scrollWidth,
  }));
  assert.ok(
    widths.documentWidth <= widths.viewportWidth + 1 && widths.bodyWidth <= widths.viewportWidth + 1,
    `${label}: overflow orizzontale (${JSON.stringify(widths)})`,
  );
  return widths;
}

async function inspectHome(viewport) {
  const page = await newIsolatedPage(viewport);
  await openFixture(page, "home");

  const metrics = await page.evaluate(() => {
    const brand = [...document.querySelectorAll("header p")].find(
      (element) => element.textContent?.trim() === "Erga",
    );
    const greeting = document.querySelector("main h1");
    const coursePosition = [...document.querySelectorAll("main *")].find(
      (element) => element.childElementCount === 0 && element.textContent?.trim().startsWith("Lezione "),
    );
    const progressbar = document.querySelector('main [role="progressbar"]');
    const courseCard = progressbar?.closest("article");
    const courseCardStyle = courseCard ? getComputedStyle(courseCard) : null;
    const courseProgressPercent = progressbar?.nextElementSibling?.textContent?.trim() ?? null;
    const items = [...document.querySelectorAll("main ul > li")];
    const nav = [...document.querySelectorAll('nav[aria-label]')]
      .filter((element) => getComputedStyle(element).display !== "none")
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
      });
    const brandRect = brand?.getBoundingClientRect();
    const greetingRect = greeting?.getBoundingClientRect();
    return {
      brandFound: !!brandRect,
      greetingFound: !!greetingRect,
      brandBottom: brandRect?.bottom ?? null,
      greetingTop: greetingRect?.top ?? null,
      coursePositionText: coursePosition?.textContent?.trim() ?? null,
      courseProgressPercent,
      listCount: items.length,
      listRects: items.map((item) => {
        const rect = item.getBoundingClientRect();
        return { left: rect.left, top: rect.top, bottom: rect.bottom };
      }),
      nav,
      dockHasSquircle: [...document.querySelectorAll("nav, nav button")].some(
        (element) => getComputedStyle(element).getPropertyValue("corner-shape") === "superellipse(1.5)",
      ),
      defaultCorner: getComputedStyle(document.documentElement).getPropertyValue("corner-shape"),
      courseCorner: courseCardStyle?.getPropertyValue("corner-shape"),
      courseCardMaterial: courseCard?.getAttribute("data-material"),
      courseCardHasGradient: courseCardStyle?.backgroundImage.startsWith("radial-gradient"),
      courseCardRadius: courseCardStyle?.borderRadius,
      courseCardFilter: courseCardStyle?.filter,
      courseCardHasImage: !!courseCard?.querySelector("img, [data-cover-root]"),
      actionButtons: ["Interrogazione", "Esercizi", "Carica materiale", "Chat"].map((label) => {
        const button = [...document.querySelectorAll("button")]
          .find((candidate) => candidate.textContent?.includes(label));
        const text = [...(button?.querySelectorAll("span") ?? [])]
          .find((candidate) => candidate.textContent?.trim() === label);
        const buttonRect = button?.getBoundingClientRect();
        const textRect = text?.getBoundingClientRect();
        const buttonStyle = button ? getComputedStyle(button) : null;
        return {
          label,
          found: !!button,
          left: buttonRect?.left ?? null,
          right: buttonRect?.right ?? null,
          clientWidth: button?.clientWidth ?? null,
          scrollWidth: button?.scrollWidth ?? null,
          clientHeight: button?.clientHeight ?? null,
          scrollHeight: button?.scrollHeight ?? null,
          whiteSpace: buttonStyle?.whiteSpace ?? null,
          corner: buttonStyle?.getPropertyValue("corner-shape") ?? null,
          textLeft: textRect?.left ?? null,
          textRight: textRect?.right ?? null,
        };
      }),
    };
  });

  assert.ok(metrics.brandFound, `${viewport.name}: wordmark Erga non trovato`);
  assert.ok(metrics.greetingFound, `${viewport.name}: saluto Home non trovato`);
  assert.ok(
    metrics.greetingTop >= metrics.brandBottom - 1,
    `${viewport.name}: saluto sovrapposto al wordmark (${JSON.stringify(metrics)})`,
  );
  assert.equal(metrics.listCount, 3, `${viewport.name}: attività del giorno non renderizzate in colonna`);
  assert.ok(metrics.listRects[0].top < metrics.listRects[1].top && metrics.listRects[1].top < metrics.listRects[2].top,
    `${viewport.name}: le attività non sono in ordine verticale`);
  assert.equal(metrics.courseCardMaterial, "action", `${viewport.name}: materiale della card del percorso`);
  assert.ok(metrics.courseCardHasGradient, `${viewport.name}: luce della card del percorso assente`);
  assert.equal(metrics.courseCardRadius, "34px", `${viewport.name}: raggio della card del percorso`);
  assert.equal(metrics.courseCorner, metrics.defaultCorner, `${viewport.name}: profilo della card del percorso`);
  assert.equal(metrics.courseCardFilter, "none", `${viewport.name}: la card del percorso è nitida`);
  assert.equal(metrics.dockHasSquircle, false, `${viewport.name}: la dock conserva la sua forma`);
  assert.equal(metrics.courseCardHasImage, false, `${viewport.name}: immagine nella card del percorso`);
  for (const action of metrics.actionButtons.filter(({ found }) => found)) {
    assert.equal(action.corner, metrics.defaultCorner, `${viewport.name}: angoli del pulsante «${action.label}»`);
    assert.equal(action.whiteSpace, "normal",
      `${viewport.name}: «${action.label}» non consente il ritorno a capo`);
    assert.ok(action.left >= -1 && action.right <= viewport.width + 1,
      `${viewport.name}: pulsante «${action.label}» tagliato lateralmente (${JSON.stringify(action)})`);
    assert.ok(action.textLeft >= action.left - 1 && action.textRight <= action.right + 1,
      `${viewport.name}: etichetta «${action.label}» esce dal pulsante (${JSON.stringify(action)})`);
    assert.ok(action.scrollWidth <= action.clientWidth + 2 && action.scrollHeight <= action.clientHeight + 2,
      `${viewport.name}: contenuto del pulsante «${action.label}» tagliato (${JSON.stringify(action)})`);
  }
  assert.ok(metrics.nav.length > 0, `${viewport.name}: navigazione app non visibile`);
  for (const rect of metrics.nav) {
    assert.ok(rect.left >= -1 && rect.right <= viewport.width + 1, `${viewport.name}: navigazione tagliata lateralmente`);
    assert.ok(rect.top >= -1 && rect.bottom <= viewport.height + 1, `${viewport.name}: navigazione tagliata verticalmente`);
  }

  const widths = await assertNoHorizontalOverflow(page, `${viewport.name} Home`);
  await page.screenshot({ path: path.join(outputDir, `home-${viewport.name}.png`), fullPage: true });

  const lastTask = await page.evaluateHandle(() =>
    [...document.querySelectorAll("main ul > li")].find((item) =>
      item.textContent?.includes("Ripasso conclusivo di cinematica"),
    ) ?? null,
  );
  assert.ok(await lastTask.asElement(), `${viewport.name}: ultima attività Home non trovata`);
  await page.evaluate((element) => element.scrollIntoView({ block: "center", behavior: "instant" }), lastTask);
  const lastTaskRect = await lastTask.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return { top: rect.top, bottom: rect.bottom };
  });
  assert.ok(
    lastTaskRect.top >= 0 && lastTaskRect.bottom <= viewport.height,
    `${viewport.name}: ultima attività non raggiungibile dopo scroll (${JSON.stringify(lastTaskRect)})`,
  );
  await page.screenshot({ path: path.join(outputDir, `home-${viewport.name}-timeline.png`), fullPage: true });
  await page.close();

  return {
    view: "home",
    viewport: viewport.name,
    width: viewport.width,
    height: viewport.height,
    coursePositionText: metrics.coursePositionText,
    courseProgressPercent: metrics.courseProgressPercent,
    ...widths,
    lastTaskRect,
  };
}

async function inspectStudio(viewport) {
  const page = await newIsolatedPage(viewport);
  await openFixture(page, "studio");

  const createButton = 'button[aria-label="Crea un nuovo percorso di studio"]';
  await page.waitForSelector(createButton, { visible: true, timeout: 15_000 });
  const buttonRect = await page.$eval(createButton, (button) => {
    const rect = button.getBoundingClientRect();
    return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right };
  });
  assert.ok(buttonRect.top >= 0 && buttonRect.bottom <= viewport.height,
    `${viewport.name}: CTA «Crea nuovo percorso» tagliata (${JSON.stringify(buttonRect)})`);
  const widthsBefore = await assertNoHorizontalOverflow(page, `${viewport.name} Studio prima dell'apertura`);
  await page.screenshot({ path: path.join(outputDir, `studio-${viewport.name}.png`), fullPage: true });

  const removedMenu = await page.evaluate(() => ({
    disclosure: !!document.querySelector('button[aria-controls="study-material-controls"]'),
    panel: !!document.querySelector("#study-material-controls, .material-panel"),
    reading: !!document.querySelector("#reading-mode, #visual-reading-mode"),
    label: !!(document.body.textContent?.includes("Materiali e lettura") || document.body.textContent?.includes("Taglio di lettura")),
  }));
  assert.equal(removedMenu.disclosure, false, `${viewport.name}: la tendina Materiali e lettura è ancora in pagina`);
  assert.equal(removedMenu.panel, false, `${viewport.name}: il pannello materiali è ancora incorporato`);
  assert.equal(removedMenu.reading, false, `${viewport.name}: il taglio di lettura è ancora in pagina`);
  assert.equal(removedMenu.label, false, `${viewport.name}: resta il testo della tendina o del taglio di lettura`);

  await page.focus(createButton);
  await page.keyboard.press("Enter");
  await page.waitForSelector('[role="dialog"]', { visible: true, timeout: 10_000 });
  await page.waitForFunction(() => {
    const dialog = document.querySelector('[role="dialog"]');
    if (!dialog) return false;
    const rect = dialog.getBoundingClientRect();
    return rect.height > 0 && Math.abs(rect.bottom - window.innerHeight) < 8;
  }, { timeout: 10_000 });

  await page.waitForFunction(() => {
    const dialog = document.querySelector('[role="dialog"]');
    if (!dialog) return false;
    return ["Carica PDF", "Carica foto", "Ricerca web"].every((label) => {
      const button = [...dialog.querySelectorAll("button")].find((candidate) => candidate.textContent?.includes(label));
      if (!button) return false;
      const style = getComputedStyle(button);
      const rect = button.getBoundingClientRect();
      return style.display !== "none" && style.visibility !== "hidden" && Number(style.opacity) >= 0.98 && rect.width > 0;
    });
  }, { timeout: 5_000 });

  const sheet = await page.$eval('[role="dialog"]', (dialog) => {
      const rect = dialog.getBoundingClientRect();
      const style = getComputedStyle(dialog);
      const buttons = [...dialog.querySelectorAll("button")].map((button) => {
        const computed = getComputedStyle(button);
        return {
          label: button.textContent?.trim(),
          width: button.getBoundingClientRect().width,
          height: button.getBoundingClientRect().height,
          color: computed.color,
          disabled: button.disabled,
          iconColors: [...button.querySelectorAll("svg")].map((icon) => getComputedStyle(icon).color),
          background: computed.backgroundColor,
          radius: computed.borderRadius,
          filter: computed.filter,
          corner: computed.getPropertyValue("corner-shape"),
        };
      });
      const options = ["Carica PDF", "Carica foto", "Ricerca web"].map((label) => {
        const button = [...dialog.querySelectorAll("button")].find((candidate) => candidate.textContent?.includes(label));
        const buttonRect = button?.getBoundingClientRect();
        const style = button ? getComputedStyle(button) : null;
        return {
          label,
          found: !!button,
          display: style?.display ?? null,
          visibility: style?.visibility ?? null,
          opacity: style ? Number(style.opacity) : null,
          top: buttonRect?.top ?? null,
          bottom: buttonRect?.bottom ?? null,
          scrollHeight: button?.parentElement?.parentElement?.scrollHeight ?? null,
          clientHeight: button?.parentElement?.parentElement?.clientHeight ?? null,
        };
      });
      return {
        top: rect.top,
        bottom: rect.bottom,
        height: rect.height,
        background: style.backgroundImage,
        radius: style.borderRadius,
        filter: style.filter,
        corner: style.getPropertyValue("corner-shape"),
        defaultCorner: getComputedStyle(document.documentElement).getPropertyValue("corner-shape"),
        font: style.fontFamily,
        buttons,
        text: dialog.textContent ?? "",
        options,
      };
    });
    await page.screenshot({ path: path.join(outputDir, `studio-${viewport.name}-bottom-sheet.png`), fullPage: true });
    assert.ok(sheet.top >= 0 && sheet.bottom <= viewport.height + 1,
      `${viewport.name}: bottom sheet tagliato (${JSON.stringify(sheet)})`);
    assert.ok(sheet.height <= viewport.height * 0.86,
      `${viewport.name}: bottom sheet supera il limite previsto (${JSON.stringify(sheet)})`);
    assert.match(sheet.background, /^linear-gradient/, "La superficie del foglio materiali deve avere il gradiente Studio");
    assert.equal(sheet.radius, "24px");
    assert.equal(sheet.corner, "superellipse(1.5)");
    assert.equal(sheet.filter, "none");
    assert.match(sheet.font, /Geist/);
    for (const button of sheet.buttons) {
      if (!button.disabled) {
        assert.ok(contrastRatio(button.color, button.background) >= 4.5, `${button.label}: contrasto insufficiente`);
      }
      assert.ok(button.iconColors.every((color) => color === button.color), button.label);
      assert.equal(button.radius, "24px", button.label);
      assert.equal(button.filter, "none", button.label);
      assert.equal(button.corner, sheet.defaultCorner, button.label);
      assert.ok(button.width >= 44 && button.height >= 44, button.label);
    }
    for (const label of ["Carica PDF", "Carica foto", "Ricerca web"]) {
      assert.ok(sheet.text.includes(label), `${viewport.name}: opzione «${label}» non raggiungibile nel menu mobile`);
      const option = sheet.options.find((candidate) => candidate.label === label);
      assert.ok(option?.found && option.display !== "none" && option.visibility === "visible" && option.opacity >= 0.98,
        `${viewport.name}: opzione «${label}» non è visibile (${JSON.stringify(option)})`);
      assert.ok(option.top >= sheet.top && option.bottom <= sheet.bottom,
        `${viewport.name}: opzione «${label}» esce dal bottom sheet (${JSON.stringify(option)})`);
    }
  const stillEmbedded = await page.$("#study-material-controls, .material-panel");
  assert.equal(stillEmbedded, null, `${viewport.name}: il foglio non deve lasciare il pannello materiali in pagina`);
  const widthsAfter = await assertNoHorizontalOverflow(page, `${viewport.name} Studio con bottom sheet`);
  const expectFocus = async (selector, label) => {
    try {
      await page.waitForFunction((target) => document.activeElement?.matches(target), { timeout: 2500 }, selector);
    } catch {
      const active = await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 200));
      assert.fail(`${viewport.name}: focus atteso su ${label}, trovato ${active}`);
    }
  };
  await page.focus('[data-material-target="upload"]');
  await page.keyboard.press("Enter");
  await expectFocus('[data-material-target="back"]', "Torna a Caricamento");
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("aria-label")), "Seleziona documenti");
  const fileFocus = await page.$eval(".material-file-button", (element) => getComputedStyle(element).outlineWidth);
  assert.equal(fileFocus, "2px", "Il selettore file deve mostrare il focus da tastiera");
  await page.keyboard.down("Shift");
  await page.keyboard.press("Tab");
  await page.keyboard.up("Shift");
  await page.keyboard.press("Enter");
  await expectFocus('[data-material-target="upload"]', "Carica PDF");
  await page.click('[data-material-target="photos"]');
  await page.waitForSelector('input[aria-label="Seleziona foto"]', { visible: true, timeout: 3000 });
  await page.click('[data-material-target="back"]');
  await page.click('[data-material-target="web"]');
  await page.waitForSelector("#material-web-topic", { visible: true, timeout: 3000 });
  await page.click('.material-sheet button[role="tab"]:not([aria-selected="true"])');
  await page.waitForFunction(
    () => document.querySelector('[role="dialog"]')?.textContent?.includes("Nessun file caricato"),
    { timeout: 3000 },
  );
  await page.keyboard.press("Escape");
  await expectFocus(createButton, "Crea nuovo percorso");
  await page.close();
  return { view: "studio", viewport: viewport.name, width: viewport.width, height: viewport.height, ...widthsBefore, sheet, widthsAfter };
}

async function inspectPrompt7(viewport) {
  const studioPage = await newIsolatedPage(viewport);
  await openFixture(studioPage, "studio");
  await studioPage.waitForSelector('button[aria-label="Crea un nuovo percorso di studio"]', {
    visible: true,
    timeout: 15_000,
  });
  const studioMetrics = await studioPage.evaluate(() => {
    const bounds = (element) => {
      if (!element) return null;
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return {
        x: Math.round(rect.x),
        y: Math.round(rect.y),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        backgroundColor: style.backgroundColor,
        backgroundImage: style.backgroundImage,
        className: typeof element.className === "string" ? element.className : "",
      };
    };
    const buttons = [...document.querySelectorAll("button")];
    const continueButton = buttons.find((button) => button.textContent?.trim().startsWith("Continua"));
    const progressPosition = [...document.querySelectorAll("main *")]
      .find((element) => element.childElementCount === 0 && element.textContent?.trim().startsWith("Lezione "));
    return {
      createPath: bounds(document.querySelector('button[aria-label="Crea un nuovo percorso di studio"]')),
      continue: bounds(continueButton),
      courseActions: bounds(document.querySelector('button[aria-label="Azioni corso"]')),
      progressText: progressPosition?.textContent?.trim() ?? null,
      progressPercent: progressPosition?.parentElement?.querySelector("p:last-of-type")?.textContent?.trim() ?? null,
    };
  });
  assert.ok(studioMetrics.createPath, `${viewport.name}: CTA Crea nuovo percorso non trovata`);
  assert.ok(studioMetrics.continue, `${viewport.name}: CTA Continua non trovata`);
  if (enforcePrompt7) {
    assert.match(studioMetrics.createPath.backgroundImage, /^linear-gradient/,
      `${viewport.name}: il controllo Studio non ha la superficie MATERIA`);
    assert.equal(studioMetrics.courseActions?.width, 44,
      `${viewport.name}: «Azioni corso» non misura 44px di larghezza`);
    assert.equal(studioMetrics.courseActions?.height, 44,
      `${viewport.name}: «Azioni corso» non misura 44px di altezza`);
    assert.equal(studioMetrics.progressText, "Lezione 2 di 8",
      `${viewport.name}: posizione del corso incoerente in Studio`);
    const homeProgress = report.viewports.find(
      (entry) => entry.view === "home" && entry.width === viewport.width,
    );
    assert.ok(homeProgress, `${viewport.name}: avanzamento Home non rilevato`);
    assert.equal(homeProgress.coursePositionText, studioMetrics.progressText,
      `${viewport.name}: Home e Studio mostrano posizioni diverse per lo stesso corso`);
    assert.equal(homeProgress.courseProgressPercent, studioMetrics.progressPercent,
      `${viewport.name}: Home e Studio mostrano percentuali diverse per lo stesso corso`);
    assert.ok(studioMetrics.continue.y >= 0 && studioMetrics.continue.y + studioMetrics.continue.height <= viewport.height,
      `${viewport.name}: «Continua» non è visibile above the fold`);
  }
  const studioWidths = await assertNoHorizontalOverflow(studioPage, `${viewport.name} Studio prompt 7`);
  const studioScreenshot = `studio-${viewport.width}x${viewport.height}.png`;
  await studioPage.screenshot({ path: path.join(outputDir, studioScreenshot), fullPage: false });
  await studioPage.close();
  report.prompt7Captures.push({
    view: "studio",
    viewport: viewport.name,
    width: viewport.width,
    height: viewport.height,
    screenshot: studioScreenshot,
    ...studioMetrics,
    ...studioWidths,
  });

  const lessonPage = await newIsolatedPage(viewport);
  await openFixture(lessonPage, "lesson");
  await lessonPage.waitForSelector('[role="dialog"][aria-label*="Velocità media e istantanea"]', {
    visible: true,
    timeout: 15_000,
  });
  const lessonMetrics = await lessonPage.evaluate(() => {
    const bounds = (element) => {
      if (!element) return null;
      const rect = element.getBoundingClientRect();
      return {
        x: Math.round(rect.x),
        y: Math.round(rect.y),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      };
    };
    const reader = document.querySelector(".lesson-reader");
    const buttons = [...(reader?.querySelectorAll("button") ?? [])];
    const continueButton = buttons.find((button) => button.textContent?.trim().startsWith("Continua"));
    const assistantButton = reader?.querySelector('button[aria-label="Spiegami meglio questa slide"]');
    return {
      assistantText: assistantButton?.textContent?.trim() ?? null,
      assistantAriaLabel: assistantButton?.getAttribute("aria-label") ?? null,
      assistant: bounds(assistantButton),
      contentColumn: bounds(reader?.querySelector(".lesson-paper > div")),
      bottomColumn: bounds(reader?.querySelector(".materia-reader-footer > div")),
      continue: bounds(continueButton),
    };
  });
  assert.equal(lessonMetrics.assistantAriaLabel, "Spiegami meglio questa slide",
    `${viewport.name}: etichetta accessibile di Spiegami è cambiata`);
  assert.ok(lessonMetrics.continue, `${viewport.name}: pulsante Continua del lettore non trovato`);
  if (enforcePrompt7) {
    assert.equal(lessonMetrics.assistantText, "Spiegami",
      `${viewport.name}: etichetta visibile «Spiegami» non trovata`);
    assert.ok(lessonMetrics.contentColumn.width <= 720,
      `${viewport.name}: la colonna del contenuto supera 720px`);
    assert.ok(lessonMetrics.bottomColumn.width <= 720,
      `${viewport.name}: la colonna inferiore supera 720px`);
    assert.equal(lessonMetrics.continue.width, lessonMetrics.bottomColumn.width,
      `${viewport.name}: «Continua» non riempie la colonna inferiore`);
    assert.ok(Math.abs(lessonMetrics.contentColumn.x + lessonMetrics.contentColumn.width / 2 - viewport.width / 2) <= 1,
      `${viewport.name}: il contenuto non è centrato`);
    assert.ok(Math.abs(lessonMetrics.bottomColumn.x + lessonMetrics.bottomColumn.width / 2 - viewport.width / 2) <= 1,
      `${viewport.name}: la barra inferiore non è centrata`);
  }
  const lessonWidths = await assertNoHorizontalOverflow(lessonPage, `${viewport.name} lezione prompt 7`);
  const lessonScreenshot = `lesson-${viewport.width}x${viewport.height}.png`;
  await lessonPage.screenshot({ path: path.join(outputDir, lessonScreenshot), fullPage: false });
  await lessonPage.close();
  report.prompt7Captures.push({
    view: "lesson",
    viewport: viewport.name,
    width: viewport.width,
    height: viewport.height,
    screenshot: lessonScreenshot,
    ...lessonMetrics,
    ...lessonWidths,
  });
}

async function inspectMateria() {
  const phone = viewports.find((viewport) => viewport.name === "smartphone");
  const page = await newIsolatedPage(phone);
  const duration = 'input[type="range"][aria-label="Durata della sessione"]';
  await openFixture(page, "focus-free");
  await page.waitForSelector('[role="dialog"]', { visible: true });
  assert.equal(await page.$(duration), null, "Free mostra la durata personalizzabile");
  await page.screenshot({ path: path.join(outputDir, "focus-free.png") });

  await openFixture(page, "focus-pro");
  await page.waitForSelector(duration);
  await page.focus(duration);
  const value = () => page.$eval(duration, (input) => input.valueAsNumber);
  await page.keyboard.press("Home");
  assert.equal(await value(), 5);
  await page.keyboard.press("End");
  assert.equal(await value(), 90);
  await page.keyboard.press("ArrowLeft");
  assert.equal(await value(), 89);
  await page.keyboard.press("Home");
  const arc = await page.$(".materia-dial-input");
  await arc.scrollIntoView();
  const box = await arc.boundingBox();
  assert.ok(box);
  const centerX = box.x + box.width / 2;
  const centerY = box.y + box.height / 2;
  const pointer = await page.touchscreen.touchStart(centerX, centerY - box.height * .4);
  await pointer.move(centerX + box.width * .4, centerY);
  await pointer.end();
  const touchMinutes = await value();
  assert.ok(touchMinutes >= 31 && touchMinutes <= 35, `Durata dopo rotazione a 90°: ${touchMinutes}`);
  await page.screenshot({ path: path.join(outputDir, "focus-pro.png") });
  await page.click('[role="combobox"]');
  await page.locator("aria/Studio libero").click();
  await page.locator("aria/Avvia sessione").click();
  await page.waitForFunction((minutes) => document.querySelector("output")?.textContent === String(minutes), {}, touchMinutes);
  report.materia.push({ view: "focus", keyboard: [5, 90, 89], touchMinutes, forwardedMinutes: touchMinutes, freeProtected: true });

  await openFixture(page, "lesson");
  await page.locator("aria/Continua").click();
  await page.waitForSelector(".katex-display");
  await page.waitForFunction(() => {
    const figure = document.querySelector('img[alt^="Grafico posizione-tempo"]');
    return figure?.complete && figure.naturalWidth > 0;
  });
  assert.ok(await page.$(".katex-mathml math"), "Formula KaTeX assente per le tecnologie assistive");
  await assertNoHorizontalOverflow(page, "Materia lettore con formula e figura");
  await page.screenshot({ path: path.join(outputDir, "lesson-formula-figure.png") });
  await page.locator('button[aria-label^="Grafico posizione-tempo"]').click();
  await page.waitForSelector('[role="dialog"][data-materia-ui="dialog"]', { visible: true });
  await page.keyboard.press("Escape");
  await page.waitForSelector('[role="dialog"][data-materia-ui="dialog"]', { hidden: true });
  assert.ok(await page.$(".lesson-reader"), "Lo zoom della figura ha chiuso anche il lettore");
  await page.locator("aria/Continua").click();
  await page.locator("aria/Continua").click();
  await page.locator("aria/Vero").click();
  await page.locator("aria/Continua").click();
  await page.waitForSelector('.materia-reader-step[data-phase="summary"]');
  await page.screenshot({ path: path.join(outputDir, "lesson-summary.png") });
  report.materia.push({ view: "reader", math: true, figureZoom: true, exercise: true, summary: true });

  await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await page.addStyleTag({
    content: '.materia-reader[data-materia] { --materia-safe-left: 52px; --materia-safe-right: 36px; }',
  });
  await page.waitForFunction(() => {
    const rect = document.querySelector(".materia-reader-window")?.getBoundingClientRect();
    return rect && document.documentElement.clientWidth === 844 && rect.left >= 51 && rect.right <= 809;
  }, { timeout: 5000 });
  await page.screenshot({ path: path.join(outputDir, "lesson-landscape-safe-insets.png") });
  await page.setViewport({ width: phone.width, height: phone.height, deviceScaleFactor: 1, isMobile: true, hasTouch: true });

  await openFixture(page, "piano");
  await page.screenshot({ path: path.join(outputDir, "materia-piano-mese.png") });
  await page.focus('button[aria-current="date"]');
  await page.keyboard.press("Enter");
  await page.waitForSelector('.materia-planner-sheet[role="dialog"]', { visible: true });
  await page.screenshot({ path: path.join(outputDir, "materia-piano-giorno.png") });
  await page.keyboard.press("Escape");
  await page.waitForSelector('.materia-planner-sheet[role="dialog"]', { hidden: true });
  assert.ok(await page.evaluate(() => document.activeElement?.matches('button[aria-current="date"]')), "Focus non ripristinato dopo la chiusura del giorno");

  await openFixture(page, "materia");
  await page.screenshot({ path: path.join(outputDir, "materia-gallery.png"), fullPage: true });
  await page.close();

  const motionPage = await newIsolatedPage(phone, { reducedMotion: false });
  await openFixture(motionPage, "home");
  const recorder = process.env.VISUAL_RECORD === "1"
    ? await motionPage.screencast({ path: path.join(outputDir, "materia-dock.webm"), fps: 60 })
    : null;
  let frames;
  try {
    await motionPage.evaluate(() => {
      const samples = [];
      window.materiaFrameSamples = samples;
      const start = performance.now();
      let previous = start;
      function frame(now) {
        samples.push(now - previous);
        previous = now;
        if (now - start < 950) requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
    await motionPage.locator('[data-nav-tab="piano"]').click();
    await motionPage.waitForSelector('.dock-track[data-traveling="true"]');
    await delay(65);
    const moving = await motionPage.$eval(".dock-bubble", (bubble) => ({
      width: bubble.getBoundingClientRect().width, stable: bubble.style.getPropertyValue("--dock-width")
    }));
    assert.ok(moving.stable, "La bolla in movimento non imposta la sua larghezza");
    await motionPage.locator('[data-nav-tab="studio"]').click();
    await delay(80);
    await motionPage.locator('[data-nav-tab="home"]').click();
    await motionPage.waitForSelector('.dock-track[data-slot="home"]:not([data-traveling])');
    await delay(480);
    frames = await motionPage.evaluate(() => window.materiaFrameSamples);
    await motionPage.evaluate(() => document.documentElement.classList.add("reduce-motion"));
    await delay(75);
    await motionPage.locator('[data-nav-tab="piano"]').click();
    assert.equal(await motionPage.$('.dock-track[data-traveling="true"]'), null, "Il dock ignora la preferenza di movimento ridotto");
  } finally {
    await recorder?.stop();
  }
  report.materia.push({
    view: "dock",
    interrupts: true,
    reducedMotion: true,
    frames: {
      count: frames.length,
      medianMs: [...frames].sort((a, b) => a - b)[Math.floor(frames.length / 2)],
      over25ms: frames.filter((frame) => frame > 25).length,
    },
  });
  await motionPage.close();
}

async function stopVite() {
  if (!viteProcess || viteProcess.exitCode !== null) return;
  viteProcess.kill("SIGTERM");
  await Promise.race([
    new Promise((resolve) => viteProcess.once("exit", resolve)),
    delay(4_000),
  ]);
  if (viteProcess.exitCode === null) viteProcess.kill("SIGKILL");
}

try {
  await mkdir(outputDir, { recursive: true });
  const port = await findAvailablePort();
  baseUrl = `http://127.0.0.1:${port}`;
  origin = new URL(baseUrl).origin;
  const viteBin = path.join(root, "node_modules", "vite", "bin", "vite.js");
  viteProcess = spawn(process.execPath, [
    viteBin,
    "--config", "vite.visual.config.ts",
    "--host", "127.0.0.1",
    "--port", String(port),
    "--strictPort",
  ], {
    cwd: root,
    env: { ...process.env, NODE_ENV: "development" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  viteProcess.stdout.on("data", (chunk) => { viteOutput += chunk.toString(); });
  viteProcess.stderr.on("data", (chunk) => { viteOutput += chunk.toString(); });

  await waitForVite(`${baseUrl}/visual-preview.html`);

  // @sparticuz/chromium ships the matching AL2023 shared libraries in its npm
  // package. Trigger only that local extraction; restore the environment flag
  // immediately, before any browser page is opened or application code runs.
  const previousExecutionEnv = process.env.AWS_EXECUTION_ENV;
  process.env.AWS_EXECUTION_ENV = "AWS_Lambda_nodejs22.x";
  let chromiumModule;
  let executablePath;
  try {
    chromiumModule = await import("@sparticuz/chromium");
    const runtimeArchive = path.join(root, "node_modules", "@sparticuz", "chromium", "bin", "al2023.tar.br");
    await chromiumModule.inflate(runtimeArchive);
    chromiumModule.setupLambdaEnvironment(path.join(tmpdir(), "al2023", "lib"));
    executablePath = await chromiumModule.default.executablePath();
  } finally {
    if (previousExecutionEnv === undefined) delete process.env.AWS_EXECUTION_ENV;
    else process.env.AWS_EXECUTION_ENV = previousExecutionEnv;
  }

  browser = await puppeteer.launch({
    args: chromiumModule.default.args.filter(
      (argument) => argument !== "--disable-web-security" && argument !== "--allow-running-insecure-content",
    ),
    executablePath,
    headless: true,
    defaultViewport: null,
  });

  if (interfaceMode) {
    const { inspectInterface } = await import("./interface-checks.mjs");
    const fontStyles = process.env.VISUAL_FONTS_CSS ? await readFile(process.env.VISUAL_FONTS_CSS, "utf8") : null;
    await inspectInterface({ browser, baseUrl, outputDir, report, fontStyles });
  } else if (materiaOnly) {
    await inspectMateria();
  } else {
    if (!studioMaterialsOnly) {
      for (const viewport of viewports) report.viewports.push(await inspectHome(viewport));
    }
    for (const viewport of studioViewports) report.viewports.push(await inspectStudio(viewport));
    if (!studioMaterialsOnly) {
      for (const viewport of prompt7Viewports) await inspectPrompt7(viewport);
      await inspectMateria();
    }
  }

  assert.deepEqual(report.blockedExternalRequests, [], "La fixture ha tentato richieste verso servizi esterni.");
  assert.deepEqual(report.pageErrors, [], "Il browser ha segnalato errori JavaScript.");
  report.status = "passed";
  await writeFile(path.join(outputDir, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  console.log("Verifica browser completata: smartphone, tablet e desktop.");
  console.log(`Screenshot e report: ${path.relative(root, outputDir)}`);
} catch (error) {
  report.status = "failed";
  report.error = error instanceof Error ? error.message : String(error);
  await mkdir(outputDir, { recursive: true });
  await writeFile(path.join(outputDir, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  console.error(report.error);
  if (viteOutput.trim()) console.error(viteOutput.trim());
  process.exitCode = 1;
} finally {
  if (browser) await browser.close().catch(() => {});
  await stopVite();
}
