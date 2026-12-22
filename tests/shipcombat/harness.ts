// Tiny assertion harness for tests/shipcombat (exit code 1 on any failure).
let failures = 0;
let checks = 0;
let group = '';

export function section(name: string): void {
  group = name;
}
export function ok(cond: boolean, msg: string): void {
  checks++;
  if (!cond) {
    failures++;
    if (failures <= 60) console.error(`FAIL [${group}] ${msg}`);
  }
}
export function eq<T>(a: T, b: T, msg: string): void {
  ok(a === b, `${msg} (got ${String(a)}, expected ${String(b)})`);
}
export function done(name: string): void {
  console.log(`${name}: ${checks - failures}/${checks} checks passed`);
  if (failures) process.exit(1);
}
