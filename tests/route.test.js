import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inspect } from "../src/engine/route.js";
import { wiredDemo, prep, valid } from "../src/core/model.js";
const rows = prep(JSON.parse(readFileSync("library/base.json")));
const make = () => wiredDemo(rows);
test("legacy project opens", () =>
  assert.ok(valid(JSON.parse(readFileSync("examples/示例控制柜.panelmind")))));
test("assembly round trip + 6 orthogonal paths, every interior segment inside ducts", () => {
  const p = JSON.parse(JSON.stringify(make()));
  assert.ok(valid(p));
  assert.equal(p.items.filter((o) => o.face === 1).length, 3);
  const { issues, routes } = inspect(p);
  assert.deepEqual(issues, []);
  assert.equal(routes.length, 6);
  for (const { path } of routes) {
    assert.ok(path.length > 2);
    for (let i = 1; i < path.length; i++) {
      const [x, y] = path[i - 1],
        [u, v] = path[i];
      assert.ok(x === u || y === v);
      if (i > 1 && i < path.length - 1)
        for (let j = 0; j <= 100; j++) {
          const a = x + ((u - x) * j) / 100,
            b = y + ((v - y) * j) / 100;
          assert.ok(
            p.items.some(
              (o) =>
                o.kind === "duct" &&
                a >= o.x &&
                a <= o.x + o.w &&
                b >= o.y &&
                b <= o.y + o.h,
            ),
          );
        }
    }
  }
});
test("disconnect keeps net with no straight shortcut", () => {
  const p = make();
  p.items = p.items.filter((o) => o.kind !== "duct" || o.w > o.h);
  assert.equal(inspect(p).routes.filter((r) => !r.path).length, 3);
  p.items = p.items.filter((o) => o.kind !== "duct");
  assert.equal(inspect(p).routes.filter((r) => !r.path).length, 6);
});
test("moving a device and switching exit direction recompute route", () => {
  const p = make(),
    o = p.items.find((o) => o.tag === "A1");
  const read = () => inspect(p).routes[0].path;
  const before = read();
  o.x -= 10;
  assert.equal(read()[0][0], before[0][0] - 10);
  o.pins[28][3] = "上";
  assert.ok(read()[1][1] < read()[0][1]);
});
test("obstruction between outlet and duct fails", () => {
  const p = make();
  p.items.push({
    ...p.items.find((o) => o.tag === "A1"),
    key: "test",
    tag: "block",
    x: 102,
    y: 325,
    w: 10,
    h: 8,
  });
  assert.equal(inspect(p).routes[0].path, null);
});
test("overlap and outside plate warnings", () => {
  const p = make();
  p.items.find((o) => o.tag === "A1").x = 190;
  p.items.find((o) => o.tag === "PS1").x = -5;
  assert.ok(inspect(p).issues.some((t) => t.includes("重叠")));
  assert.ok(inspect(p).issues.some((t) => t.includes("超出")));
});
