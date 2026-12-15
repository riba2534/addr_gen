export function hashSeed(seed) {
  let h = 2166136261;
  const text = String(seed);
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomSeed() {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

export function generate(places, nameLists, options) {
  const seed = options.seed;
  const rng = mulberry32(hashSeed(seed));
  let pool = places;
  const cityQuery = (options.city || "").trim().toLowerCase();
  if (cityQuery) {
    pool = places.filter((place) =>
      place.cities.some((city) => city.toLowerCase() === cityQuery),
    );
    if (pool.length === 0) {
      const error = new Error("unknown city");
      error.code = "unknown_city";
      throw error;
    }
  }
  const place = pick(rng, pool);
  const cities = cityQuery
    ? place.cities.filter((city) => city.toLowerCase() === cityQuery)
    : place.cities;
  const city = pick(rng, cities);
  const streetName = pick(rng, place.streets);
  const house = 100 + Math.floor(rng() * 9900);
  const state = String(options.state || "OR").toUpperCase();
  const address = {
    name: `${pick(rng, nameLists.first)} ${pick(rng, nameLists.last)}`,
    street: `${house} ${streetName}`,
    city,
    state,
    zip: place.zip,
    country: "United States",
    seed: String(seed),
  };
  return address;
}

export function toText(address) {
  return `${address.name}\n${address.street}\n${address.city}, ${address.state} ${address.zip}\n${address.country}\n`;
}
