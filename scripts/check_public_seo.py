#!/usr/bin/env python3
"""Check public SEO signals using the sitemap and the HTML actually served."""

import argparse
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
import re
from urllib.error import HTTPError, URLError
from urllib.parse import urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from urllib.robotparser import RobotFileParser
import xml.etree.ElementTree as ET


SITEMAP = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
XHTML = "{http://www.w3.org/1999/xhtml}"


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def get(url):
    headers = {"User-Agent": "HolaRise-Public-SEO-Check/1.0"}
    with build_opener(NoRedirect).open(Request(url, headers=headers), timeout=12) as response:
        return response.read(), response.headers.get("X-Robots-Tag", "")


class PageSignals(HTMLParser):
    def __init__(self):
        super().__init__()
        self.lang = ""
        self.canonical = []
        self.alternates = {}
        self.robots = []
        self.ids = set()
        self.home_cta = []
        self._in_home_cta = False

    def handle_comment(self, data):
        if data.strip() == "CMS:HOME_PRIMARY_CTA:START":
            self._in_home_cta = True
        elif data.strip() == "CMS:HOME_PRIMARY_CTA:END":
            self._in_home_cta = False

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if attrs.get("id"):
            self.ids.add(attrs["id"])
        if tag == "html":
            self.lang = attrs.get("lang", "")
        if tag == "link":
            rel = (attrs.get("rel") or "").lower().split()
            if "canonical" in rel:
                self.canonical.append(attrs.get("href", ""))
            if "alternate" in rel and attrs.get("hreflang"):
                self.alternates[attrs["hreflang"]] = attrs.get("href", "")
        if tag == "meta" and attrs.get("name", "").lower() in ("robots", "googlebot"):
            self.robots.append(attrs.get("content", ""))
        if tag == "a" and self._in_home_cta:
            self.home_cta.append(attrs.get("href", ""))


def excludes_index(values):
    tokens = set(" ".join(values).lower().replace(",", " ").split())
    return bool(tokens & {"noindex", "none"})


def verify(base, canonical, preview):
    xml, _ = get(base + "/sitemap.xml")
    robots, _ = get(base + "/robots.txt")
    root = ET.fromstring(xml)
    if root.tag != SITEMAP + "urlset":
        raise ValueError("Expected a sitemap urlset")
    robot_parser = RobotFileParser()
    robot_parser.parse(robots.decode("utf-8").splitlines())
    entries = {}
    for entry in root.findall(SITEMAP + "url"):
        loc = entry.findtext(SITEMAP + "loc", "").strip()
        if not loc.startswith(canonical + "/") or urlsplit(loc).query or urlsplit(loc).fragment:
            raise ValueError(f"Unexpected public sitemap URL: {loc}")
        if loc in entries:
            raise ValueError(f"Duplicate sitemap URL: {loc}")
        entries[loc] = {
            link.get("hreflang"): link.get("href")
            for link in entry.findall(XHTML + "link")
            if link.get("rel") == "alternate"
        }
    if not entries:
        raise ValueError("Sitemap has no URLs")

    def inspect(item):
        url, xml_alternates = item
        path = urlsplit(url).path
        lang = "en" if path.startswith("/en/") else "vi"
        errors = []
        try:
            body, robots_header = get(base + path)
            page = PageSignals()
            page.feed(body.decode("utf-8"))
        except (URLError, UnicodeError, TimeoutError) as error:
            return [f"{url} · {error}"]

        if page.canonical != [url]:
            errors.append(f"expected one self-canonical, got {page.canonical}")
        if page.lang.lower().split("-")[0] != lang:
            errors.append(f"wrong HTML language: {page.lang or '(missing)'}")
        if excludes_index(page.robots) or (not preview and excludes_index([robots_header])):
            errors.append("sitemap page is marked noindex")
        if b"/cdn-cgi/l/email-protection" in body:
            errors.append("HTML contains Cloudflare email-protection link (/cdn-cgi/l/email-protection)")
        if not robot_parser.can_fetch("Googlebot", url):
            errors.append("sitemap page is disallowed in robots.txt")
        if page.alternates != xml_alternates:
            errors.append("HTML and sitemap hreflang differ")
        if xml_alternates and (
            xml_alternates.get(lang) != url
            or any(entries.get(alt) != xml_alternates for alt in xml_alternates.values())
        ):
            errors.append("hreflang target is missing or does not link back")
        if path in ("/", "/en/"):
            if len(page.home_cta) != 1:
                errors.append("expected one schedule CTA in homepage hero")
            else:
                target = urlsplit(urljoin(url, page.home_cta[0]))
                target_page = target._replace(fragment="").geturl()
                if not page.home_cta[0] or target_page not in entries:
                    errors.append(f"homepage schedule CTA points outside the public sitemap: {page.home_cta[0]}")
                elif target.fragment and (target_page != url or target.fragment not in page.ids):
                    errors.append(f"homepage schedule CTA has no live fragment: {page.home_cta[0]}")
        return [f"{url} · {error}" for error in errors]

    issues = []
    if canonical + "/sitemap.xml" not in (robot_parser.site_maps() or []):
        issues.append("robots.txt does not advertise the canonical sitemap")
    if not robot_parser.can_fetch("Googlebot", canonical + "/api/media/sample.jpg"):
        issues.append("robots.txt blocks public media endpoint (/api/media/)")
    with ThreadPoolExecutor(max_workers=6) as executor:
        for errors in executor.map(inspect, entries.items()):
            issues.extend(errors)

    # Verify /llms.txt only references live public URLs (prevents stale 404 entries)
    try:
        llms_body, _ = get(base + "/llms.txt")
        llms_text = llms_body.decode("utf-8", errors="replace")
        llms_urls = sorted({
            u.rstrip(".,;)") for u in re.findall(re.escape(canonical) + r"[^\s)\],>]*", llms_text)
        })
        for l_url in llms_urls:
            l_path = urlsplit(l_url).path or "/"
            try:
                get(base + l_path)
            except HTTPError as err:
                issues.append(f"/llms.txt references {l_url} · HTTP {err.code}")
            except (URLError, TimeoutError) as err:
                issues.append(f"/llms.txt references {l_url} · {err}")
    except (HTTPError, URLError, TimeoutError) as err:
        issues.append(f"/llms.txt check failed · {err}")

    # On production, non-trailing-slash variants of canonical directory URLs must redirect (301/308), not return 200
    if not preview:
        non_slash_targets = [
            urlsplit(u).path.rstrip("/")
            for u in entries
            if urlsplit(u).path not in ("/", "") and urlsplit(u).path.endswith("/")
        ]
        for ns_path in non_slash_targets:
            try:
                get(base + ns_path)
                issues.append(f"{canonical + ns_path} · returned HTTP 200 without trailing slash (expected 301/308)")
            except HTTPError as err:
                if err.code not in (301, 308):
                    issues.append(f"{canonical + ns_path} · returned HTTP {err.code} (expected 301/308)")
            except (URLError, TimeoutError) as err:
                issues.append(f"{canonical + ns_path} · {err}")

    return len(entries), issues


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("base", help="Origin to fetch, e.g. https://holarise.org or http://localhost:8788")
    parser.add_argument("--canonical", default="https://holarise.org")
    parser.add_argument("--preview", action="store_true", help="Allow the preview host's X-Robots-Tag header")
    args = parser.parse_args()
    try:
        count, issues = verify(args.base.rstrip("/"), args.canonical.rstrip("/"), args.preview)
    except (URLError, ValueError, ET.ParseError, TimeoutError) as error:
        print(f"SEO check failed: {error}")
        return 1

    for issue in issues:
        print(issue)
    print(f"Checked {count} sitemap URLs, found {len(issues)} issues.")
    return int(bool(issues))


if __name__ == "__main__":
    raise SystemExit(main())
