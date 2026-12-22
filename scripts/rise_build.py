"""Compile the approved templates independently of the default Pages build."""
import html
import json
import re
import shutil
from pathlib import Path

ROUTES = {
    "home": "/", "about": "/gioi-thieu/", "schedule": "/lich-hoat-dong/",
    "journey": "/hanh-trinh/", "partner": "/tham-gia/", "policy": "/chinh-sach/",
    "bio": "/bio/", "offline": "/offline/", "not-found": "/404.html",
    "staff": "/admin/", "media": "/media/",
    "en-home": "/en/", "en-about": "/en/about/", "en-schedule": "/en/schedule/",
    "en-journey": "/en/journey/", "en-partner": "/en/join/", "en-bio": "/en/bio/",
    "en-privacy": "/en/privacy/",
}
SCRIPTS = ["config", "programme", "actions", "bindings", "surface", "hola-hub", "event-voices", "router"]


def english_place_names(text, *, json_ld=False):
    """Preserve local spelling in English HTML and structured data."""
    for place in ("Hòa Lạc", "Tân Xã", "Núi Luốt", "Thạch Thất", "Thuý Lai", "Hà Nội", "Xuân Mai", "Mây Lang Thang"):
        if place in text:
            escaped = json.dumps(place)[1:-1] if json_ld else place.encode("ascii", "xmlcharrefreplace").decode()
            text = text.replace(place, escaped)
    return text


def offline_assets(version):
    return ["/offline/", "/site.webmanifest", f"/assets/js/photo-gestures.js?v={version}",
            *[f"/assets/rise/{name}?v={version}" for name in ["styles.css", *[s+".js" for s in SCRIPTS]]],
            "/assets/images/logo-dark.svg", "/assets/images/logo-light.svg"]


def policy_blocks(source, en):
    """Project the same reviewed copy into the two existing Rise layouts."""
    blocks = re.findall(r'<div class="privacy-prose-block">\s*<h2>(.*?)</h2>(.*?)</div>', source, re.S)
    callout = re.search(r'<div class="privacy-callout">\s*<h3>(.*?)</h3>(.*?)</div>', source, re.S)
    if len(blocks) != 4 or not callout:
        raise ValueError("Incomplete community policy")
    parts = []
    for i, (title, content) in enumerate(blocks):
        lines = re.findall(r'<(?:li|p)>(.*?)</(?:li|p)>', content, re.S)
        if not lines:
            raise ValueError("Empty policy section " + title)
        if en or i == 3:
            body = "".join(f"<p>{line}</p>" for line in lines)
            parts.append(f"<details><summary>{title}</summary>{body}</details>")
        else:
            body = "".join(f"<li>{line}</li>" for line in lines)
            parts.append(f"<h3>{title}</h3><ul>{body}</ul>")
    fixed = "" if en else '<div class="legal">' + "".join(parts[:3]) + '</div>'
    questions = "".join(parts if en else parts[3:])
    return (fixed + '<div class="qa">' + questions + '</div>'
            + f'<div class="legal"><h3>{callout[1]}</h3>{callout[2]}</div>')


def journal_template(folder, name, en, **fields):
    """Keep the labels shared by the index and its standalone stories."""
    fields.update(
        TITLE="Journey" if en else "Hành trình",
        STORIES="Our stories" if en else "Chuyện chúng mình",
        MEETINGS="Past events" if en else "Sự kiện đã qua",
        STORY_ID="stories" if en else "cau-chuyen",
        ALBUM_ID="photo-archive" if en else "thu-vien-anh",
        BACK="/en/journey/#stories" if en else "/hanh-trinh/#cau-chuyen",
        MORE="More stories" if en else "Đọc tiếp",
        SHARE="Share" if en else "Chia sẻ",
    )
    return re.sub(r"\{\{([A-Z_]+)\}\}", lambda m: fields[m[1]], (folder / name).read_text())


def journey_timeline(archive, archives, en):
    """Ship actual timeline cards. Only the legacy inline album controls are inert."""
    source = dict(re.findall(r'<details class="moment" data-event="([^"]+)"[^>]*>([\s\S]*?)</details>', archive))
    cards = []
    for event_id, meta in archives.items():
        key = meta["key"]
        if not all(re.fullmatch(r"[a-zA-Z0-9_-]+", value) for value in (event_id, key)):
            raise ValueError("Invalid archive key")
        row = source[key]
        copy = re.search(r'<span class="moment-copy"><small>(.*?)</small><strong>(.*?)</strong><span>(.*?)</span>', row, re.S)
        when, _, where = re.split(r"(\s+·\s+)", copy[1], maxsplit=1)
        pillar = re.split(r"\s+·\s+", copy[3], maxsplit=1)[0]
        day = re.fullmatch(r"(\d{2})\.(\d{2})\.(\d{4})", when)
        iso = "-".join(reversed(day.groups())) if day else ""
        stamp = f'<time datetime="{iso}">{when}</time>' if iso else when
        href = html.escape(meta["hrefEn" if en else "href"])
        title = html.escape(html.unescape(copy[2]))
        find = "Find your photo" if en else "Tìm ảnh của bạn"
        view = "View event" if en else "Xem lại buổi gặp"
        cover_key = Path(meta["photos"][0]).stem
        cover = next((i for i in re.findall(r'<img [^>]+>', row.split("</summary>")[0])
                      if f'src="@{cover_key}@"' in i), None)
        cover = cover or re.search(r'<img [^>]+>', row)[0]
        card = (
            f'<!-- RISE-CARD:{event_id}:{key}:{iso} -->'
            f'<div class="moment jr-print" data-event="{key}" data-gathering="{event_id}">'
            f'<a class="ev-entry" data-event="{key}" href="{href}">'
            f'<span class="stack">{cover}</span><span class="moment-copy">'
            f'<small>{stamp}<b class="jr-separator" aria-hidden="true">·</b>{pillar}</small>'
            f'<strong>{title}</strong><span>{where}</span><span class="jr-open">{view}</span></span></a>'
            f'<button class="jr-find" type="button" aria-haspopup="dialog" aria-label="{find} · {title}">{find}</button>'
            '</div><!-- /RISE-CARD -->'
        )
        cards.append((iso, card))
    ordered = "".join(card for _, card in sorted(cards, key=lambda pair: pair[0], reverse=True))
    return ('<div class="archive journey-track"><!-- CMS:RISE_TIMELINE:START -->' + ordered +
            '<!-- CMS:RISE_TIMELINE:END --></div><template id="jr-storage">' + archive + '</template>')


def render(root, dist, version, render_article_body, image_attrs):
    folder = root / "templates/rise"
    views = json.loads((folder / "views.json").read_text())
    for key in ("policy", "en-privacy"):
        source = (dist / ROUTES[key].strip("/") / "index.html").read_text()
        views[key][2] = views[key][2].replace("{{POLICY_BLOCKS}}", policy_blocks(source, key == "en-privacy"))
    site = json.loads((root / "data/site.json").read_text())
    for key, copy in (("faq", site), ("en-faq", site["en"])):
        questions = "".join(
            f'<details><summary>{html.escape(row["question"])}</summary><p>{html.escape(row["answer"])}</p></details>'
            for row in copy["faqs"]
        )
        views[key][2] = views[key][2].replace("{{FAQ_BLOCKS}}", questions)
    shell = json.loads((folder / "shell.json").read_text())
    assets = dist / "assets/rise"
    shutil.copytree(root / "assets/rise", assets, ignore=shutil.ignore_patterns("rise-*.ttf"))
    # Reuse the event page encoder only when the visitor makes a postcard.
    shutil.copyfile(root / "functions/_lib/qr.js", assets / "qr.js")
    with (assets / "styles.css").open("a") as bundle:
        for part in ("hero-friends", "footer", "mobile-glass", "touch", "event-voices", "journal", "journey-timeline"):
            bundle.write("\n" + (root / f"assets/css/{part}.css").read_text())
    images = {p.stem: f"/assets/rise/img/{p.name}" for p in sorted((assets / "img").iterdir())}
    images["logo"] = "/assets/images/logo-dark.svg"
    # Resolve curated photos from the actual public album, never from calendar position.
    archives = {}
    for event in json.loads((root / "data/workshops.json").read_text())["pastTopics"]:
        page = event.get("albumView")
        if not page:
            continue
        album = views[page][2]
        keys = re.findall(r'<button data-photo[^>]*><img src="@(\w+)@"', album)
        highlights = event.get("albumHighlights", [])
        if not keys or not set(highlights).issubset(keys):
            raise ValueError(f"Missing public album photos for {page}")
        keys = list(dict.fromkeys(highlights + keys))
        archives[event["id"]] = dict(
            href=event["href"], hrefEn=event.get("hrefEn", ""), albumView=page,
            date=event["date"], dateEn=event.get("dateEn", ""), location=event.get("location", ""),
            locationEn=event.get("locationEn", ""), pillar=event.get("type", event["title"].split(" · ")[-1]).split(" · ")[0],
            diary=event.get("diary") or event.get("homeStory") or {},
            photos=[images[k] for k in keys], key=re.search(r'data-event="([^"]+)"', album)[1],
            shortTitle=event.get("shortTitle", ""), shortTitleEn=event.get("shortTitleEn", ""))
    instagram = re.fullmatch(r"https://(?:www\.)?instagram\.com/([A-Za-z0-9._]+)/?", site["contact"].get("instagram", ""))
    config = dict(routes=ROUTES, images=images, version=version, archives=archives,
                  instagram="@" + instagram[1] if instagram else "",
                  modes={key: view[3] for key, view in views.items()})
    news = {story["slug"]: story for story in json.loads((root / "data/news.json").read_text())}
    config["reflectionAlbums"] = {
        story["slug"]: story["reflectionAlbum"]
        for story in news.values()
        if story.get("reflectionAlbum")
    }
    config["modes"].update({"article": "", "en-article": ""})
    (assets / "config.js").write_text("window.rise=" + json.dumps(config, ensure_ascii=False) + ";\n")

    def markup(text):
        text = re.sub(r"@(\w+)@", lambda m: images[m[1]], text)
        return re.sub(r'<img\b(?=[^>]*\balt="")(?![^>]*aria-hidden)', '<img aria-hidden="true"', text)

    # Assign separate positions to repeated photos without coupling VI/EN to
    # translated text. Keep the same key if unrelated images are inserted.
    slots = {}
    def visual_markup(key, content):
        page = key.removeprefix("en-")
        if key not in views or views[key][3] == "ops":
            return content
        page = {"privacy": "policy", "join": "login"}.get(page, page)
        # Single-photo translations can use a different archive photo by default.
        # Editing that position must still update both languages.
        pattern = r'<img\b[^>]*\bsrc="@(\w+)@"[^>]*>'
        original = re.findall(pattern, views.get(page, views[key])[2])
        single = original[0] if len(original) == 1 and len(re.findall(pattern, content)) == 1 else None
        counts = {}
        def mark(match):
            tag, asset = match[0], match[1]
            if asset not in images or asset == "logo":
                return tag
            counts[asset] = counts.get(asset, 0) + 1
            slot = "hero" if 'id="heroimg"' in tag else f"{page}-{single or asset}-{counts[asset]}"
            if 'class="extra"' not in tag:
                alt = re.search(r'\balt="([^"]*)"', tag)
                if slot not in slots:
                    title = views.get(page, views[key])[1]
                    slots[slot] = dict(key=slot, group=title, fallback=images[asset],
                                       label="Ảnh bìa trang chủ" if slot=="hero" else
                                       (html.unescape(alt[1]) if alt and alt[1] and not key.startswith("en-") else "Ảnh nội dung"))
                return tag[:-1] + f' data-rise-photo="{slot}">'
            return tag
        return re.sub(pattern, mark, content)

    for lang in ("vi", "en"):
        key = "en-journey" if lang == "en" else "journey"
        archive = views[key][2]
        mast = re.search(r'<div class="mast">.*?(<a [^>]*data-go="[^"]*upload".*?</a>)</div>', archive, re.S)
        if not mast:
            raise ValueError("Missing archive upload link")
        views[key][2] = journal_template(folder, "journey.html", lang == "en",
                                         ARCHIVE=journey_timeline(archive.replace(mast[0], ""), archives, lang=="en"),
                                         UPLOAD=mast[1],
                                         FEED="<!-- JOURNAL_FEED -->")
        entries = {}
        for key, (_, title, content, mode) in views.items():
            if key.startswith("en-") != (lang == "en"):
                continue
            content = content.replace("@LAYOUT@", shell["sections"]["en-" if lang == "en" else ""])
            entries[key] = [title, markup(visual_markup(key, content))]
        (assets / f"{lang}.json").write_text(json.dumps(entries, ensure_ascii=False))

    # Dynamically selected fallback covers, form asides and repeated photos.
    for name, url in images.items():
        if name != "logo":
            slots["asset-"+name] = dict(key="asset-"+name, group="Ảnh dùng chung", label="Ảnh " + name, fallback=url)
    (assets / "visuals.js").write_text("window.riseVisualSlots=" + json.dumps(list(slots.values()), ensure_ascii=False) + ";\n")

    # Reuse the original local directory on both language routes.
    directories = {}
    clubs = json.loads((root / "data/local-clubs.json").read_text())
    for locale, filename in (("vi", "base.html"), ("en", "base_en.html")):
        base = (root / "templates" / filename).read_text()
        presets = re.search(r'<datalist id="holarise-org-presets">(.*?)</datalist>', base, re.S)[1]
        names = re.findall(r'<option value="([^"]+)"', presets.split("<!-- Đại học &")[0])
        names = [html.unescape(name) for name in names] + clubs[locale]
        options = "".join(f'<option value="{html.escape(name, quote=True)}"></option>' for name in dict.fromkeys(names))
        directories[locale] = '<datalist id="local-organisations">' + options + '</datalist>'

    # The standalone admin and media shells have no public footer of their own.
    public_home = (dist / "index.html").read_text()
    for path in [*dist.rglob("*.html"), *dist.glob("_templates/*.tpl")]:
        rel = "/" + path.relative_to(dist).as_posix().removesuffix("index.html")
        en = rel.startswith(("/en/", "/_templates/en-"))
        lang = "en" if en else "vi"
        key = next((k for k, url in ROUTES.items() if rel == url), None)
        if not key:
            if rel.endswith("news-detail-shell.tpl"):
                key = ("en-" if en else "") + "article"
            elif rel.startswith(("/su-kien/", "/en/events/", "/_templates/")):
                key = ("en-" if en else "") + "invite"
            elif rel.startswith(("/hanh-trinh/", "/en/journey/")):
                # Static stories use their own authored content, even without an event.
                key = ("en-" if en else "") + "article"
            else:
                continue
        if key.endswith("article"):
            mode = ""
            shell_page = rel.endswith("news-detail-shell.tpl")
            content = journal_template(folder, "journey_article.html", en,
                                        RELATED="__SSR_RELATED_NEWS__" if shell_page else "")
            if not shell_page:
                story = news[rel.strip("/").split("/")[-1]]
                suffix = "En" if en else ""
                article = {
                    "KIND": "community" if story.get("categorySlug") == "chuyen-chung-minh" else "legacy",
                    "TITLE": html.escape(story["title"+suffix]),
                    "DATE": html.escape(story["date"]),
                    "DATE_DISPLAY": html.escape(story["dateDisplay"+suffix]),
                    "AUTHOR": html.escape(story["author"+suffix]),
                    "LOCATION": html.escape(story.get("location"+suffix, "")),
                    "IMAGE_ATTRS": image_attrs(story["image"], "(min-width: 1080px) 1080px, 100vw"),
                    "IMAGE_ALT": html.escape(story["imageAlt"+suffix]),
                    "EXCERPT": html.escape(story["excerpt"+suffix]),
                    "BODY": render_article_body(story["content"+suffix]),
                }
                content = content.replace("    __SSR_ARTICLE_VIDEO_HTML__\n", "")
                content = re.sub(r"__SSR_ARTICLE_([A-Z_]+?)__", lambda m: article[m[1]], content)
        else:
            _, _, content, mode = views[key]
        content = content.replace("@LAYOUT@", shell["sections"]["en-" if en else ""])
        content = visual_markup(key, content)
        # Event data is only rendered after resolving the slug against the current calendar.
        if key.endswith("invite"):
            content = ""
        original = path.read_text()
        # Keep one source of truth for the complete, role-aware editing tools.
        # They load only when requested, separate from the fast Rise workspace.
        if key in ("staff", "media"):
            target = path.parent / "manage" / "index.html"
            target.parent.mkdir(exist_ok=True)
            tools = original.replace("</head>", f'<link rel="stylesheet" href="/assets/rise/manage.css?v={version}"></head>')
            back = '<a class="ops-return" href="/admin/?view=admin">Điều phối</a>'
            if key == "staff":
                tools = tools.replace('<script src="/assets/js/admin.js', f'<script defer src="/assets/rise/visuals.js?v={version}"></script>\n  <script src="/assets/js/admin.js')
                for group in ("mobile-topbar-right", "admin-topbar-actions"):
                    tag = f'<div class="{group}">'
                    tools = tools.replace(tag, tag + back)
                tools = tools.replace('href="/media/"', 'href="/media/manage/"')
            else:
                tools = tools.replace('href="/admin/"', 'href="/admin/manage/"')
                tag = '<div class="media-topbar-actions">'
                tools = tools.replace(tag, tag + '<a class="ops-return" href="/media/">Kho ảnh</a>')
            target.write_text(tools)
        head, attrs, old = re.split(r"<body\b([^>]*)>", original, maxsplit=1, flags=re.I)
        # Keep the CMS page type with its source, independent of the visible Rise layout.
        page_type = re.search(r'\bclass="([^"]+)"', attrs)
        source_class = f' class="{page_type[1]}"' if page_type else ""
        old = old.rsplit("</body>", 1)[0]
        head = re.sub(r'<link\b[^>]*(?:stylesheet|preload|fonts\.google)[^>]*>|<style\b.*?</style>|<script(?! type="application/ld\+json").*?</script>', "", head, flags=re.S | re.I)
        lite_boot = '<script>(function(){var d=document.documentElement,n=window.navigator||{},c=n.connection||{},m=window.matchMedia;if((m&&m("(display-mode: standalone)").matches)||n.standalone===true)d.classList.add("is-standalone");var lowMem=typeof n.deviceMemory==="number"&&n.deviceMemory<=4;var coarse=m&&m("(pointer: coarse)").matches;var lowCpu=typeof n.hardwareConcurrency==="number"&&(n.hardwareConcurrency<=2||(coarse&&n.hardwareConcurrency<=4));var saveData=Boolean(c.saveData||/2g/i.test(c.effectiveType||""));if(lowMem||lowCpu||saveData)d.dataset.motion="lite";})();</script>\n'
        files = lite_boot + f'<link rel="stylesheet" href="/assets/rise/styles.css?v={version}">\n'
        if key in ("journey", "en-journey"):
            files += f'<link rel="modulepreload" href="/assets/js/journey-timeline.js?v={version}">\n'
        if key in ("home", "en-home"):
            hero = re.search(r'<img id="heroimg"[^>]* src="([^"]+)"', content)
            if hero:
                files += markup(f'<link rel="preload" as="image" href="{hero[1]}" fetchpriority="high">') + "\n"
                content = content.replace('<img id="heroimg"', '<img id="heroimg" fetchpriority="high"', 1)
        files += f'<script defer src="/assets/js/photo-gestures.js?v={version}"></script>\n'
        files += "\n".join(f'<script defer src="/assets/rise/{name}.js?v={version}"></script>' for name in SCRIPTS)
        head = head.replace("</head>", files + "\n</head>")
        body_class = {"home": "home", "partner": "partnerview"}.get(mode, "inside")
        main_class = "inner " + mode if body_class == "inside" else ""
        body = f'<body class="a {body_class}" data-id="{key}" data-tt="empty">'
        body += shell["engHeader" if en else "header"]
        body += f'<main class="{main_class}">{content}</main>'
        # Reuse the localized public footer, keeping the Rise dialog and view handlers.
        match = re.search(r'<footer class="site-footer">.*?</footer>', public_home if key in ('staff', 'media') else old, re.S)
        if match:
            footer = match[0]
            footer = footer.replace("data-open-feedback-modal", 'data-info="feedback"')
            footer = footer.replace("data-pwa-install hidden", 'data-info="install"')
            footer = footer.replace("data-footer-partner", 'data-go="en-partner"' if en else 'data-go="partner"')
            body += footer
        body += shell["extras"].replace("Lên đầu trang", "Back to top").replace("Đóng", "Close") if en else shell["extras"]
        body += shell["partnerForm"][lang].replace('maxlength="150"', 'maxlength="150" list="local-organisations"')
        body += directories[lang]
        address = site["contact"]["email"]
        email_pattern = re.compile(
            rf'(?<!<!--email_off-->)(<a\b[^>]*href="mailto:{re.escape(address)}"[^>]*>.*?</a>)(?!<!--/email_off-->)',
            re.I | re.S,
        )
        body = email_pattern.sub(r"<!--email_off-->\1<!--/email_off-->", body)
        old = email_pattern.sub(r"<!--email_off-->\1<!--/email_off-->", old)
        # Below-fold photos keep the approved composition without delaying the hero.
        body = re.sub(r'<img(?![^>]*(?:loading=|fetchpriority="high"|id="heroimg"|brand-part))', '<img loading="lazy"', body)
        if en:
            body = body.replace("Tiếng Việt", "Vietnamese")
            body = english_place_names(body)
        # Relocate the one NEWS_LIST marker pair into the visible page. No duplicate
        # request or static copy of the list remains after an editor unpublishes a story.
        if key in ("journey", "en-journey"):
            feed = re.search(r"<!-- CMS:NEWS_LIST:START -->.*?<!-- CMS:NEWS_LIST:END -->", old, re.S)
            if not feed or "<!-- JOURNAL_FEED -->" not in body:
                raise ValueError("Missing journal CMS slot")
            body = body.replace("<!-- JOURNAL_FEED -->", feed[0])
            old = re.sub(r'(?m)^[ \t]*<div class="grid-editorial-stories" data-stagger-group>\s*</div>', "", old.replace(feed[0], ""))
        # Keep the remaining CMS slots inert so Pages SSR can still populate them.
        path.write_text(head + markup(body) + '\n<template id="cms-source"' + source_class + '>' + old + '</template>\n</body></html>\n')
