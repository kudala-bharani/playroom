import assert from "node:assert/strict";
import { test } from "node:test";
import { entryURL, measureVisit, sourceOrigin } from "../lib/analytics.ts";

const site = "https://games.example/playroom/";
const landing = suffix => entryURL(new URL(site + suffix), site);

test("one public path owns its analytics even on a shared host", () => {
  assert.equal(landing(""), "/playroom/");
  assert.equal(landing("index.html?game=quiz&mode=solo"), "/playroom/");
  assert.equal(landing("../notepad/"), undefined);
  assert.equal(landing("preview"), undefined);
  assert.equal(entryURL(new URL("https://copy.example/playroom/"), site), undefined);
});

test("only short campaign labels survive a direct game link", () => {
  assert.equal(landing("?game=auction&players=4&utm_source=reddit&token=hidden" +
    "&utm_content=browser_gaming&utm_medium=social&utm_campaign=playroom_launch#private"),
    "/playroom/?utm_source=reddit&utm_medium=social&utm_campaign=playroom_launch&utm_content=browser_gaming");
  assert.equal(landing("?utm_source=a%40b.org&utm_campaign=a/b&utm_content=" + "x".repeat(65)), "/playroom/");
});

test("invites and referrers cannot disclose a room code, private path or hash", () => {
  assert.equal(landing("?room=AB1234&name=guest&utm_source=AB1234#draw"), "/playroom/");
  assert.equal(sourceOrigin(site + "?room=AB1234", new URL(site).origin), "");
  assert.equal(sourceOrigin("https://www.reddit.com/r/example/?name=x#comment", new URL(site).origin),
    "https://www.reddit.com");
  for (const value of ["", "not a URL", "file:///private/a", "app://client/profile"]) {
    assert.equal(sourceOrigin(value, new URL(site).origin), "");
  }
});

function browser(t) {
  const requests = [];
  const config = { content: "public-id", dataset: { site } };
  const document = Object.assign(new EventTarget(), {
    referrer: "https://www.reddit.com/r/example/",
    querySelector: () => config,
  });
  const globals = {
    document, location: new URL(site + "?utm_source=reddit"),
    window: { screen: { width: 390, height: 844 } },
    navigator: { language: "en-US", onLine: true },
    localStorage: { getItem: () => null },
    fetch: async (url, options) => {
      requests.push({ url, options, ...JSON.parse(options.body) });
      return { ok: true };
    },
  };
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else delete globalThis[key];
    });
  }
  return requests;
}

test("one pageview and the first game share the landing campaign without leaking navigation", async t => {
  const requests = browser(t);
  const play = measureVisit();
  location.search = "?room=AB1234";
  play("tic", "online");
  play("four", "solo");
  await new Promise(setImmediate);
  assert.equal(requests.length, 2);
  for (const { url, options, type, payload } of requests) {
    assert.equal(url, "https://gateway.umami.is/api/send");
    assert.equal(options.credentials, "omit");
    assert.equal(options.referrerPolicy, "no-referrer");
    assert.equal(type, "event");
    assert.equal(payload.url, "/playroom/?utm_source=reddit");
    assert.equal(payload.referrer, "https://www.reddit.com");
    assert.ok(!options.body.includes("AB1234"));
  }
  assert.equal(requests[0].payload.name, undefined);
  assert.equal(requests[1].payload.name, "playroom_first_game");
  assert.deepEqual(requests[1].payload.data, { game: "tic", mode: "online" });
});

test("analytics stays off without configuration, offline, or when visitors opt out", t => {
  const requests = browser(t);
  for (const [key, value] of [["onLine", false], ["doNotTrack", "1"], ["globalPrivacyControl", true]]) {
    const original = navigator[key];
    navigator[key] = value;
    assert.equal(measureVisit(), undefined);
    navigator[key] = original;
  }
  localStorage.getItem = key => key === "umami.disabled" ? "1" : null;
  assert.equal(measureVisit(), undefined);
  localStorage.getItem = () => { throw new Error("Storage blocked"); };
  assert.equal(measureVisit(), undefined);
  localStorage.getItem = () => null;
  document.querySelector = () => null;
  assert.equal(measureVisit(), undefined);
  assert.equal(requests.length, 0);
});

test("a speculative load waits for activation and a rejected view stops further requests", async t => {
  browser(t);
  let attempts = 0;
  globalThis.fetch = async () => { attempts++; return { ok: false }; };
  document.prerendering = true;
  const play = measureVisit();
  play("four", "local");
  assert.equal(attempts, 0);
  document.dispatchEvent(new Event("prerenderingchange"));
  await new Promise(setImmediate);
  assert.equal(attempts, 1);
});
