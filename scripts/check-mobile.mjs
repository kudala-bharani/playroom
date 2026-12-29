// Exercise every game on touch screens, including the space
// left when browser toolbars are showing. The shared browser helper mutes
// audio before loading Playroom and rejects sound and third-party requests.
import assert from "node:assert/strict";
import { btn, open, run, shot } from "./board-browser.mjs";
import { gameAddress, games, measure, sizes } from "./mobile-layout.mjs";

const base = process.env.PLAYROOM_URL ?? "http://127.0.0.1:5173/";
const portrait = { width: 390, height: 844 };
const landscape = { width: 844, height: 390 };

async function launch(page, game, mode = "local") {
  await page.goto(gameAddress(base, game, mode));
  await btn(page, "Enable sound").waitFor();
  await page.locator(".in-game main h1").first().waitFor();
  await page.evaluate(() => document.fonts.ready);
}

async function layout(mode) {
  const page = await open(true);
  const failures = [];
  for (const game of games) {
    await launch(page, game, mode);
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      const issues = await page.evaluate(measure);
      if (issues.length) failures.push({ game, width, height, issues });
      if (issues.length || width === 390 && height === 740) await shot(page, mode + "-" + game + "-" + width + "x" + height);
    }
    await btn(page, "How to play").tap();
    await btn(page.getByRole("dialog"), "Close").tap();
    await page.getByRole("dialog").waitFor({ state: "hidden" });
  }
  assert.deepEqual(failures, []);
  console.log(mode, games.length, "games ×", sizes.length, "touch viewports, including control hit areas.");
  await page.close();
}

async function rotation() {
  const page = await open(true);
  for (const game of ["snake", "rally"]) {
    await page.setViewportSize(portrait);
    await launch(page, game, "solo");
    const board = page.locator("." + game + "-frame");
    await btn(page, "Start").tap();
    await page.waitForFunction(game => Number(document.querySelector("." + game + "-frame").dataset.ticks) > 0, game);
    await page.setViewportSize(landscape);
    await btn(page, "Resume").waitFor();
    const ticks = await board.getAttribute("data-ticks");
    await page.waitForTimeout(400);
    assert.equal(await board.getAttribute("data-ticks"), ticks, game + " kept running during rotation");
    await btn(page, "Resume").tap();
    await page.waitForFunction(({ game, ticks }) =>
      Number(document.querySelector("." + game + "-frame").dataset.ticks) > Number(ticks), { game, ticks });
    await btn(page, "Pause").tap();
  }
  await page.close();
  console.log("Snake and Road Rally pause on rotation and resume from the same run.");
}

async function keyboard() {
  const page = await open(true);
  await launch(page, "hangman");
  await page.locator("#secret-word").tap();
  // Model a software keyboard that resizes only the visual viewport.
  await page.evaluate(() => {
    Object.defineProperties(visualViewport, {
      height: { value: 380, configurable: true },
      offsetTop: { value: 75, configurable: true },
    });
    visualViewport.dispatchEvent(new Event("resize"));
  });
  const entry = await page.locator(".word-entry").boundingBox();
  assert.ok(entry.y >= 75 && entry.y + entry.height <= 455, "Keyboard hides the secret word or lock button");
  const secret = "COUNTERREVOLUTIONARY";
  await page.locator("#secret-word").fill(secret);
  await page.locator("#word-clue").fill("Opposed to a big change");
  await btn(page, "Lock in word").tap();
  await page.locator(".word-ready").waitFor();
  assert.equal(await page.locator("[data-keyboard], .word-entry").count(), 0);
  assert.ok(!await page.getByText(secret, { exact: true }).count());
  await btn(page, "I’m ready").tap();
  await page.locator(".hang-keys").waitFor();
  for (const [width, height] of [[320, 500], [480, 320], [568, 278], [844, 300]]) {
    await page.setViewportSize({ width, height });
    assert.deepEqual(await page.evaluate(measure), [], "Long Hangman word at " + width + "×" + height);
  }
  await page.close();
  console.log("Hangman entry fits above the simulated keyboard and clears on handoff.");
}

await run({ layout: () => layout("local"), solo: () => layout("solo"), rotation, keyboard });
