import assert from "node:assert/strict";
import test from "node:test";
import { daylight, SUN_RADIUS, CLOUD_SHAPE } from "../daylight.mjs";
import { STAGES } from "../rules.mjs";

test("全ステージで太陽は東から西に移り，雲は逆向きに進む", () => {
  for (const { seconds } of STAGES) {
    const dawn = daylight(0, seconds);
    const noon = daylight(seconds / 2, seconds);
    const dusk = daylight(seconds, seconds);
    assert.ok(dawn.x < noon.x && noon.x < dusk.x);
    assert.ok(dawn.y > noon.y && dusk.y > noon.y);
    assert.ok(dawn.east > 0 && noon.east === 0 && dusk.east < 0);
    assert.ok(dawn.clouds.every((cloud, i) => cloud.x > noon.clouds[i].x && noon.clouds[i].x > dusk.clouds[i].x));
    assert.deepEqual(daylight(seconds / 2, seconds), noon);
  }
});

test("画面と同じ雲が太陽を覆うほど光量が下がり，通過後に回復する", () => {
  const clear = daylight(8, 90), partial = daylight(10, 90), hidden = daylight(12, 90), again = daylight(17, 90);
  assert.equal(clear.shade, 0);
  assert.ok(partial.shade > 0 && partial.shade < 1);
  assert.equal(hidden.shade, 1);
  assert.equal(again.shade, 0);
  assert.ok(clear.strength > partial.strength && partial.strength > hidden.strength);
  assert.ok(hidden.strength > 0 && hidden.strength < again.strength / 4);
  assert.ok(hidden.clouds.some(cloud => CLOUD_SHAPE.some(([dx, dy, radius]) =>
    Math.hypot(hidden.x - cloud.x - dx * cloud.scale, hidden.y - cloud.y - dy * cloud.scale) < radius * cloud.scale)));
  assert.ok(again.clouds.every(cloud => CLOUD_SHAPE.every(([dx, dy, radius]) =>
    Math.hypot(again.x - cloud.x - dx * cloud.scale, again.y - cloud.y - dy * cloud.scale) > radius * cloud.scale + SUN_RADIUS)));
});

test("全ステージの遮光率・光量が範囲内に収まる", () => {
  for (const { seconds } of STAGES) {
    let eclipses = 0;
    for (let time = 0; time <= seconds; time += .5) {
      const { shade, strength } = daylight(time, seconds);
      assert.ok(shade >= 0 && shade <= 1);
      assert.ok(strength > 0 && strength <= 1.25);
      if (shade > .8) eclipses++;
    }
    assert.ok(eclipses > 0);
  }
});

test("朝夕と南中時の快晴を比較し，雲はその時点の日射を弱める", () => {
  const dawn = daylight(0, 90);
  const noon = daylight(39, 90);
  const dusk = daylight(90, 90);
  const cloud = daylight(12, 90);
  assert.equal(dawn.shade, 0);
  assert.equal(noon.shade, 0);
  assert.equal(dusk.shade, 0);
  assert.ok(noon.strength > dawn.strength * 1.85);
  assert.ok(noon.strength > dusk.strength * 1.85);
  assert.ok(dawn.strength > cloud.strength * 3);
});
