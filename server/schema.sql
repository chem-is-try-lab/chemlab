PRAGMA foreign_keys=ON;
PRAGMA journal_mode=WAL;
PRAGMA busy_timeout=5000;
BEGIN;
CREATE TABLE students(
 id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
 must_change INTEGER NOT NULL DEFAULT 1 CHECK(must_change IN(0,1)),
 onboarding_step INTEGER NOT NULL DEFAULT 0 CHECK(onboarding_step BETWEEN 0 AND 3),
 class_id TEXT NOT NULL DEFAULT 'default',
 display_name TEXT NOT NULL CHECK(length(display_name) BETWEEN 1 AND 24),
 role TEXT NOT NULL DEFAULT 'student' CHECK(role IN('student','teacher')),
 free_items_claimed INTEGER NOT NULL DEFAULT 0 CHECK(free_items_claimed BETWEEN 0 AND 2),
 level INTEGER NOT NULL DEFAULT 1 CHECK(level BETWEEN 1 AND 50),
 exp INTEGER NOT NULL DEFAULT 0 CHECK(exp>=0),tokens INTEGER NOT NULL DEFAULT 0 CHECK(tokens>=0),
 avatar TEXT NOT NULL DEFAULT '{}' CHECK(json_type(avatar)='object'), avatar_rev INTEGER NOT NULL DEFAULT 0,
 assist_energy INTEGER NOT NULL DEFAULT 4 CHECK(assist_energy >= 0),
 assist_energy_updated_at INTEGER NOT NULL DEFAULT 0,
 teacher_challenge_at INTEGER NOT NULL DEFAULT 0,
 double_reward_charges INTEGER NOT NULL DEFAULT 0 CHECK(double_reward_charges >= 0),
 notifications_seen_at INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE UNIQUE INDEX teacher_only ON students(role) WHERE role='teacher';
CREATE TABLE sessions(
 digest TEXT PRIMARY KEY,student_id INTEGER NOT NULL REFERENCES students,expires INTEGER NOT NULL,csrf_hash TEXT NOT NULL
) STRICT;
CREATE TABLE catalog_items(
 item_id TEXT PRIMARY KEY,name TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN('starter','furniture','wear','theme','skill')),
 min_level INTEGER NOT NULL CHECK(min_level BETWEEN 1 AND 50),price INTEGER NOT NULL CHECK(price>=0),
 is_free INTEGER NOT NULL CHECK(is_free IN(0,1)), w INTEGER NOT NULL CHECK(w BETWEEN 1 AND 8),
 d INTEGER NOT NULL CHECK(d BETWEEN 1 AND 8),height_tier TEXT NOT NULL CHECK(height_tier IN('L','M','H')),
 slot TEXT,glb_url TEXT, CHECK((kind='starter' AND price=0 AND is_free=0) OR
 (kind!='starter' AND price>0))
) STRICT;
CREATE TABLE item_variants(
 variant_id TEXT PRIMARY KEY,item_id TEXT NOT NULL REFERENCES catalog_items,name TEXT NOT NULL,
 overrides TEXT NOT NULL CHECK(json_type(overrides)='object'), UNIQUE(item_id,variant_id)
) STRICT;
CREATE TABLE inventory(
 id INTEGER PRIMARY KEY,student_id INTEGER NOT NULL REFERENCES students,item_id TEXT NOT NULL,variant_id TEXT NOT NULL,
 source TEXT NOT NULL CHECK(source IN('seed','free','buy','gift')), acquired_at INTEGER NOT NULL,used_at INTEGER,
 FOREIGN KEY(item_id,variant_id) REFERENCES item_variants(item_id,variant_id)
) STRICT;
CREATE INDEX owned ON inventory(student_id,item_id,variant_id);
CREATE UNIQUE INDEX one_seed ON inventory(student_id,item_id) WHERE source='seed';
CREATE UNIQUE INDEX one_free_per_item ON inventory(student_id,item_id) WHERE source='free';
CREATE TRIGGER grant_check BEFORE INSERT ON inventory BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM catalog_items c WHERE c.item_id=NEW.item_id AND
 ((NEW.source='free' AND c.is_free=1) OR (NEW.source='seed' AND c.kind='starter') OR
 (NEW.source='buy' AND c.price>0) OR (NEW.source='gift' AND c.kind IN ('skill','furniture','wear'))))
 THEN RAISE(ABORT,'SOURCE') END;
 SELECT CASE WHEN NEW.source='free' AND (SELECT free_items_claimed FROM students WHERE id=NEW.student_id)>=2
 THEN RAISE(ABORT,'FREE_LIMIT') END;
END;
CREATE TRIGGER free_count AFTER INSERT ON inventory WHEN NEW.source='free' BEGIN
 UPDATE students SET free_items_claimed=free_items_claimed+1 WHERE id=NEW.student_id;
END;
CREATE TABLE lab_layouts(
 student_id INTEGER PRIMARY KEY REFERENCES students,revision INTEGER NOT NULL DEFAULT 0,
 theme_id INTEGER REFERENCES inventory, placements TEXT NOT NULL DEFAULT '[]' CHECK(json_type(placements)='array'),
 shell_style TEXT NOT NULL DEFAULT '{}' CHECK(json_type(shell_style)='object'), updated_at INTEGER NOT NULL
) STRICT;
CREATE TABLE visit_logs(
 id INTEGER PRIMARY KEY,visitor_id INTEGER NOT NULL REFERENCES students,host_id INTEGER NOT NULL REFERENCES students,
 visited_at INTEGER NOT NULL,liked INTEGER NOT NULL DEFAULT 0 CHECK(liked IN(0,1)),
 challenge_done INTEGER NOT NULL DEFAULT 0 CHECK(challenge_done IN(0,1)),CHECK(visitor_id!=host_id)
) STRICT;
CREATE INDEX guests ON visit_logs(host_id,visited_at DESC,id DESC);
CREATE TABLE questions_sample(
 qid TEXT NOT NULL,version INTEGER NOT NULL,unit TEXT NOT NULL,pool TEXT NOT NULL CHECK(pool IN('main','visit','basic','teacher')),
 payload TEXT NOT NULL CHECK(json_type(payload)='object'),PRIMARY KEY(qid,version)
) STRICT;
CREATE TABLE runs(
 id INTEGER PRIMARY KEY,student_id INTEGER NOT NULL REFERENCES students,qid TEXT NOT NULL,version INTEGER NOT NULL,
 visit_id INTEGER UNIQUE REFERENCES visit_logs,phase TEXT NOT NULL CHECK(phase IN('main','concept','extension','visit','done')),
 trials INTEGER NOT NULL DEFAULT 0 CHECK(trials>=0),rev INTEGER NOT NULL DEFAULT 0,started_at INTEGER NOT NULL,solved_at INTEGER,
 FOREIGN KEY(qid,version) REFERENCES questions_sample
) STRICT;
CREATE UNIQUE INDEX once_main ON runs(student_id,qid) WHERE visit_id IS NULL;
CREATE UNIQUE INDEX active_main ON runs(student_id) WHERE visit_id IS NULL AND phase!='done';
CREATE TABLE question_attempts(
 run_id INTEGER NOT NULL REFERENCES runs,seq INTEGER NOT NULL,stage TEXT NOT NULL CHECK(stage IN('main','concept','extension','visit')),
 trial INTEGER NOT NULL, response TEXT NOT NULL,correct INTEGER CHECK(correct IN(0,1)),hits INTEGER,total INTEGER,
 created_at INTEGER NOT NULL,PRIMARY KEY(run_id,seq)
) STRICT;
CREATE UNIQUE INDEX one_extension ON question_attempts(run_id) WHERE stage='extension';
CREATE TABLE daily_logs(
 student_id INTEGER NOT NULL REFERENCES students,day TEXT NOT NULL,checked_at INTEGER,streak INTEGER NOT NULL DEFAULT 0,
 sim_count INTEGER NOT NULL DEFAULT 0 CHECK(sim_count BETWEEN 0 AND 3),last_sim INTEGER,
 visit_count INTEGER NOT NULL DEFAULT 0 CHECK(visit_count BETWEEN 0 AND 3),
 basic_count INTEGER NOT NULL DEFAULT 0,
 classmate_visits INTEGER NOT NULL DEFAULT 0,
 teacher_visited INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(student_id,day)
) STRICT;
CREATE TABLE simulations(
 id INTEGER PRIMARY KEY,student_id INTEGER NOT NULL REFERENCES students,inv_id INTEGER NOT NULL REFERENCES inventory,
 task TEXT NOT NULL CHECK(json_valid(task)),expires INTEGER NOT NULL,consumed_at INTEGER,passed INTEGER CHECK(passed IN(0,1))
) STRICT;
CREATE TABLE special_quests(
 id INTEGER PRIMARY KEY,teacher_id INTEGER NOT NULL REFERENCES students,title TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN('solve','streak','visit','accuracy')),unit TEXT,
 target INTEGER NOT NULL CHECK(target>0),min_n INTEGER NOT NULL DEFAULT 1 CHECK(min_n>0),
 starts INTEGER NOT NULL,ends INTEGER NOT NULL,claim_until INTEGER NOT NULL,reward INTEGER NOT NULL CHECK(reward BETWEEN 1 AND 100),
 CHECK(starts<ends AND ends<=claim_until),CHECK(kind!='accuracy' OR (unit IS NOT NULL AND target<=100))
) STRICT;
CREATE TABLE quest_progress(
 quest_id INTEGER NOT NULL REFERENCES special_quests,student_id INTEGER NOT NULL REFERENCES students,
 value INTEGER NOT NULL DEFAULT 0,denominator INTEGER NOT NULL DEFAULT 0,claimed_at INTEGER,PRIMARY KEY(quest_id,student_id)
) STRICT;
CREATE TABLE ledger(
 student_id INTEGER NOT NULL REFERENCES students,event TEXT NOT NULL,dt INTEGER NOT NULL,dx INTEGER NOT NULL,
 created_at INTEGER NOT NULL,PRIMARY KEY(student_id,event)
) STRICT;
CREATE TABLE receipts(
 student_id INTEGER NOT NULL REFERENCES students,key TEXT NOT NULL,request_hash TEXT NOT NULL,result TEXT NOT NULL CHECK(json_valid(result)),
 PRIMARY KEY(student_id,key)
) STRICT;
CREATE TABLE student_materials(
 student_id INTEGER NOT NULL REFERENCES students,
 material_id TEXT NOT NULL,
 qty INTEGER NOT NULL DEFAULT 0 CHECK(qty>=0),
 PRIMARY KEY(student_id,material_id)
) STRICT;
CREATE TABLE student_apparatus(
 id INTEGER PRIMARY KEY,
 student_id INTEGER NOT NULL REFERENCES students,
 item_id TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'clean' CHECK(state IN('clean','in_use','dirty','washing')),
 bench_exp_id INTEGER,
 wash_started_at INTEGER,
 wash_ready_at INTEGER,
 inv_id INTEGER
) STRICT;
CREATE INDEX stu_app_idx ON student_apparatus(student_id,item_id,state);
CREATE TABLE bench_experiments(
 id INTEGER PRIMARY KEY,
 student_id INTEGER NOT NULL REFERENCES students,
 bench_inv_id INTEGER NOT NULL REFERENCES inventory,
 exp_id TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'running' CHECK(status IN('running','collected')),
 started_at INTEGER NOT NULL,
 ready_at INTEGER NOT NULL,
 collected_at INTEGER,
 assist_count INTEGER NOT NULL DEFAULT 0,
 slot_idx INTEGER NOT NULL DEFAULT 0,
 base_mol INTEGER NOT NULL,
 base_exp INTEGER NOT NULL
) STRICT;
CREATE INDEX bench_exp_active ON bench_experiments(student_id,status);
CREATE TABLE experiment_assists(
 id INTEGER PRIMARY KEY,
 bench_exp_id INTEGER NOT NULL REFERENCES bench_experiments,
 host_id INTEGER NOT NULL REFERENCES students,
 visitor_id INTEGER NOT NULL REFERENCES students,
 visit_id INTEGER REFERENCES visit_logs,
 qid TEXT NOT NULL,
 version INTEGER NOT NULL,
 is_teacher_host INTEGER NOT NULL DEFAULT 0,
 difficulty TEXT DEFAULT 'Basic',
 apparatus TEXT DEFAULT 'beaker',
 phase TEXT NOT NULL DEFAULT 'main' CHECK(phase IN('main','extension','done')),
 trials INTEGER NOT NULL DEFAULT 0,
 rev INTEGER NOT NULL DEFAULT 0,
 visitor_mol INTEGER NOT NULL DEFAULT 0,
 visitor_exp INTEGER NOT NULL DEFAULT 0,
 ext_mol INTEGER NOT NULL DEFAULT 0,
 started_at INTEGER NOT NULL,
 solved_at INTEGER,
 UNIQUE(bench_exp_id,visitor_id)
) STRICT;
CREATE TABLE basic_practice_runs(
 id INTEGER PRIMARY KEY,
 student_id INTEGER NOT NULL REFERENCES students,
 day TEXT NOT NULL,
 qid TEXT NOT NULL,
 version INTEGER NOT NULL,
 trials INTEGER NOT NULL DEFAULT 0,
 solved INTEGER NOT NULL DEFAULT 0,
 exp_awarded INTEGER NOT NULL DEFAULT 0,
 created_at INTEGER NOT NULL,
 solved_at INTEGER
) STRICT;
CREATE INDEX basic_prac_day ON basic_practice_runs(student_id,day);
CREATE TABLE lab_challenges(
 id INTEGER PRIMARY KEY,
 sender_id INTEGER NOT NULL REFERENCES students,
 recipient_id INTEGER NOT NULL REFERENCES students,
 visit_id INTEGER REFERENCES visit_logs,
 day TEXT NOT NULL,
 qid TEXT NOT NULL,
 version INTEGER NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN('pending','completed')),
 phase TEXT NOT NULL DEFAULT 'main' CHECK(phase IN('main','extension','done')),
 trials INTEGER NOT NULL DEFAULT 0,
 rev INTEGER NOT NULL DEFAULT 0,
 coins_awarded INTEGER NOT NULL DEFAULT 0,
 exp_awarded INTEGER NOT NULL DEFAULT 0,
 ext_coins INTEGER NOT NULL DEFAULT 0,
 created_at INTEGER NOT NULL,
 completed_at INTEGER,
 UNIQUE(sender_id,recipient_id,day),
 CHECK(sender_id!=recipient_id)
) STRICT;
CREATE INDEX lab_chal_recip ON lab_challenges(recipient_id,status,id DESC);
CREATE TABLE lab_notes(
 id INTEGER PRIMARY KEY,
 host_id INTEGER NOT NULL REFERENCES students,
 author_id INTEGER NOT NULL REFERENCES students,
 class_id TEXT NOT NULL DEFAULT 'default',
 body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 120),
 is_read INTEGER NOT NULL DEFAULT 0 CHECK(is_read IN(0,1)),
 created_at INTEGER NOT NULL,
 deleted_at INTEGER
) STRICT;
CREATE INDEX lab_notes_host_idx ON lab_notes(host_id,deleted_at,id DESC);
CREATE TABLE answered_questions(
 id INTEGER PRIMARY KEY,
 student_id INTEGER NOT NULL REFERENCES students,
 qid TEXT NOT NULL,
 source_kind TEXT NOT NULL,
 topic TEXT NOT NULL DEFAULT 'General',
 difficulty TEXT NOT NULL DEFAULT 'Basic',
 apparatus TEXT,
 trials INTEGER NOT NULL DEFAULT 1,
 first_try INTEGER NOT NULL DEFAULT 1,
 ext_correct INTEGER,
 xp_awarded INTEGER NOT NULL DEFAULT 0,
 tokens_awarded INTEGER NOT NULL DEFAULT 0,
 answered_at INTEGER NOT NULL
) STRICT;
CREATE INDEX ans_q_student_topic_idx ON answered_questions(student_id,topic,answered_at DESC);
CREATE TABLE password_reset_requests(
 id INTEGER PRIMARY KEY,
 student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
 username TEXT NOT NULL,
 class_id TEXT NOT NULL DEFAULT 'default',
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN('pending','resolved')),
 created_at INTEGER NOT NULL,
 resolved_at INTEGER,
 resolved_by INTEGER REFERENCES students(id) ON DELETE SET NULL
) STRICT;
CREATE INDEX prr_class_status_idx ON password_reset_requests(class_id,status,created_at DESC);
CREATE TABLE lab_presence(
 lab_owner_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
 visitor_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
 x REAL NOT NULL DEFAULT 0,
 z REAL NOT NULL DEFAULT 0,
 yaw REAL NOT NULL DEFAULT 0,
 updated_at INTEGER NOT NULL,
 PRIMARY KEY(lab_owner_id,visitor_id)
) STRICT;
CREATE INDEX lab_presence_owner_idx ON lab_presence(lab_owner_id,updated_at DESC);
CREATE TABLE student_animal_skins(
 student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
 skin_id TEXT NOT NULL,
 acquired_at INTEGER NOT NULL,
 source TEXT NOT NULL DEFAULT 'starter' CHECK(source IN('starter','shop','gift')),
 royal_unlocked INTEGER NOT NULL DEFAULT 0,
 royal_unlocked_at INTEGER,
 PRIMARY KEY(student_id,skin_id)
) STRICT;
CREATE TABLE teacher_board_messages(
 id INTEGER PRIMARY KEY,
 class_id TEXT NOT NULL DEFAULT 'default',
 author_id INTEGER REFERENCES students(id) ON DELETE SET NULL,
 author_name TEXT NOT NULL,
 author_role TEXT NOT NULL DEFAULT 'student' CHECK(author_role IN('student','teacher','system')),
 kind TEXT NOT NULL DEFAULT 'chat' CHECK(kind IN('chat','award','notice')),
 body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 200),
 pinned INTEGER NOT NULL DEFAULT 0 CHECK(pinned IN(0,1)),
 created_at INTEGER NOT NULL,
 deleted_at INTEGER
) STRICT;
CREATE INDEX tbm_class_idx ON teacher_board_messages(class_id,deleted_at,pinned DESC,id DESC);
CREATE TABLE daily_assist_awards(
 id INTEGER PRIMARY KEY,
 day TEXT NOT NULL,
 student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
 assist_count INTEGER NOT NULL DEFAULT 0,
 visit_count INTEGER NOT NULL DEFAULT 0,
 claimed_at INTEGER,
 reward_json TEXT,
 UNIQUE(day,student_id)
) STRICT;
CREATE INDEX daa_day_idx ON daily_assist_awards(day);
CREATE TABLE pending_bonus_gifts(
 id INTEGER PRIMARY KEY,
 student_id INTEGER NOT NULL REFERENCES students,
 source_assist_id INTEGER,
 title TEXT NOT NULL,
 reward_type TEXT NOT NULL CHECK(reward_type IN('coins','skill')),
 reward_item_id TEXT,
 reward_amount INTEGER NOT NULL DEFAULT 0,
 reward_label TEXT NOT NULL,
 message TEXT NOT NULL,
 created_at INTEGER NOT NULL,
 claimed_at INTEGER
) STRICT;
CREATE INDEX pbg_stu_idx ON pending_bonus_gifts(student_id, claimed_at);
COMMIT;
