"""Run from the repo root after build. No writes to production, dist or existing local databases."""
import datetime, os, shutil, sqlite3, subprocess, sys, tempfile
from pathlib import Path
wrangler=sys.argv[1] if len(sys.argv)>1 else 'wrangler'
root=Path(tempfile.mkdtemp(prefix="hr10-pages-"))
public=root/'www'
state=root/'db'
shutil.copytree('dist-rise' if os.getenv('RISE','1')=='1' else 'dist',public)
if os.getenv("RISE", "1") == "1":
 (public / "thu").mkdir()
 shutil.copyfile("scripts/rise_review.html", public / "thu/index.html")
for name in ['functions','data']:shutil.copytree(name,root/name)
shutil.copyfile('wrangler.toml',root/'wrangler.toml')

os.environ["WRANGLER_SEND_METRICS"]="false"
subprocess.run([wrangler,'d1','execute','holarise-db','--local','--persist-to',state,'--command','SELECT 1'],check=True)
sys.path.insert(0, str(Path("scripts").resolve()))
from fresh_d1 import initialize
db=sqlite3.connect(':memory:')
initialize(db)
db.execute("DELETE FROM settings WHERE key LIKE '%webhook%' OR key LIKE '%email%'")
db.execute("UPDATE events SET status='draft'")
for i,(slug,title,en,cap,ext,reason) in enumerate([
 ('thu-da-cau','Đá cầu sau giờ học','After-class shuttlecock',40,0,''),
 ('thu-cho-cuoi','Một chỗ cuối','One last spot',3,2,''),
 ('thu-du-cho','Trò chuyện cuối tuần','Weekend conversations',5,5,''),
 ('thu-hoan','Một chiều đi bộ','Afternoon walk',0,0,'postponed'),
 ('thu-huy','Gặp nhau bên tiếng đàn','Acoustic gathering',0,0,'cancelled'),
 ('thu-dong','Đọc sách cùng nhau','Reading together',0,0,'closed'),
 ('thu-da-qua','Buổi gặp đã qua','Previous gathering',0,0,'past')]):
 date=(datetime.date.today()+datetime.timedelta(days=21+i)).isoformat() if reason!='past' else '2025-01-02'
 db.execute("""INSERT INTO events(id,type,filters_json,date,date_display,time,location,fee,seats,title,title_en,summary,summary_en,image,image_alt,seat_capacity,external_booked,rsvp_closed,closure_reason,sort_order,created_at,updated_at)
 VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'),datetime('now'))""",(slug,'HolaConnect','["holaconnect"]',date,'/'.join(reversed(date.split('-'))),'17:00–18:00','FPT · Hòa Lạc','0 đồng','',title+' · Bản thử',en+' · Demo','Dữ liệu thử. An đón bạn ở cổng chính và cùng bạn đi bộ đến sân.' if not i else 'Tình huống thử nghiệm lịch hoạt động.', 'Sample event. An will meet you at the gate.' if not i else 'Sample event for testing the schedule.','/assets/images/activity-workshop.jpg','HolaRise',cap,ext,int(reason in ('postponed','cancelled','closed')),reason if reason in ('postponed','cancelled') else '',i))
db.executescript("""INSERT INTO members(id,member_code,name,password_hash,password_salt,created_at,updated_at)
VALUES ('local-demo','HR-TEST-01','An','','',datetime('now'),datetime('now'));
INSERT INTO member_capabilities(id,member_id,capability,scope_type,scope_id,status,consent_accepted_at,created_at,updated_at)
VALUES('test-host','local-demo','event.companion','event','thu-da-cau','active',datetime('now'),datetime('now'),datetime('now'));
""")
import hashlib
salt=os.urandom(16)
pw=hashlib.pbkdf2_hmac('sha256',b'Demo-Hola-09',salt,100000).hex()
db.execute("UPDATE members SET email=?,password_hash=?,password_salt=? WHERE id='local-demo'",('minhanh@example.org',pw,salt.hex()))
db.execute("INSERT INTO admin_users(id,email,name,role,password_hash,password_salt,is_active,created_at) VALUES('test-admin','demo@example.org','An','super_admin',?,?,1,datetime('now'))",(pw,salt.hex()))
for i in range(2):
 db.execute("INSERT INTO registrations(id,event_id,source,full_name,phone,created_at,updated_at) VALUES(?,'thu-da-cau','event_modal',?,?,datetime('now'),datetime('now'))",(str(i),'Khách mẫu '+str(i+1),'090000000'+str(i+1)))
for name,label in [('father','Cuộc đời của Cha'),('hill','Một chiều trên Núi Luốt'),('music','Đêm nhạc mộc')]:
 db.execute("INSERT INTO media_albums(id,slug,title,created_at,updated_at) VALUES(?,?,?,datetime('now'),datetime('now'))",(name,'local-'+name,label))
db.execute("INSERT INTO member_album_grants(member_id,album_id,created_at) VALUES('local-demo','father',datetime('now'))")
if os.getenv('REVIEW_VOICES') == '1':
 # Fictional reflections are confined to this disposable database.
 for i,slug in enumerate(['thu-ghim','thu-bo-ghim']):
  db.execute("""INSERT INTO events(id,type,filters_json,date,date_display,time,location,fee,seats,title,title_en,sort_order,created_at,updated_at)
      SELECT ?,type,filters_json,date,date_display,time,location,fee,seats,title,title_en,?,created_at,updated_at
      FROM events WHERE id='thu-da-qua'""",(slug,100+i))
 for slug,pin,content in [
   ('thu-da-qua',1,'Ghim trong hai buổi đầu.'),
   ('thu-da-qua',0,'Bài chỉ có ở trang sự kiện.'),
   ('thu-ghim',1,'Ghim từ buổi thứ ba.'),
   ('thu-bo-ghim',0,'Bài duy nhất đã bỏ ghim.'),
 ]:
  db.execute("""INSERT INTO community_testimonials(id,activity_slug,author_name,content,is_featured_home,status,created_at,updated_at)
     VALUES (?,?, 'Khách · Mẫu',?,?,'approved',datetime('now'),datetime('now'))""",(slug+str(pin),slug,content,pin))
 db.execute("UPDATE events SET status='published',title_en='A father’s life' WHERE id='holaheart-cuoc-doi-cua-cha-2026-11-29'")
 for i,(name,content) in enumerate([
   ('An', 'Mình đến một mình. Bạn ngồi cạnh kéo ghế ra, rồi hai đứa cùng lật xem cuốn ảnh trên bàn. Mãi đến lúc ra về mình mới nhớ là cả hai còn chưa hỏi tên nhau.'),
   ('Lam', 'My favourite moment was when the whole table started singing. Thanks for bringing the guitar.'),
   ('Minh', 'Trên đường về mình gọi cho ba. Ba hỏi hôm nay ăn gì, rồi hai cha con cứ thế kể chuyện đến lúc mình về tới cửa.'),
   ('Linh', 'Cảm ơn bạn đã đợi mình ở cổng.'),
   ('Hà', 'Bản nháp riêng chưa duyệt.'),
 ]):
  stamp=f'2026-11-29T14:{25-i:02d}:00Z'
  db.execute("""INSERT INTO members(id,member_code,name,password_hash,password_salt,created_at,updated_at)
     VALUES (?,?,?,'','',?,?)""",(f'sample-{i}',f'DEMO-{i}',name+' · Mẫu',stamp,stamp))
  db.execute("""INSERT INTO activity_reflections(id,activity_slug,member_id,content,status,created_at,updated_at)
     VALUES (?,'cuoc-doi-cua-cha',?,?,?,?,?)""",(f'sample-{i}',f'sample-{i}',content,'approved' if i<4 else 'pending',stamp,stamp))
if os.getenv('REVIEW_DIARY') == '1':
 # Match the public archive routes without contacting any live service.
 import json
 for topic in json.loads(Path("data/workshops.json").read_text())['pastTopics']:
  if topic.get('albumView'):
   db.execute("""UPDATE events SET status='published',title_en=?,summary_en=? WHERE id=?""",
              (topic.get("titleEn",""),topic.get("summaryEn",""),topic["id"]))
db.commit()
target=next(state.rglob('?'*64+'.sqlite'))
with sqlite3.connect(target) as local:
 if local.execute("SELECT count(*) FROM sqlite_master WHERE name='events'").fetchone()[0]:
  raise RuntimeError("Expected an empty local database")
 db.backup(local)
print(root,flush=True)
os.chdir(root)
os.execvp(wrangler,[wrangler,'pages','dev',str(public),'--ip','127.0.0.1','--port',os.getenv('REVIEW_PORT','8810'),'--inspector-port',str(int(os.getenv('REVIEW_PORT','8810'))+1000),'--binding','SOLE_ADMIN_PREFIX=demo','--persist-to',str(state)])
