import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { generate } from "../src/generate.js";
import { names } from "../src/names.js";

const places = JSON.parse(readFileSync(new URL("../public/data/or.json", import.meta.url), "utf8"));

test("oregon dataset covers cities and zips", () => {
  assert.ok(places.length >= 300, `places ${places.length}`);
  const portland = places.filter((place) => place.cities.includes("Portland"));
  assert.ok(portland.length >= 10);
  for (const place of places) {
    assert.match(place.zip, /^\d{5}$/);
    assert.ok(place.cities.length > 0);
    assert.ok(place.streets.length > 0);
  }
});

test("generated address uses a street from the selected zip", () => {
  const address = generate(places, names, { seed: "dataset", city: "Bend" });
  assert.equal(address.city, "Bend");
  const place = places.find((item) => item.zip === address.zip);
  const streetName = address.street.replace(/^\d+ /, "");
  assert.ok(place.streets.includes(streetName));
});
