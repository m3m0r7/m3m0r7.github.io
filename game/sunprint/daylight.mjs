// 空の SVG と同じ座標で雲と太陽の重なりを求める。
export const SUN_RADIUS = 20;
export const CLOUD_SHAPE = [
  [-36, 6, 13], [-20, 0, 20], [0, -4, 26], [20, 3, 19], [36, 8, 12],
];
const winds = [
  { origin: 275, speed: 15, y: 44, scale: 1 },
  { origin: 606, speed: 13, y: 34, scale: .8 },
  { origin: 954, speed: 16, y: 31, scale: 1.08 },
  { origin: 1290, speed: 14, y: 45, scale: .92 },
  { origin: 1740, speed: 16, y: 43, scale: 1.05 },
  { origin: 2050, speed: 15, y: 46, scale: .8 },
];

const disc = [];
for (let y = -SUN_RADIUS; y <= SUN_RADIUS; y++) {
  for (let x = -SUN_RADIUS; x <= SUN_RADIUS; x++) {
    if (x*x + y*y <= SUN_RADIUS ** 2) disc.push([x, y]);
  }
}

export function daylight(time, duration) {
  const phase = Math.min(1, Math.max(0, time / duration));
  const altitude = Math.sin(Math.PI * phase);
  const x = 42 + 416 * phase;
  const y = 53 - 22 * altitude;
  const clouds = winds.map(({ origin, speed, y, scale }) => ({ x: origin - speed * time, y, scale }));
  const near = clouds.filter(cloud => Math.abs(cloud.x - x) < 50 * cloud.scale + SUN_RADIUS);
  let covered = 0;
  for (const cloud of near) {
    for (const [dx, dy] of disc) {
      const cx = (x + dx - cloud.x) / cloud.scale;
      const cy = (y + dy - cloud.y) / cloud.scale;
      for (const [u, v, r] of CLOUD_SHAPE) {
        if ((cx-u)**2 + (cy-v)**2 <= r*r) {
          covered++;
          break;
        }
      }
    }
  }
  const shade = covered / disc.length;
  // 朝夕の斜光は南中時のおよそ半分。雲による減衰はその時点の日射にかける。
  const strength = (.64 + .61 * altitude) * (1 - .82 * shade);
  return { x, y, clouds, shade, strength, east: 1 - 2 * phase, altitude };
}
