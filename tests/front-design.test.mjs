import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applySiteVisualsSsr, renderEventLocaleLinks } from "../functions/_lib/render.js";

const htmlAt = path => readFileSync(new URL("../dist/" + path, import.meta.url), "utf8");
const localeTargets = html => [...html.matchAll(/class="lang-switch" href="([^"]+)"/g)].map(m => m[1]);

function assertLocaleTargets(html, target) {
  const [page, cms] = html.split('<template id="cms-source"');
  // Rise renders one footer link. The inactive classic template retains two links.
  if (cms !== undefined) assert.deepEqual(localeTargets(page), [target]);
  assert.deepEqual(localeTargets(cms ?? page), [target, target]);
}

for (const [lang, root, other, about, place] of [
  ["vi", "", "/en/", "gioi-thieu/", "Hoà Lạc"],
  ["en", "en/", "/", "about/", "Hoa Lac"]
]) {
  test(lang + " navigation keeps locale and membership out of guest header, preserves program links", () => {
    const home = htmlAt(root + "index.html");
    const header = home.match(/<header class="site-header"[\s\S]*?<\/header>/)[0];
    // The logo is the home link. There are four direct links and one disclosure.
    assert.ok(header.includes('class="brand-link" href="/' + root + '"'));
    assert.equal((header.match(/class="nav-link/g) || []).length, 4);
    assert.equal((header.match(/class="hr-roll-in"/g) || []).length, 5);
    assert.equal((home.match(/class="drawer-link/g) || []).length, 4);
    assert.ok(!header.includes('class="nav-link" href="/' + root + '"'));
    assert.equal((header.match(/<summary>/g) || []).length, 1);
    assert.equal((header.match(/data-nav-toggle/g) || []).length, 1);
    assert.doesNotMatch(header, /class="lang-switch"|data-compact-menu-toggle/);
    assert.match(header, /data-header-member-btn hidden/);
    assertLocaleTargets(home, other);
    assert.match(home, /<footer class="site-footer">[\s\S]*?class="lang-switch"/);
    const programs = htmlAt(root + about + "index.html");
    for (const slug of ["holaconnect", "holaheart", "holagreen"]) {
      assert.ok(header.includes('href="/' + root + about + '#' + slug + '"'));
      assert.ok(programs.includes('id="' + slug + '"'));
    }
  });

  test(lang + " cover has one action and clears the original photo credit when CMS replaces the picture", () => {
    const home = htmlAt(root + "index.html");
    const cover = home.match(/<section class="front-cover"[\s\S]*?<\/section>/)[0];
    assert.ok(cover.includes(">" + place + "<svg"));
    assert.equal((cover.match(/<a /g) || []).length, 1);
    const label = lang === "vi" ? "Chú thích ảnh" : "Photo credit";
    assert.ok(cover.includes('<details class="cover-credit"><summary aria-label="' + label + '">'));
    assert.match(cover, /<\/summary><span>[^<]+HolaHeart × MusicSpace<\/span><\/details>/);
    const updated = applySiteVisualsSsr(cover, JSON.stringify({
      heroImage: "/api/media/img-20261124-replacement.jpg", heroImageAlt: "A & B", heroImageAltEn: "A & B"
    }), lang);
    assert.match(updated, /replacement.jpg/);
    assert.match(updated, /alt="A &amp; B"/);
    assert.doesNotMatch(updated, /cover-credit/);
  });
}

test("all language links lead to the English schedule when a gathering has no translation", () => {
  const page = htmlAt("_templates/event-invitation-shell.tpl");
  assertLocaleTargets(renderEventLocaleLinks(page, {}, "vi"), "/en/schedule/");
});
