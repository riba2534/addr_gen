import assert from "node:assert/strict";
import test from "node:test";
import { generate, toText } from "../src/generate.js";
import { names } from "../src/names.js";

const places = [
  { zip: "97201", cities: ["Portland"], streets: ["Southwest Broadway", "Southwest 6th Avenue"] },
  { zip: "97301", cities: ["Salem"], streets: ["Commercial Street Southeast"] },
  { zip: "97214", cities: ["Portland"], streets: ["Southeast Hawthorne Boulevard"] },
];

test("same seed returns the same address", () => {
  const a = generate(places, names, { seed: "demo", city: "" });
  const b = generate(places, names, { seed: "demo", city: "" });
  assert.deepEqual(a, b);
  assert.equal(a.state, "OR");
  assert.match(a.zip, /^\d{5}$/);
  assert.match(a.street, /^\d+ .+/);
  assert.match(toText(a), new RegExp(`^${a.name}\\n${a.street}\\n${a.city}, OR ${a.zip}\\nUnited States\\n$`));
});

test("city filter stays inside that city", () => {
  for (let i = 0; i < 20; i++) {
    const address = generate(places, names, { seed: `p${i}`, city: "portland" });
    assert.equal(address.city, "Portland");
    assert.ok(address.zip === "97201" || address.zip === "97214");
  }
});

test("state is taken from the caller and defaults to OR", () => {
  assert.equal(generate(places, names, { seed: "demo", city: "" }).state, "OR");
  assert.equal(generate(places, names, { seed: "demo", city: "", state: "ca" }).state, "CA");
});

test("unknown city fails", () => {
  assert.throws(
    () => generate(places, names, { seed: "x", city: "Atlantis" }),
    (error) => error.code === "unknown_city",
  );
});
