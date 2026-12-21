import assert from "node:assert/strict";
import test from "node:test";
import { normalizePhotos, projectPhotos } from "../functions/_lib/rise-visuals.js";
import { mergeSiteVisuals } from "../functions/api/admin/visuals.js";

test("Rise overrides retain zero endpoints and leave legacy defaults alone", () => {
  const hero = {url:"/api/media/img-123.jpg", alt:"Ảnh thử", altEn:"Sample", x:0, y:100, mx:70, my:10};
  const previous = mergeSiteVisuals("{}");
  const merged = mergeSiteVisuals(JSON.stringify({rise:{hero, "home-m6-1":{url:""}}}));
  assert.deepEqual(merged, {...previous, rise:{hero}});
  assert.deepEqual(normalizePhotos({hero:{x:0,y:0}}),{hero:{url:"",alt:"",altEn:"",x:0,y:0}});
});

test("Reject malformed positions and off-site or ambiguous media URLs", () => {
  for (const url of ["//external.example/photo", "/api/media/../secret", "/api/media/x?y=1",
    "/assets/images/../../p.jpg", "/api/media/x%2Fy", '"/><img src=x>', "javascript:alert(1)"]) {
    assert.equal(normalizePhotos({hero:{url}}),null);
  }
  for (const value of [{mx:0}, {x:101,y:1}, {x:2.5,y:50}, {alt:[]}, {x:"50", y:90}]) {
    assert.equal(normalizePhotos({hero:value}),null);
  }
  assert.equal(normalizePhotos({constructor:{}}),null);
});

test("The edge projection escapes descriptions and prioritizes a local cover over a shared asset", () => {
  const handlers = {};
  const rewriter = {on(selector, handler){handlers[selector] = handler; return this;}};
  const alt = '</script><img src=x onerror="bad">';
  const photos = normalizePhotos({hero:{url:"/api/media/img-hi.jpg",alt}, "asset-music":{url:"/api/media/img-other.jpg"}});
  projectPhotos(rewriter,photos,false);
  let markup;
  handlers.head.element({append(text){markup=text;}});
  assert.equal(markup.match(/<\/script>/g).length,1);
  assert.deepEqual(JSON.parse(markup.slice(markup.indexOf(">")+1,markup.lastIndexOf("<"))),photos);
  const attrs = {src:"/assets/rise/img/music.webp","data-rise-photo":"hero"};
  handlers["main img[data-rise-photo]"].element({
    getAttribute:k=>attrs[k], setAttribute:(k,v)=>{attrs[k]=v;}, removeAttribute:k=>{delete attrs[k];}
  });
  assert.equal(attrs.src,photos.hero.url);
  assert.doesNotMatch(attrs.alt,/[<"]/);
});

test("English testimonial cards translate only the default role and preserve participant wording", async () => {
  const { renderPublicTestimonialsHtml } = await import("../functions/_lib/render.js");
  const entry = {
    id: "demo", author_name: "An", content: "Chúng mình đi bộ & trò chuyện.",
    author_role: "Thành viên tham dự"
  };
  const en = renderPublicTestimonialsHtml([entry], "en");
  assert.match(en, /<span>Participant<\/span>/);
  assert.match(en, /Chúng mình đi bộ &amp; trò chuyện\./);
  assert.match(renderPublicTestimonialsHtml([entry]), /<span>Thành viên tham dự<\/span>/);
  const custom = renderPublicTestimonialsHtml([{...entry, author_role: "Host <An>"}], "en");
  assert.match(custom, /Host &lt;An&gt;/);
});
