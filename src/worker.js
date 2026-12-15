import { generate, randomSeed, toText } from "./generate.js";
import { names } from "./names.js";

const placesCache = new Map();

async function loadPlaces(env, state) {
  const code = state.toLowerCase();
  if (placesCache.has(code)) {
    const cached = placesCache.get(code);
    placesCache.delete(code);
    placesCache.set(code, cached);
    return cached;
  }
  const response = await env.ASSETS.fetch(new Request(`https://addr.option.red/data/${code}.json`));
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(`address data unavailable: ${response.status}`);
  }
  const data = await response.json();
  placesCache.set(code, data);
  while (placesCache.size > 4) {
    placesCache.delete(placesCache.keys().next().value);
  }
  return data;
}

const help = `GET /api/address
Returns one US test address as text/plain. The default state is OR.

Query:
  state   Two-letter state code. Defaults to OR. DC is included.
  city    Optional city name, for example Portland.
  seed    Optional. The same seed returns the same address. No line breaks.
  format  json, or send Accept: application/json.

Example:
  curl https://addr.option.red/api/address
  curl "https://addr.option.red/api/address?state=CA&city=San%20Jose&seed=demo"
`;

function wantsJson(url, request) {
  if (url.searchParams.get("format") === "json") return true;
  const accept = request.headers.get("accept") || "";
  return accept.includes("application/json") && !accept.includes("text/plain");
}

function headers(seed, json) {
  return {
    "content-type": json
      ? "application/json; charset=utf-8"
      : "text/plain; charset=utf-8",
    "cache-control": "no-store",
    "access-control-allow-origin": "*",
    "x-seed": seed || "",
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-methods": "GET, OPTIONS",
          "access-control-allow-headers": "Accept",
        },
      });
    }
    if (request.method !== "GET") {
      return new Response("method not allowed\n", { status: 405, headers: headers("", false) });
    }
    if (url.pathname === "/api") {
      return new Response(help, { headers: headers("", false) });
    }
    if (url.pathname !== "/api/address") {
      return env.ASSETS.fetch(request);
    }

    const state = (url.searchParams.get("state") || "OR").toUpperCase();
    if (!/^[A-Z]{2}$/.test(state)) {
      return new Response("unknown state\n", { status: 400, headers: headers("", false) });
    }

    let data;
    try {
      data = await loadPlaces(env, state);
    } catch {
      return new Response("address data unavailable\n", { status: 500, headers: headers("", false) });
    }
    if (!data) {
      return new Response("unknown state\n", { status: 400, headers: headers("", false) });
    }

    const rawSeed = url.searchParams.get("seed");
    if (rawSeed && /[\r\n\0]/.test(rawSeed)) {
      return new Response("invalid seed\n", { status: 400, headers: headers("", false) });
    }
    const seed = rawSeed || randomSeed();
    try {
      const address = generate(data, names, {
        seed,
        city: url.searchParams.get("city") || "",
        state,
      });
      const json = wantsJson(url, request);
      const body = json ? JSON.stringify(address) : toText(address);
      return new Response(body, { headers: headers(address.seed, json) });
    } catch (error) {
      if (error && error.code === "unknown_city") {
        return new Response("unknown city\n", { status: 404, headers: headers(seed, false) });
      }
      return new Response("could not generate an address\n", { status: 500, headers: headers(seed, false) });
    }
  },
};
