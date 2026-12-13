import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { buildCatalog, LANGUAGES } from "../src/catalog.js";
import { localizeChunk, workerInfo } from "../src/worker.js";

function configureWorker(t: TestContext, fetchStub?: typeof fetch) {
  const originalFetch = globalThis.fetch;
  const key = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL;
  t.after(() => {
    globalThis.fetch = originalFetch;
    if (key === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = key;
    if (model === undefined) delete process.env.OPENAI_MODEL;
    else process.env.OPENAI_MODEL = model;
  });
  if (fetchStub) {
    process.env.OPENAI_API_KEY = "dummy";
    process.env.OPENAI_MODEL = "test-model";
    globalThis.fetch = fetchStub;
  } else {
    delete process.env.OPENAI_API_KEY;
  }
}

test("catalog is deterministic with distinct, bounded listings", () => {
  const catalog = buildCatalog();
  assert.equal(catalog.length, 400);
  assert.deepEqual(catalog, buildCatalog(400));
  assert.deepEqual(buildCatalog(7), catalog.slice(0, 7));
  assert.equal(new Set(catalog.map(item => item.sku)).size, 400);
  assert.equal(new Set(catalog.map(item => item.title)).size, 400);
  for (const { sku, title, blurb } of catalog) {
    assert.match(sku, /^SKU-\d{4}$/);
    assert.ok(title.length > 0 && title.length <= 60);
    assert.ok(blurb.length > 0 && blurb.length <= 90);
  }
});

test("offline localization preserves SKUs and order and varies by language", async t => {
  configureWorker(t);
  assert.deepEqual(workerInfo(), { mode: "simulated" });
  const items = buildCatalog(12);
  const { outputs, simulated, ms } = await localizeChunk("es", items);
  assert.equal(simulated, true);
  assert.ok(ms >= 0);
  assert.deepEqual(outputs.map(item => item.sku), items.map(item => item.sku));
  assert.ok(outputs.some((item, i) => item.title !== items[i].title));
  assert.deepEqual((await localizeChunk("es", items)).outputs, outputs);
  const sample = [{ sku: "A", title: "Acme Cotton Shirt", blurb: "" }];
  const titles = new Set<string>();
  for (const lang of Object.keys(LANGUAGES)) {
    const [output] = (await localizeChunk(lang, sample)).outputs;
    assert.match(output.title, /^Acme /);
    titles.add(output.title);
  }
  assert.equal(titles.size, 6);
});

test("a rejected fetch falls back for the whole chunk", async t => {
  let called = false;
  configureWorker(t, async () => {
    called = true;
    throw new Error("offline");
  });
  const items = buildCatalog(3);
  const result = await localizeChunk("es", items);
  assert.ok(called);
  assert.equal(result.simulated, true);
  assert.deepEqual(result.outputs.map(item => item.sku), items.map(item => item.sku));
  assert.notEqual(result.outputs[0].title, items[0].title);
});

test("only titles go to the model and results stay paired with their SKUs", async t => {
  const items = buildCatalog(2);
  const titles = ["Crema de manos de rosa - 30 ml", "Paño de cocina de algodón - Marfil"];
  configureWorker(t, async (_, init) => {
    const body = JSON.parse(String(init?.body));
    assert.equal(body.model, "test-model");
    assert.equal(body.response_format.json_schema.strict, true);
    assert.deepEqual(JSON.parse(body.messages[1].content), items.map(item => item.title));
    return Response.json({ choices: [{ message: { content: JSON.stringify({ titles }) } }] });
  });
  assert.deepEqual(workerInfo(), { mode: "openai", model: "test-model" });
  const result = await localizeChunk("es", items);
  assert.equal(result.simulated, false);
  assert.equal(result.model, "test-model");
  assert.deepEqual(result.outputs, items.map(({ sku }, i) => ({ sku, title: titles[i] })));
});

test("HTTP errors, malformed JSON, wrong counts and non-string titles fall back", async t => {
  const items = buildCatalog(2);
  const responses = [
    new Response(null, { status: 429 }),
    ...["{", '{"titles":["uno"]}', '{"titles":["uno",2]}'].map(content =>
      Response.json({ choices: [{ message: { content } }] })),
  ];
  let requests = 0;
  configureWorker(t, async () => responses[requests++]);
  for (const _ of responses) {
    const result = await localizeChunk("es", items);
    assert.equal(result.simulated, true);
    assert.equal(result.outputs.length, items.length);
  }
  assert.equal(requests, responses.length);
});

test("caller cancellation aborts an active request and returns simulated work", async t => {
  const controller = new AbortController();
  let aborted = false;
  configureWorker(t, async (_, init) => {
    controller.abort();
    aborted = init?.signal?.aborted === true;
    throw new Error("cancelled");
  });
  const result = await localizeChunk("fr", buildCatalog(2), { signal: controller.signal });
  assert.ok(aborted);
  assert.equal(result.simulated, true);
});
