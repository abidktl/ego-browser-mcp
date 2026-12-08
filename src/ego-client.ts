import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

export interface EgoProfile {
  id: string;
  name: string;
  isDefault: boolean;
}

/**
 * Resolves the path to the ego-browser executable across macOS, Linux, and Windows.
 */
export function getEgoBrowserPath(): string {
  if (process.env.EGO_BROWSER_PATH && fs.existsSync(process.env.EGO_BROWSER_PATH)) {
    return process.env.EGO_BROWSER_PATH;
  }

  const isWin = os.platform() === "win32";
  const home = os.homedir();

  const candidates: string[] = [];

  if (isWin) {
    // Windows standard locations for Citrolabs Ego Browser
    if (process.env.LOCALAPPDATA) {
      candidates.push(path.join(process.env.LOCALAPPDATA, "Programs", "ego-browser", "ego-browser.exe"));
      candidates.push(path.join(process.env.LOCALAPPDATA, "ego-browser", "ego-browser.exe"));
    }
    if (process.env.APPDATA) {
      candidates.push(path.join(process.env.APPDATA, "npm", "ego-browser.cmd"));
    }
    candidates.push(path.join(home, ".local", "bin", "ego-browser.exe"));
    candidates.push(path.join(home, "AppData", "Local", "Programs", "ego-browser", "ego-browser.exe"));
    candidates.push("ego-browser.exe");
    candidates.push("ego-browser");
  } else {
    // macOS / Linux locations
    candidates.push(path.join(home, ".local", "bin", "ego-browser"));
    candidates.push("/usr/local/bin/ego-browser");
    candidates.push("/usr/bin/ego-browser");
    candidates.push("ego-browser");
  }

  for (const c of candidates) {
    if (path.isAbsolute(c) && fs.existsSync(c)) {
      return c;
    }
  }

  // Fallback to command name and let system PATH resolve it
  return isWin ? "ego-browser.exe" : "ego-browser";
}

/**
 * Executes a JavaScript snippet inside Ego Lite's Node.js runtime using `ego-browser nodejs`.
 */
export async function runEgoScript<T = any>(script: string, timeoutMs: number = 60000): Promise<T> {
  return new Promise((resolve, reject) => {
    const egoPath = getEgoBrowserPath();
    const isWin = os.platform() === "win32";
    const home = os.homedir();

    const extraPaths = isWin
      ? [
          process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "Programs", "ego-browser") : "",
          path.join(home, ".local", "bin"),
        ].filter(Boolean).join(";")
      : `${home}/.local/bin:/usr/local/bin:/usr/bin:/bin`;

    const envPath = process.env.PATH ? `${extraPaths}${isWin ? ";" : ":"}${process.env.PATH}` : extraPaths;

    const child = spawn(egoPath, ["nodejs"], {
      stdio: ["pipe", "pipe", "pipe"],
      env: { ...process.env, PATH: envPath },
      shell: isWin, // Required on Windows for batch/cmd wrappers
    });

    let combined = "";
    let stderr = "";

    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error(`Ego script execution timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    child.stdout.on("data", (data) => {
      combined += data.toString();
    });

    child.stderr.on("data", (data) => {
      const s = data.toString();
      combined += s;
      stderr += s;
    });

    child.on("close", (code) => {
      clearTimeout(timer);

      // Clean out known notice strings
      const lines = combined
        .split("\n")
        .filter((l) => !l.includes("[ego-browser:notice]") && !l.includes("ego's nodejs process exited"))
        .join("\n")
        .trim();

      // Find JSON object or array
      const firstBracket = lines.indexOf("[");
      const firstBrace = lines.indexOf("{");
      let startIdx = -1;
      let endChar = "";

      if (firstBracket !== -1 && (firstBrace === -1 || firstBracket < firstBrace)) {
        startIdx = firstBracket;
        endChar = "]";
      } else if (firstBrace !== -1) {
        startIdx = firstBrace;
        endChar = "}";
      }

      if (startIdx !== -1) {
        const lastIdx = lines.lastIndexOf(endChar);
        if (lastIdx > startIdx) {
          const jsonStr = lines.slice(startIdx, lastIdx + 1);
          try {
            return resolve(JSON.parse(jsonStr));
          } catch (e) {}
        }
      }

      if (code !== 0 && !lines) {
        return reject(new Error(`Ego exited with code ${code}: ${stderr}`));
      }

      resolve(lines as unknown as T);
    });

    child.stdin.write(script);
    child.stdin.end();
  });
}

/**
 * Lists all available Ego Lite profiles
 */
export async function listProfiles(): Promise<EgoProfile[]> {
  const script = `
const profs = await profiles();
console.log(JSON.stringify(profs));
`;
  return runEgoScript<EgoProfile[]>(script, 15000);
}

/**
 * Checks login status of a platform in a given profile
 */
export async function checkLogin(profileIdOrName: string, platform: "linkedin" | "facebook" | "instagram" | "twitter" | "google" | "youtube" | "custom", customUrl?: string) {
  const targetUrls: Record<string, { url: string; matchText: string; authwallPatterns: string[] }> = {
    linkedin: {
      url: "https://www.linkedin.com/feed/",
      matchText: "feed",
      authwallPatterns: ["authwall", "login", "signup", "checkpoint"],
    },
    facebook: {
      url: "https://www.facebook.com/",
      matchText: "facebook",
      authwallPatterns: ["login", "recover"],
    },
    instagram: {
      url: "https://www.instagram.com/",
      matchText: "instagram",
      authwallPatterns: ["accounts/login", "accounts/emailsignup"],
    },
    twitter: {
      url: "https://x.com/home",
      matchText: "home",
      authwallPatterns: ["login", "i/flow/login"],
    },
    google: {
      url: "https://myaccount.google.com/",
      matchText: "google",
      authwallPatterns: ["accounts.google.com/signin", "ServiceLogin"],
    },
    youtube: {
      url: "https://www.youtube.com/",
      matchText: "youtube",
      authwallPatterns: [],
    },
    custom: {
      url: customUrl || "https://example.com",
      matchText: "",
      authwallPatterns: ["login", "signin"],
    },
  };

  const target = targetUrls[platform] || targetUrls.linkedin;

  const script = `
const profList = await profiles();
let chosen = profList.find(p => p.id === ${JSON.stringify(profileIdOrName)} || p.name.toLowerCase() === ${JSON.stringify(profileIdOrName.toLowerCase())});
if (!chosen) {
  chosen = profList.find(p => p.name.toLowerCase().includes(${JSON.stringify(profileIdOrName.toLowerCase())}));
}
const profileId = chosen ? chosen.id : ${JSON.stringify(profileIdOrName)};
const profileName = chosen ? chosen.name : profileId;

const task = await taskSpace("mcp-chk-" + Date.now(), { profileId });
const page = (await task.pages())[0];
try {
  await page.goto(${JSON.stringify(target.url)}, { timeout: 20000 });
} catch (e) {}

const currentUrl = await page.url();
const title = await page.title();

const patterns = ${JSON.stringify(target.authwallPatterns)};
let loggedIn = true;
for (const p of patterns) {
  if (currentUrl.toLowerCase().includes(p.toLowerCase())) {
    loggedIn = false;
    break;
  }
}

// Special check for avatar or profile indicator
let userDetails = null;
if (loggedIn) {
  try {
    userDetails = await page.evaluate(() => {
      const img = document.querySelector("img.global-nav__me-photo, img[alt*='profile'], .avatar, button[id*='me'] img");
      return {
        hasAvatar: !!img,
        avatarSrc: img ? img.getAttribute("src") : null
      };
    });
  } catch (e) {}
}

console.log(JSON.stringify({
  profileId,
  profileName,
  platform: ${JSON.stringify(platform)},
  isLoggedIn: loggedIn,
  currentUrl,
  pageTitle: title,
  details: userDetails
}));

await task.finish({ keep: [] });
`;

  return runEgoScript(script, 40000);
}

/**
 * Finds and inspects a social profile (e.g. LinkedIn, Facebook, Instagram)
 */
export async function findProfile(profileIdOrName: string, profileUrlOrHandle: string) {
  let targetUrl = profileUrlOrHandle;
  if (!targetUrl.startsWith("http")) {
    if (targetUrl.startsWith("in/") || !targetUrl.includes("/")) {
      const cleanHandle = targetUrl.replace(/^in\//, "");
      targetUrl = `https://www.linkedin.com/in/${cleanHandle}/`;
    }
  }

  const script = `
const profList = await profiles();
let chosen = profList.find(p => p.id === ${JSON.stringify(profileIdOrName)} || p.name.toLowerCase() === ${JSON.stringify(profileIdOrName.toLowerCase())});
if (!chosen) {
  chosen = profList.find(p => p.name.toLowerCase().includes(${JSON.stringify(profileIdOrName.toLowerCase())}));
}
const profileId = chosen ? chosen.id : ${JSON.stringify(profileIdOrName)};
const profileName = chosen ? chosen.name : profileId;

const task = await taskSpace("mcp-prof-" + Date.now(), { profileId });
const page = (await task.pages())[0];
try {
  await page.goto(${JSON.stringify(targetUrl)}, { timeout: 25000 });
  await page.waitForTimeout(4000);
} catch (e) {}

const currentUrl = await page.url();
const title = await page.title();

// Extract profile details
const extracted = await page.evaluate(() => {
  const isLinkedIn = window.location.hostname.includes("linkedin.com");
  if (isLinkedIn) {
    const h1 = document.querySelector("h1.inline.t-24.v-align-middle.break-words, h1.t-24, h1");
    const name = h1 ? (h1.innerText || h1.textContent || "").trim() : "";

    // Headline
    const headlineEl = document.querySelector(".text-body-medium.break-words, .text-body-medium");
    const headline = headlineEl ? (headlineEl.innerText || headlineEl.textContent || "").trim() : "";

    // Location
    const locEl = document.querySelector(".text-body-small.inline.t-black--light.break-words, .pv-text-details__left-panel span.text-body-small, span.text-body-small");
    const location = locEl ? (locEl.innerText || locEl.textContent || "").trim() : "";

    // About
    let about = "";
    const aboutSection = document.querySelector("section:has(#about), #about ~ div");
    if (aboutSection) {
      about = (aboutSection.innerText || aboutSection.textContent || "").trim().slice(0, 1000);
    }

    return {
      type: "linkedin",
      name: name || document.title.replace(/ \| LinkedIn$/i, "").trim(),
      headline,
      location,
      about
    };
  }

  return {
    type: "generic",
    title: document.title,
    h1: document.querySelector("h1")?.innerText?.trim() || ""
  };
});

console.log(JSON.stringify({
  profileId,
  profileName,
  requestedUrl: ${JSON.stringify(targetUrl)},
  currentUrl,
  pageTitle: title,
  profileData: extracted
}));

await task.finish({ keep: [] });
`;

  return runEgoScript(script, 45000);
}

/**
 * Searches keywords on LinkedIn or Google using the selected Ego Lite profile
 */
export async function searchContent(profileIdOrName: string, query: string, platform: "linkedin" | "google" = "linkedin") {
  let searchUrl = "";
  if (platform === "linkedin") {
    searchUrl = `https://www.linkedin.com/search/results/content/?keywords=${encodeURIComponent(query)}&origin=GLOBAL_SEARCH_HEADER&sortBy=%22date_posted%22`;
  } else {
    searchUrl = `https://www.google.com/search?q=${encodeURIComponent(query)}`;
  }

  const script = `
const profList = await profiles();
let chosen = profList.find(p => p.id === ${JSON.stringify(profileIdOrName)} || p.name.toLowerCase() === ${JSON.stringify(profileIdOrName.toLowerCase())});
if (!chosen) {
  chosen = profList.find(p => p.name.toLowerCase().includes(${JSON.stringify(profileIdOrName.toLowerCase())}));
}
const profileId = chosen ? chosen.id : ${JSON.stringify(profileIdOrName)};
const profileName = chosen ? chosen.name : profileId;

const task = await taskSpace("mcp-srch-" + Date.now(), { profileId });
const page = (await task.pages())[0];
try {
  await page.goto(${JSON.stringify(searchUrl)}, { timeout: 25000 });
  await page.waitForTimeout(5000);
} catch (e) {}

const currentUrl = await page.url();
const title = await page.title();

const results = await page.evaluate(() => {
  const isLinkedIn = window.location.hostname.includes("linkedin.com");
  if (isLinkedIn) {
    const cards = Array.from(document.querySelectorAll(".feed-shared-update-v2, div[data-view-name*='search-entity']")).slice(0, 5);
    return cards.map(c => {
      const author = c.querySelector(".update-components-actor__name, .app-aware-link")?.innerText?.trim() || "";
      const text = c.querySelector(".feed-shared-update-v2__description, .break-words")?.innerText?.trim() || "";
      return { author, text: text.slice(0, 300) };
    });
  }

  const gResults = Array.from(document.querySelectorAll("div.g")).slice(0, 5);
  return gResults.map(r => ({
    title: r.querySelector("h3")?.innerText?.trim() || "",
    snippet: r.querySelector(".VwiC3b")?.innerText?.trim() || "",
    link: r.querySelector("a")?.getAttribute("href") || ""
  }));
});

console.log(JSON.stringify({
  profileId,
  profileName,
  platform: ${JSON.stringify(platform)},
  query: ${JSON.stringify(query)},
  results
}));

await task.finish({ keep: [] });
`;

  return runEgoScript(script, 45000);
}

/**
 * Execute raw JS in Ego Lite taskSpace for custom workflows
 */
export async function executeRaw(profileIdOrName: string, scriptBody: string) {
  const fullScript = `
const profList = await profiles();
let chosen = profList.find(p => p.id === ${JSON.stringify(profileIdOrName)} || p.name.toLowerCase() === ${JSON.stringify(profileIdOrName.toLowerCase())});
if (!chosen) {
  chosen = profList.find(p => p.name.toLowerCase().includes(${JSON.stringify(profileIdOrName.toLowerCase())}));
}
const profileId = chosen ? chosen.id : ${JSON.stringify(profileIdOrName)};

const task = await taskSpace("mcp-raw-" + Date.now(), { profileId });
const page = (await task.pages())[0];

try {
  ${scriptBody}
} finally {
  try {
    await task.finish({ keep: [] });
  } catch (e) {}
}
`;
  return runEgoScript(fullScript, 60000);
}
