'use strict';

const https = require('https');

/**
 * Update check against the GitHub Releases API.
 *
 * This is the only network call ClipVault ever makes, it is a plain anonymous
 * GET, and it sends nothing but a User-Agent. `request` is injectable so the
 * whole thing can be tested without touching the network.
 */

const API_HOST = 'api.github.com';
const TIMEOUT_MS = 10000;

/** Splits "v1.2.3-beta.1" into comparable parts; prerelease tags sort below the release. */
function parseVersion(value) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?/.exec(String(value || '').trim());
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] || null
  };
}

/** Returns 1 when a is newer, -1 when b is newer, 0 when equal or unparseable. */
function compareVersions(a, b) {
  const left = parseVersion(a);
  const right = parseVersion(b);
  if (!left || !right) return 0;

  for (const key of ['major', 'minor', 'patch']) {
    if (left[key] !== right[key]) return left[key] > right[key] ? 1 : -1;
  }
  if (left.prerelease === right.prerelease) return 0;
  if (!left.prerelease) return 1;
  if (!right.prerelease) return -1;
  return left.prerelease > right.prerelease ? 1 : -1;
}

function httpsGetJson(url, userAgent) {
  return new Promise((resolve, reject) => {
    const request = https.get(url, {
      headers: {
        'User-Agent': userAgent,
        Accept: 'application/vnd.github+json'
      },
      timeout: TIMEOUT_MS
    }, (response) => {
      const { statusCode } = response;
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => { body += chunk; });
      response.on('end', () => {
        if (statusCode === 404) return resolve({ statusCode, json: null });
        if (statusCode !== 200) {
          return reject(new Error('GitHub returned HTTP ' + statusCode));
        }
        try {
          resolve({ statusCode, json: JSON.parse(body) });
        } catch (err) {
          reject(new Error('Malformed response from GitHub'));
        }
      });
    });

    request.on('timeout', () => request.destroy(new Error('Request timed out')));
    request.on('error', reject);
  });
}

/**
 * @param {object} options
 * @param {string} options.currentVersion  version of the running app
 * @param {string} options.owner           GitHub owner
 * @param {string} options.repo            GitHub repository
 * @param {Function} [options.request]     override for tests
 */
async function checkForUpdate({ currentVersion, owner, repo, userAgent = 'ClipVault', request = httpsGetJson }) {
  if (!owner || !repo) {
    return { status: 'error', message: 'No repository configured', checkedAt: Date.now() };
  }

  const url = `https://${API_HOST}/repos/${owner}/${repo}/releases/latest`;

  let result;
  try {
    result = await request(url, userAgent);
  } catch (err) {
    return { status: 'error', message: err.message, checkedAt: Date.now() };
  }

  if (!result || !result.json) {
    // A repository with no published release yet is not an error worth shouting about.
    return { status: 'no-releases', current: currentVersion, checkedAt: Date.now() };
  }

  const release = result.json;
  const latest = String(release.tag_name || release.name || '').replace(/^v/, '');
  if (!parseVersion(latest)) {
    return { status: 'error', message: 'Latest release has no usable version tag', checkedAt: Date.now() };
  }

  const newer = compareVersions(latest, currentVersion) > 0;
  return {
    status: newer ? 'update-available' : 'up-to-date',
    current: currentVersion,
    latest,
    url: release.html_url || `https://github.com/${owner}/${repo}/releases/latest`,
    publishedAt: release.published_at || null,
    checkedAt: Date.now()
  };
}

/** Pulls owner/repo out of whatever shape package.json's repository field is in. */
function repoFromPackage(pkg) {
  const raw = pkg && pkg.repository;
  const url = typeof raw === 'string' ? raw : (raw && raw.url) || '';
  const match = /github\.com[/:]([^/]+)\/([^/.]+)/.exec(url);
  if (!match) return { owner: null, repo: null };
  return { owner: match[1], repo: match[2] };
}

module.exports = { checkForUpdate, compareVersions, parseVersion, repoFromPackage };
