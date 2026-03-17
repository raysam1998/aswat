// FREESOUND API MODULE — searches and downloads sound previews.
//
// Freesound.org has a massive library of Creative Commons sounds.
// Their API lets us search by keyword and get direct MP3 preview URLs.
// We only use "token auth" (API key in query string) — no OAuth needed
// for preview access.
//
// Flow: search("airhorn") → API returns results with preview URLs
//       → download preview MP3 → save to src/sounds/

const fs = require("fs");
const path = require("path");
const https = require("https");

const FREESOUND_BASE = "https://freesound.org/apiv2";

/**
 * Search Freesound for sounds matching a query.
 *
 * @param {string} query - search term (e.g. "airhorn")
 * @param {string} apiKey - Freesound API token
 * @param {number} pageSize - max results (default 5)
 * @returns {Promise<Array>} array of { id, name, previewUrl, duration }
 */
async function searchSounds(query, apiKey, pageSize = 5) {
  const url =
    `${FREESOUND_BASE}/search/text/` +
    `?query=${encodeURIComponent(query)}` +
    `&fields=id,name,previews,duration` +
    `&page_size=${pageSize}` +
    `&token=${apiKey}`;

  const data = await fetchJSON(url);

  // Map API response to a simpler format.
  // "previews" contains multiple quality levels; we use "preview-hq-mp3"
  // which is ~128kbps — good enough for a soundboard.
  return (data.results || []).map((r) => ({
    id: r.id,
    name: r.name,
    previewUrl: r.previews?.["preview-hq-mp3"] || null,
    duration: r.duration,
  }));
}

/**
 * Download a file from a URL and save it to disk.
 * Follows redirects (Freesound CDN uses them).
 *
 * @param {string} url - the file URL
 * @param {string} destPath - local file path to save to
 */
function downloadFile(url, destPath) {
  return new Promise((resolve, reject) => {
    const request = (currentUrl) => {
      https
        .get(currentUrl, (res) => {
          // Handle redirects (301/302) — Freesound CDN often redirects
          if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
            request(res.headers.location);
            return;
          }
          if (res.statusCode !== 200) {
            reject(new Error(`Download failed: HTTP ${res.statusCode}`));
            return;
          }
          const fileStream = fs.createWriteStream(destPath);
          res.pipe(fileStream);
          fileStream.on("finish", () => {
            fileStream.close();
            resolve();
          });
        })
        .on("error", reject);
    };
    request(url);
  });
}

/**
 * Search Freesound and download the top result's preview MP3.
 *
 * @param {string} query - search term
 * @param {string} apiKey - Freesound API token
 * @param {string} soundsDir - directory to save the file
 * @param {string} filename - desired filename (e.g. "airhorn.mp3")
 * @returns {Promise<string|null>} path to the downloaded file, or null
 */
async function downloadTopResult(query, apiKey, soundsDir, filename) {
  const destPath = path.join(soundsDir, filename);

  // Skip if already downloaded (local cache)
  if (fs.existsSync(destPath)) {
    console.log(`[Freesound] Already cached: ${filename}`);
    return destPath;
  }

  console.log(`[Freesound] Searching: "${query}"...`);
  const results = await searchSounds(query, apiKey, 1);

  if (results.length === 0 || !results[0].previewUrl) {
    console.warn(`[Freesound] No results for "${query}"`);
    return null;
  }

  console.log(`[Freesound] Downloading: ${results[0].name} → ${filename}`);
  await downloadFile(results[0].previewUrl, destPath);
  return destPath;
}

/**
 * Fetch a starter pack of ~8 common soundboard sounds.
 * Only downloads sounds that aren't already cached locally.
 *
 * @param {string} apiKey - Freesound API token
 * @param {string} soundsDir - directory to save files
 */
async function fetchStarterPack(apiKey, soundsDir) {
  // Each entry: [search query, local filename]
  const starterSounds = [
    ["air horn", "airhorn.mp3"],
    ["bruh sound effect", "bruh.mp3"],
    ["sad trombone", "sad-trombone.mp3"],
    ["rimshot drum", "rimshot.mp3"],
    ["wrong buzzer", "wrong-buzzer.mp3"],
    ["audience applause", "applause.mp3"],
    ["dramatic reveal", "dramatic.mp3"],
    ["fart sound", "fart.mp3"],
  ];

  const results = [];

  // Download sequentially to be polite to the API (no rate-limit hammering)
  for (const [query, filename] of starterSounds) {
    try {
      const filePath = await downloadTopResult(query, apiKey, soundsDir, filename);
      if (filePath) results.push(filename);
    } catch (err) {
      console.error(`[Freesound] Failed to fetch "${query}":`, err.message);
    }
  }

  console.log(`[Freesound] Starter pack: ${results.length}/${starterSounds.length} sounds ready`);
  return results;
}

// --- Helper: fetch JSON from a URL ---
function fetchJSON(url) {
  return new Promise((resolve, reject) => {
    https
      .get(url, (res) => {
        let body = "";
        res.on("data", (chunk) => (body += chunk));
        res.on("end", () => {
          try {
            resolve(JSON.parse(body));
          } catch {
            reject(new Error(`Invalid JSON from ${url}`));
          }
        });
      })
      .on("error", reject);
  });
}

module.exports = { searchSounds, downloadTopResult, fetchStarterPack };
