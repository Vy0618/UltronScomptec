import test from "node:test";
import assert from "node:assert/strict";
import { staticDemoRequest, STATIC_DEMO_REFERENCE } from "./staticDemo.js";
import { classifyFailure, summarizeFailures } from "./failureDistribution.js";

const path = "/cncs/demo-cnc-001";

test("static chart counts the same stored signals shown in paginated history", () => {
  const all = staticDemoRequest(`${path}/history?limit=500`).items;
  assert.equal(all.length, 150);
  const pages = Array.from({ length: 5 }, (_, index) => staticDemoRequest(`/cncs/history?page=${index + 1}&limit=30`));
  assert.deepEqual(pages.flatMap((page) => page.items), all);
  for (const [days, total] of [[7, 11], [15, 25], [30, 50]]) {
    const chart = staticDemoRequest(`${path}/failure-distribution?days=${days}`);
    assert.equal(chart.total, total);
    assert.deepEqual(chart.items, summarizeFailures(all, days, STATIC_DEMO_REFERENCE).items);
    assert.ok(Math.abs(chart.items.reduce((sum, item) => sum + item.percent, 0) - 100) < 0.001);
  }
  assert.deepEqual(staticDemoRequest(`${path}/failure-distribution`).items.map((item) => [item.type, item.count]), [
    ["alarm", 21], ["emergency", 13], ["door_emergency", 10], ["activity_conflict", 6],
  ]);
  assert.equal(staticDemoRequest('/cncs/history?machine_id=other').total, 0);
});

test("static demo needs no network, rejects writes and remains stable in the future", (t) => {
  t.mock.method(globalThis, "fetch", () => { throw new Error("Network must not be used"); });
  const before = staticDemoRequest(`${path}/failure-distribution`);
  t.mock.method(Date, "now", () => Date.parse("2030-01-01T00:00:00Z"));
  assert.deepEqual(staticDemoRequest(`${path}/failure-distribution`), before);
  assert.equal(staticDemoRequest('/cncs/statuses')[0].code, 'CNC-001');
  assert.equal(staticDemoRequest(`${path}/utilization`).as_of, STATIC_DEMO_REFERENCE);
  assert.throws(() => staticDemoRequest('/events', { method: 'POST' }), /somente consultas/);
  assert.throws(() => staticDemoRequest('/auth/login'), /não está disponível/);
  assert.throws(() => staticDemoRequest(`${path}/failure-distribution?days=0`), /Período inválido/);
  assert.throws(() => staticDemoRequest('/cncs', { signal: AbortSignal.abort() }), { name: 'AbortError' });
  const altered = staticDemoRequest(`${path}/history?limit=1`);
  altered.items[0].states.alarme = "tampered";
  assert.notEqual(staticDemoRequest(`${path}/history?limit=1`).items[0].states.alarme, "tampered");
});

test("static classifier follows signal priority and excludes isolated inactivity or door", () => {
  for (let mask = 0; mask < 64; mask++) {
    const keys = ['ativo', 'inativo', 'emergencia', 'motor_ligado', 'alarme', 'porta_aberta'];
    const states = Object.fromEntries(keys.map((key, bit) => [key, Boolean(mask & (1 << bit))]));
    const category = classifyFailure(states);
    if (states.emergencia) assert.equal(category, states.porta_aberta ? 'door_emergency' : 'emergency');
    else if (states.alarme) assert.equal(category, 'alarm');
    else assert.equal(category, states.ativo && states.inativo ? 'activity_conflict' : null);
  }
  const item = { timestamp: STATIC_DEMO_REFERENCE, states: { porta_aberta: true }, extra_signals: { simulated_failure: { type: 'alarm', occurrence_id: 'one' } } };
  assert.equal(summarizeFailures([item], 30, STATIC_DEMO_REFERENCE).total, 0);
  item.states.emergencia = true;
  assert.equal(summarizeFailures([item, item], 30, STATIC_DEMO_REFERENCE).total, 1);
  assert.equal(summarizeFailures([item], 30, STATIC_DEMO_REFERENCE).items[0].type, 'door_emergency');
});
