// Run only with scripts/preview_rise.py on a fresh, loopback-only fixture.
// No external writes unless HR_TEST_DRIVE=1 and the preview has Drive credentials.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const base = 'http://127.0.0.1:' + Number(process.env.REVIEW_PORT || 8876);
const drive = process.env.HR_TEST_DRIVE === '1';
const file = await readFile(new URL('../assets/images/logo-mark.png', import.meta.url));
async function login(path, fields) {
  const response = await fetch(base+path, {
    method:'POST', redirect:'error', headers:{Origin:base,'Content-Type':'application/json'},
    body:JSON.stringify({...fields,password:'Demo-Hola-09'})
  });
  assert.equal(response.status,200,path);
  return response.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ');
}
const admin=await login('/api/auth/login',{email:'demo@example.org'});
const member=await login('/api/member/auth/login',{identifier:'minhanh@example.org'});
const storage=await fetch(base+'/api/admin/media',{headers:{Cookie:admin},redirect:'error'});
assert.equal(storage.status,200);
assert.equal((await storage.json()).driveConfigured,drive,'Unexpected storage. Upload stopped.');
const upload=async cookie=>fetch(base+'/api/member/albums/father/photos',{
  method:'POST',redirect:'error',headers:{Origin:base,Cookie:cookie,'Content-Type':'image/png'},body:file
});
assert.equal((await upload('')).status,401);
const res=await upload(member);
const result=await res.json();
assert.equal(res.status,201,result.code||'Upload failed');
assert.equal(result.storage,drive?'google_drive':'media_kv');
assert.equal(result.item.approvalStatus,'pending');
const link = new URL(result.item.url,base);
assert.equal(link.origin,base);
assert.ok(link.pathname.startsWith('/api/media/'));
link.searchParams.set('raw','1');
const read=cookie=>fetch(link,{redirect:'error',headers:{Cookie:cookie}});
const guest=await read('');
assert.ok([401,403,404].includes(guest.status),'Pending image visible to guest');
const original=await read(admin);
assert.equal(original.status,200);
assert.deepEqual(Buffer.from(await original.arrayBuffer()),file);
console.log(result.storage,'member upload, pending, guest blocked, admin original identical',file.length);
