/* Hydrate only the event slots of the approved Step 9 markup, before motion starts. */
(() => {
  const one = (selector, root = document) => root.querySelector(selector);
  const english = () => document.documentElement.lang === "en";
  const local = (vi, en) => english() ? en : vi;
  const parts = (...values) => values.filter(Boolean).join(" · ");
  const when = event => parts(event.date, event.time);
  const destination = event => event.state === "open" ? "invite" : event.state;
  const preview = () => window.session9?.draft && window.session9.editId;
  let upcoming = [], past = [], failed = false;

  function select(id) {
    const all = [...upcoming, ...past];
    const item = id ? all.find(ev => ev.id === id) || all.find(ev => ev.slug === id) : upcoming[0];
    if (window.session9 && window.eventId !== item?.id) window.session9.booked = false;
    window.eventData = item || null;
    window.eventId = item?.id || "";
    return item;
  }

  async function load() {
    const id = window.eventId || new URLSearchParams(location.search).get("eventId");
    // A stalled calendar must not keep navigation and forms inert indefinitely.
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const memories = /^(en-)?(home|about|invite|after|journey|article|mother|music)$/.test(new URLSearchParams(location.search).get("view") || document.body?.dataset?.id || "");
      const response = await fetch("/api/programme?lang=" + local("vi", "en") + (memories ? "&memories=1" : ""), { cache: "no-store", signal: controller.signal });
      if (!response.ok) throw new Error("calendar");
      const data = await response.json();
      if (!Array.isArray(data.upcoming) || !Array.isArray(data.past)) throw new Error("calendar");
      ({ upcoming, past } = data);
      failed = false;
    } catch {
      failed = true;
      upcoming = [];
      past = [];
    } finally {
      clearTimeout(timeout);
    }
    select(id);
    const first = upcoming[0];
    window.demo = !first ? "empty" : upcoming.length > 1 ? "many"
      : first.state === "open" ? "one" : first.state === "sold" ? "full" : first.state;
  }

  function resolve(key) {
    const page = key.replace(/^en-/, "");
    const prefix = page === key ? "" : "en-";
    const schedule = prefix + (upcoming.length ? "upcoming" : "schedule");
    if (["schedule", "upcoming"].includes(page)) return schedule;
    if (page === "invite" && preview()) return key;
    const ev = window.eventData;
    if (["invite", "sold", "cancelled", "postponed", "after", "reserve"].includes(page)) {
      if (!ev) return schedule;
      return prefix + (page === "reserve" && ev.state === "open" ? page : destination(ev));
    }
    if (["ticket", "confirmed", "zalo", "calendar"].includes(page)) {
      if (!ev) return schedule;
      if (["postponed", "cancelled"].includes(ev.state)) return prefix + ev.state;
      if (!window.session9?.booked) return prefix + destination(ev);
      if ((page === "calendar" && !ev.icsStart) || (page === "zalo" && !ev.zaloGroupUrl)) return prefix + "ticket";
    }
    return key;
  }

  function write(el, value) {
    if (!el) return;
    const icon = one("svg", el);
    el.textContent = value || "";
    if (icon) el.prepend(icon);
  }

  function route(link, target, event) {
    if (!link) return;
    link.dataset.go = local("", "en-") + target;
    link.href = event?.href || "#" + link.dataset.go;
    if (event) link.dataset.programme = event.id;
  }

  function filter(key) {
    window.filterKey = key;
    document.querySelectorAll("[data-filter]").forEach(btn => {
      btn.setAttribute("aria-pressed", String(btn.dataset.filter === key));
    });
    let any = false;
    document.querySelectorAll(".next-event").forEach(el => {
      el.hidden = key !== "all" && key !== el.dataset.cat;
      if (!el.hidden) any = true;
    });
    one("[data-green]").hidden = any || key !== "green";
    one("[data-none]").hidden = any || key === "green";
  }

  const customCover = ev => ev.image && ev.image !== "/assets/images/activity-workshop.jpg";
  function cover(root, ev, index) {
    const image = one("img", root);
    if (!image) return;
    const caption = one("figcaption", root);
    const archive = () => {
      const photos = ["p2", "h1", "m8", "a12", "f2", "hill", "a17", "m6"];
      const source = window.asset?.(photos[index % photos.length]);
      if (source) image.src = source;
      image.alt = local("Tư liệu HolaRise", "HolaRise archive");
      write(caption, image.alt);
    };
    if (!customCover(ev)) return archive();
    image.addEventListener("error", archive, { once: true });
    image.src = ev.image;
    image.alt = ev.title;
    write(caption, ev.pillar);
  }

  function calendarList() {
    const templates = [...document.querySelectorAll(".next-event")];
    if (!templates.length) return;
    write(one("main .intro small"), local("Sắp tới", "Upcoming"));
    let usedGraphic = false, photoIndex = 0;
    for (const ev of upcoming) {
      const graphic = !usedGraphic && !customCover(ev) && ev.pillar === "HolaConnect";
      const tile = (graphic ? templates[0] : templates[1] || templates[0]).cloneNode(true);
      tile.dataset.cat = ev.pillar.toLowerCase().replace(/^hola/, "");
      if (graphic) usedGraphic = true;
      else cover(tile, ev, photoIndex++);
      write(one("small", tile), parts(when(ev), ev.state !== "open" && ev.label));
      write(one("h2", tile), ev.title);
      if (ev.state !== "open") write(one("a", tile), local("Xem thông tin", "See details"));
      route(one("a", tile), destination(ev), ev);
      templates[0].before(tile);
    }
    templates.forEach(el => el.remove());
    if (!one("[data-none]")) {
      const msg = document.createElement("p");
      msg.dataset.none = "";
      msg.textContent = local("Chưa có buổi nào phù hợp. Chọn Tất cả để xem các buổi khác.", "No matching events. Choose All to see other dates.");
      one(".filters").after(msg);
    }
    filter(window.filterKey || "all");
  }

  function calendarFile(ev) {
    const escape = str => String(str || "").replace(/[\\;,]/g, "\\$&").replace(/\r\n|\r|\n/g, "\\n");
    const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
    return [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//HolaRise//Events//EN", "BEGIN:VEVENT",
      "UID:" + escape(ev.id) + "@holarise.org", "DTSTAMP:" + stamp,
      "DTSTART:" + ev.icsStart, ev.icsEnd && "DTEND:" + ev.icsEnd,
      "SUMMARY:" + escape(ev.title), "LOCATION:" + escape(ev.location),
      "END:VEVENT", "END:VCALENDAR",
    ].filter(Boolean).join("\r\n") + "\r\n";
  }

  // The prototype intercepts anchors at document level. Native downloads and Zalo links must pass through.
  window.addEventListener("click", e => {
    const target = e.target.closest("[data-programme], [data-filter], [data-outbound]");
    if (!target) return;
    if (target.dataset.programme) select(target.dataset.programme);
    else {
      e.stopPropagation();
      if (target.dataset.filter) {
        filter(target.dataset.filter);
        // Replace this entry so Back restores the list without stepping through every filter.
        const url = new URL(location.href);
        if (window.filterKey === "all") url.searchParams.delete("filter");
        else url.searchParams.set("filter", window.filterKey);
        if (url.href !== location.href) history.replaceState(history.state, "", url);
        for (const link of document.querySelectorAll("[data-locale]")) link.href = window.riseLink(link.dataset.locale);
      }
    }
  }, true);

  function mount() {
    const page = (document.body.dataset.id || "").replace(/^en-/, "");
    const set = (selector, value) => write(one("main " + selector), value);
    if (page === "home") {
      const first = upcoming[0];
      if (!first) {
        if (one(".today")) one(".today").hidden = true;
        route(one("#primary"), "journey");
        return;
      }
      const many = upcoming.length > 1;
      const next = many ? "upcoming" : destination(first);
      const title = many ? local("Xem lịch hoạt động", "See events") : first.state === "open"
        ? local("Xem thư mời", "View invitation") : local("Xem thông tin", "View details");
      for (const link of [one("#primary"), one(".today a")]) {
        if (!link) continue;
        route(link, next, many ? null : first);
        write(one("span", link) || link, title);
      }
      set(".today small", parts(when(first), first.state === "open" ? first.location : first.label));
      set(".today h3", first.title);
      return;
    }
    if (page === "upcoming") return calendarList();
    if (page === "schedule" && failed) {
      set(".cal h2", local("Chưa tải được lịch", "Calendar unavailable"));
      set(".cal p", local("Kiểm tra kết nối rồi thử lại.", "Check your connection and try again."));
      // Reload the original URL, including the requested event and booking step.
      const contact = one(".cal .empty .go");
      if (contact) {
        const retry = document.createElement("button");
        retry.type = "button";
        retry.className = "go";
        retry.textContent = local("Thử tải lại", "Try again");
        retry.addEventListener("click", () => location.reload());
        contact.className = "textlink";
        contact.before(retry);
      }
    }
    const ev = window.eventData;
    if (page === "inbox") {
      const recipient = one("main select");
      const update = () => {
        const team = recipient.selectedIndex === 1;
        set(".intro small", team ? "HolaRise" : ev?.pillar || "HolaRise");
        set(".intro p", team || !ev ? local("Nhắn ban điều phối HolaRise.", "Contact the HolaRise team.") : parts(ev.title, ev.host));
      };
      if (recipient) {
        if (!ev) {
          recipient.options[0].disabled = true;
          recipient.selectedIndex = 1;
        }
        set("select option", ev?.host || "HolaRise");
        recipient.addEventListener("change", update);
        update();
      }
    }
    if (!ev || (page === "invite" && preview())) return;
    const rawLang = ev.language || local("Tiếng Việt", "Vietnamese");
    const showLang = english || !/^tiếng việt$/i.test(String(rawLang).trim());
    const language = showLang ? rawLang : "";
    const facts = [when(ev), ev.location, ev.fee, ev.host, language].filter(Boolean);
    const meeting = parts(...facts);
    if (["invite", "sold", "postponed", "cancelled", "reserve", "confirmed", "ticket", "after"].includes(page)) {
      set(".intro small", parts(ev.pillar, page === "reserve" ? local("Giữ chỗ", "Reserve") : ""));
      document.title = ev.title + " · HolaRise";
    }
    if (page === "invite") {
      set(".intro h1", ev.title);
      document.querySelectorAll(".facts>*").forEach((el, i) => write(el, [when(ev), ev.location, parts(ev.fee, language)][i]));
      set(".invitebody p", ev.summary);
      const greeting = /đón bạn|meet you|welcome you/i.test(ev.summary) ? ""
        : local(ev.host + " đón bạn tại điểm hẹn. ", ev.host + " will meet you there. ");
      set(".invitebody p + p", greeting + local(
        "Bạn có thể đến một mình, không cần giới thiệu trước nhóm.",
        "You can come on your own. No group introduction is needed."
      ));
    } else if (page === "reserve") {
      set(".intro h1", ev.title);
      set(".meeting", meeting);
    } else if (page === "confirmed" || page === "ticket") {
      const details = document.querySelectorAll("main dd");
      set(".intro p", details.length ? ev.title : parts(ev.title, meeting));
      details.forEach((el, i) => write(el, facts[i]));
      if (!ev.icsStart) one('.rows [data-go$="calendar"]')?.remove();
      if (!ev.zaloGroupUrl) one('.rows [data-go$="zalo"]')?.remove();
      document.querySelectorAll(".rows a small").forEach((el, i) => write(el, String(i + 1).padStart(2, "0")));
    } else if (page === "calendar" || page === "zalo") {
      set(".band p", parts(ev.title, when(ev), ev.location));
      const link = one(".band a.go");
      delete link.dataset.go;
      link.dataset.outbound = "";
      if (page === "calendar") {
        link.href = "data:text/calendar;charset=utf-8," + encodeURIComponent(calendarFile(ev));
        link.download = "HolaRise.ics";
        write(link, local("Lưu lịch", "Save the date"));
      } else {
        link.href = ev.zaloGroupUrl;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        write(link, local("Vào nhóm Zalo", "Join the Zalo group"));
      }
    } else if (page === "after") {
      // Event Voices fills the recap with this event's public album and guestbook.
      set(".copy h1", ev.title);
    } else if (["sold", "postponed", "cancelled"].includes(page)) {
      set(".intro h1", ev.title);
      set(".intro p", parts(ev.label, when(ev), ev.location));
    }
    if (page === "sold") cover(one("main"), ev, Math.max(0, upcoming.indexOf(ev) - 1));
  }

  window.programme = { load, select, resolve, mount, get past() { return past; }, get failed() { return failed; } };
})();
