const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createRequire } = require("node:module");
const requirePackage = createRequire(path.join(process.cwd(), "package.json"));

const spawn = requirePackage("cross-spawn");
const directory = fs.mkdtempSync(path.join(os.tmpdir(), "grantledger-spawn-"));
try {
  const script = path.join(directory, "echo-args.cjs");
  fs.writeFileSync(script, "process.stdout.write(JSON.stringify(process.argv.slice(2)));\n");
  const args = ["ordinary", "space value", '" & echo GRANTLEDGER_UNEXPECTED_COMMAND & "', "%GRANTLEDGER_SENTINEL%", "!GRANTLEDGER_SENTINEL!"];
  const options = { encoding: "utf8", env: { ...process.env, GRANTLEDGER_SENTINEL: "EXPANDED" }, timeout: 10000 };
  const native = spawn.sync(process.execPath, [script, ...args], options);
  assert.ifError(native.error);
  assert.equal(native.status, 0, native.stderr);
  assert.deepEqual(JSON.parse(native.stdout), args);
  if (process.platform === "win32") {
    const batch = path.join(directory, "forward.cmd");
    fs.writeFileSync(batch, `@echo off\r\n@"${process.execPath}" "%~dp0echo-args.cjs" %*\r\n`);
    const forwarded = spawn.sync(batch, args, options);
    assert.ifError(forwarded.error);
    assert.equal(forwarded.status, 0, forwarded.stderr);
    assert.deepEqual(JSON.parse(forwarded.stdout.trim()), args);
    console.log("Windows batch argument forwarding: passed");
  }
  console.log("Native process argument round trip: passed");
} finally {
  fs.rmSync(directory, { recursive: true, force: true });
}

const handlebars = requirePackage("handlebars");
const lookup = handlebars.compile('{{lookup (lookup fn "__proto__") "constructor"}}');
assert.equal(lookup({ fn: function () {} }, { allowProtoMethodsByDefault: true }), "");
assert.equal(handlebars.compile("{{#each rows}}{{name}}={{value}};{{/each}}")({ rows: [{ name: "<tenant>", value: 3 }] }), "&lt;tenant&gt;=3;");
console.log("Handlebars constructor access rejection and normal rendering: passed");

const protobuf = requirePackage("protobufjs");
const root = protobuf.parse('syntax = "proto3"; message Sample { string id = 1; uint64 count = 2; bytes payload = 3; repeated string labels = 4; }').root;
const sample = root.lookupType("Sample");
const input = { id: "trace_1", count: "18446744073709551615", payload: "AQID", labels: ["alpha", "beta"] };
const message = sample.fromObject(input);
assert.equal(sample.verify(message), null);
assert.deepEqual(sample.toObject(sample.decode(sample.encode(message).finish()), { longs: String, bytes: String }), input);
const serializer = requirePackage("@opentelemetry/otlp-transformer").ProtobufTraceSerializer;
assert.ok(serializer.serializeRequest([]) instanceof Uint8Array);
assert.ok(serializer.deserializeResponse(new Uint8Array()) !== undefined);
console.log("Protobuf reflection/uint64/bytes round trip and OpenTelemetry serializer: passed");

console.log(JSON.stringify({ platform: process.platform, node: process.version, crossSpawn: requirePackage("cross-spawn/package.json").version, handlebars: handlebars.VERSION, protobufjs: requirePackage("protobufjs/package.json").version }));
