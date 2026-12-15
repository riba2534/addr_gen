import { generate, randomSeed, toText } from "./generate.js";
import { names } from "./names.js";

let places;

async function loadPlaces(env) {
  if (!places) {
    const response = await env.ASSETS.fetch(new Request("https://addr.option.red/data/or.json"));
    if (!response.ok) {
      throw new Error(`address data unavailable: ${response.status}`);
    }
    places = await response.json();
  }
  return places;
}

const help = `GET /api/address
Returns one Oregon test address as text/plain.

Query:
  state   OR only. Defaults to OR.
  city    Optional city name, for example Portland.
  seed    Optional. The same seed returns the same address.
  format  json, or send Accept: application/json.

Example:
  curl https://addr.option.red/api/address
  curl "https://addr.option.red/api/address?city=Portland&seed=demo"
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
    if (state !== "OR") {
      return new Response("only OR is available\n", { status: 400, headers: headers("", false) });
    }

    let data;
    try {
      data = await loadPlaces(env);
    } catch {
      return new Response("address data unavailable\n", { status: 500, headers: headers("", false) });
    }

    const seed = url.searchParams.get("seed") || randomSeed();
    try {
      const address = generate(data, names, {
        seed,
        city: url.searchParams.get("city") || "",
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
