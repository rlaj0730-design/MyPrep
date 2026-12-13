const express = require('express');
const crypto = require('node:crypto');
const db = require('../config/db');
const router = express.Router();

function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

function id(value) {
  const text = typeof value === 'string' ? value
    : Number.isSafeInteger(value) ? String(value) : '';
  if (!/^[1-9]\d{0,18}$/.test(text) || BigInt(text) > 9223372036854775807n) {
    fail(400, '게시글 또는 댓글 번호를 확인해 주세요.');
  }
  return text;
}

function text(value, limit, label) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > limit ||
      Buffer.byteLength(value.trim(), 'utf8') > 65535) {
    fail(400, `${label} 내용을 확인해 주세요.`);
  }
  return value.trim();
}

const photoPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const categories = ['밀프렙 후기', '레시피 공유', '보관 팁', '자유게시판'];

router.use((req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  const expected = process.env.APP_SERVER_SECRET;
  if (!expected) return res.status(503).json({ error: '서버 인증 설정이 필요해요.' });
  const a = Buffer.from(expected);
  const b = Buffer.from(req.get('x-myprep-server-key') || '');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ error: '인증이 필요해요.' });
  }
  const memberId = req.get('x-myprep-member-id') || null;
  if (memberId !== null && (!memberId.trim() || memberId.length > 50)) {
    return res.status(400).json({ error: '회원 정보 형식이 올바르지 않아요.' });
  }
  res.locals.memberId = memberId;
  next();
});

router.get('/', async (req, res) => {
  const memberId = res.locals.memberId;
  try {
    const [[posts], [comments], [likes]] = await Promise.all([
      db.query(`
        SELECT CAST(p.post_id AS CHAR) AS post_id,
          CAST(p.recipe_id AS CHAR) AS recipe_id,
          p.category, p.title, p.content,
          COALESCE(NULLIF(m.nickname, ''), m.member_name) AS author,
          p.view_count,
          DATE_FORMAT(p.created_at, '%Y-%m-%dT%H:%i:%s') AS created_at,
          IF(p.member_id = ?, 1, 0) AS mine,
          (SELECT CONCAT('mysql-', a.attachment_id)
           FROM community_attachment a WHERE a.post_id = p.post_id
           ORDER BY a.sort_order, a.attachment_id LIMIT 1) AS photo_id
        FROM community p JOIN member m ON m.member_id = p.member_id
        ORDER BY p.created_at DESC, p.post_id DESC`, [memberId]),
      db.query(`
        SELECT CAST(c.comment_id AS CHAR) AS comment_id,
          CAST(c.post_id AS CHAR) AS post_id, c.content,
          COALESCE(NULLIF(m.nickname, ''), m.member_name) AS author,
          DATE_FORMAT(c.created_at, '%Y-%m-%dT%H:%i:%s') AS created_at,
          IF(c.member_id = ?, 1, 0) AS mine
        FROM community_comment c
        JOIN member m ON m.member_id = c.member_id
        JOIN community p ON p.post_id = c.post_id
        ORDER BY c.created_at, c.comment_id`, [memberId]),
      db.query(`
        SELECT CAST(l.post_id AS CHAR) AS post_id, COUNT(*) AS count,
          MAX(IF(l.member_id = ?, 1, 0)) AS mine
        FROM community_like l JOIN community p ON p.post_id = l.post_id
        GROUP BY l.post_id`, [memberId])
    ]);
    return res.json({ posts, comments, likes: likes.map(row => ({
      post_id: row.post_id, count: Number(row.count), mine: Number(row.mine)
    })) });
  } catch (error) {
    console.error('커뮤니티 조회 실패:', error.code);
    return res.status(500).json({ error: '커뮤니티 정보를 불러오지 못했어요.' });
  }
});

// 사진 파일 자체는 기존 업로드 저장소에 두고 MySQL에는 연결 정보만 저장한다.
// 실제 사진 응답은 프론트 서버에서 처리한다.
router.get('/attachment/:attachmentId', async (req, res) => {
  try {
    const attachmentId = id(req.params.attachmentId);
    const [rows] = await db.query(`
      SELECT a.file_url FROM community_attachment a
      JOIN community p ON p.post_id = a.post_id
      WHERE a.attachment_id = ?`, [attachmentId]);
    if (!rows.length) fail(404, '사진을 찾을 수 없어요.');
    const prefix = 'myprep-upload:';
    const url = rows[0].file_url;
    if (typeof url !== 'string' || !url.startsWith(prefix) ||
        !photoPattern.test(url.slice(prefix.length))) {
      fail(404, '사진 연결 정보를 확인할 수 없어요.');
    }
    return res.json({ photo_id: url.slice(prefix.length) });
  } catch (error) {
    if (!error.status) console.error('사진 연결 조회 실패:', error.code);
    return res.status(error.status || 500).json({
      error: error.status ? error.message : '사진을 불러오지 못했어요.'
    });
  }
});

async function ensureMember(connection, req, memberId) {
  const [rows] = await connection.query(
    'SELECT member_id FROM member WHERE member_id = ?', [memberId]);
  if (rows.length) return;
  let profile;
  try {
    profile = JSON.parse(decodeURIComponent(req.get('x-myprep-member-profile') || ''));
  } catch { fail(400, '회원 프로필을 확인할 수 없어요.'); }
  if (!profile || typeof profile.name !== 'string' || !profile.name.trim() ||
      profile.name.length > 50 || (profile.email != null &&
      (typeof profile.email !== 'string' || profile.email.length > 255))) {
    fail(400, '회원 프로필 형식이 올바르지 않아요.');
  }
  const nickname = '프렙_' + crypto.createHash('sha256').update(memberId).digest('hex').slice(0, 20);
  try {
    await connection.query(`INSERT INTO member
      (member_id, password_hash, member_name, nickname, email, phone)
      VALUES (?, NULL, ?, ?, ?, NULL)`,
      [memberId, profile.name.trim(), nickname, profile.email || null]);
  } catch (error) {
    if (error.code !== 'ER_DUP_ENTRY') throw error;
    // 동시 요청이 같은 회원을 먼저 생성한 경우만 계속한다.
    const [current] = await connection.query(
      'SELECT member_id FROM member WHERE member_id = ? FOR UPDATE', [memberId]);
    if (!current.length) fail(409, '회원 정보가 충돌했어요.');
  }
}

async function syncPhoto(connection, postId, value, req) {
  const [existing] = await connection.query(`
    SELECT CAST(attachment_id AS CHAR) AS attachment_id
    FROM community_attachment WHERE post_id = ?
    ORDER BY sort_order, attachment_id FOR UPDATE`, [postId]);
  if (value === undefined) return;
  if (typeof value === 'string' && existing.some(row => value === `mysql-${row.attachment_id}`)) {
    return;
  }
  if (value !== null) {
    if (typeof value !== 'string' || !photoPattern.test(value)) {
      fail(400, '사진 연결 정보를 확인해 주세요.');
    }
    // 프론트가 D1 업로드 소유자를 확인한 사진만 새로 연결한다.
    if (req.get('x-myprep-verified-photo-id') !== value) {
      fail(400, '사진 소유자 확인이 필요해요.');
    }
  }
  await connection.query('DELETE FROM community_attachment WHERE post_id = ?', [postId]);
  if (value !== null) {
    await connection.query(`INSERT INTO community_attachment
      (post_id, file_url, file_name, sort_order) VALUES (?, ?, ?, 0)`,
      [postId, `myprep-upload:${value}`, value]);
  }
}

router.post('/', async (req, res) => {
  let connection;
  try {
    const body = req.body;
    const allowed = ['post', 'post_edit', 'post_delete', 'comment',
      'comment_edit', 'comment_delete', 'like', 'view'];
    if (!body || typeof body !== 'object' || Array.isArray(body) || !allowed.includes(body.action)) {
      fail(400, '지원하지 않는 요청이에요.');
    }
    const memberId = res.locals.memberId;
    const action = body.action;
    if (action !== 'view' && !memberId) fail(401, '로그인이 필요해요.');
    let title, content, category;
    if (action === 'post' || action === 'post_edit') {
      title = text(body.title, 200, '제목');
      content = text(body.content, 10000, '본문');
      category = body.category === '후기' ? '밀프렙 후기'
        : body.category === '정보' ? '보관 팁' : body.category;
      if (!categories.includes(category)) fail(400, '게시판 분류를 확인해 주세요.');
    }
    if (action === 'comment' || action === 'comment_edit') {
      content = text(body.content, 2000, '댓글');
    }
    if (action === 'like' && typeof body.liked !== 'boolean') {
      fail(400, '공감 상태를 확인해 주세요.');
    }
    connection = await db.getConnection();
    await connection.beginTransaction();
    let postId, commentId, parent;
    if (action === 'comment_edit' || action === 'comment_delete') {
      commentId = id(body.comment_id);
      const [rows] = await connection.query(
        'SELECT CAST(post_id AS CHAR) AS post_id FROM community_comment WHERE comment_id = ?',
        [commentId]);
      if (!rows.length) fail(404, '댓글을 찾을 수 없어요.');
      postId = rows[0].post_id;
    } else if (action !== 'post') {
      postId = id(body.post_id);
    }
    // 관련 작업 모두 부모 게시글을 먼저 잠가 삭제와의 충돌을 막는다.
    if (action !== 'post') {
      const [rows] = await connection.query(
        'SELECT post_id, member_id FROM community WHERE post_id = ? FOR UPDATE', [postId]);
      if (!rows.length) fail(404, '게시글을 찾을 수 없어요.');
      parent = rows[0];
    }
    if (action === 'post_edit' || action === 'post_delete') {
      if (parent.member_id !== memberId) fail(403, '본인이 작성한 글만 변경할 수 있어요.');
    }
    if (action === 'post' || action === 'comment' || (action === 'like' && body.liked)) {
      await ensureMember(connection, req, memberId);
    }
    if (action === 'post') {
      await connection.query(`INSERT INTO community
        (member_id, recipe_id, category, title, content) VALUES (?, NULL, ?, ?, ?)`,
        [memberId, category, title, content]);
      const [rows] = await connection.query('SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id');
      postId = rows[0].id;
      await syncPhoto(connection, postId, body.photo_id, req);
    } else if (action === 'post_edit') {
      await connection.query(`UPDATE community
        SET category = ?, title = ?, content = ?, updated_at = CURRENT_TIMESTAMP
        WHERE post_id = ? AND member_id = ?`, [category, title, content, postId, memberId]);
      await syncPhoto(connection, postId, body.photo_id, req);
    } else if (action === 'post_delete') {
      await connection.query('DELETE FROM community_comment WHERE post_id = ?', [postId]);
      await connection.query('DELETE FROM community_like WHERE post_id = ?', [postId]);
      await connection.query('DELETE FROM community_attachment WHERE post_id = ?', [postId]);
      await connection.query('DELETE FROM community WHERE post_id = ? AND member_id = ?', [postId, memberId]);
    } else if (action === 'comment') {
      await connection.query('INSERT INTO community_comment (post_id, member_id, content) VALUES (?, ?, ?)',
        [postId, memberId, content]);
    } else if (action === 'comment_edit' || action === 'comment_delete') {
      const [rows] = await connection.query(`SELECT member_id FROM community_comment
        WHERE comment_id = ? AND post_id = ? FOR UPDATE`, [commentId, postId]);
      if (!rows.length) fail(404, '댓글을 찾을 수 없어요.');
      if (rows[0].member_id !== memberId) fail(403, '본인이 작성한 댓글만 변경할 수 있어요.');
      if (action === 'comment_edit') {
        await connection.query('UPDATE community_comment SET content = ? WHERE comment_id = ? AND member_id = ?',
          [content, commentId, memberId]);
      } else {
        await connection.query('DELETE FROM community_comment WHERE comment_id = ? AND member_id = ?',
          [commentId, memberId]);
      }
    } else if (action === 'like') {
      if (body.liked) {
        await connection.query(`INSERT INTO community_like (post_id, member_id) VALUES (?, ?)
          ON DUPLICATE KEY UPDATE liked_at = liked_at`, [postId, memberId]);
      } else {
        await connection.query('DELETE FROM community_like WHERE post_id = ? AND member_id = ?', [postId, memberId]);
      }
    } else if (action === 'view') {
      await connection.query(`UPDATE community SET view_count =
        CASE WHEN view_count < 2147483647 THEN view_count + 1 ELSE view_count END
        WHERE post_id = ?`, [postId]);
    }
    await connection.commit();
    return res.json({ success: true, post_id: String(postId) });
  } catch (error) {
    if (connection) await connection.rollback().catch(() => {});
    if (!error.status) console.error('커뮤니티 저장 실패:', error.code);
    const retry = ['ER_LOCK_DEADLOCK', 'ER_LOCK_WAIT_TIMEOUT', 'ER_DUP_ENTRY'].includes(error.code);
    return res.status(error.status || (retry ? 409 : 500)).json({
      error: error.status ? error.message
        : retry ? '다른 요청과 충돌했어요. 목록을 확인한 뒤 다시 시도해 주세요.'
        : '커뮤니티 요청을 처리하지 못했어요.'
    });
  } finally {
    if (connection) connection.release();
  }
});

// 계정의 공개 표시 이름. 자동 생성 닉네임은 사용자가 정한 이름으로 취급하지 않는다.
router.get('/profile', async (req, res) => {
  const memberId = res.locals.memberId;
  if (!memberId) return res.status(401).json({ error: '로그인이 필요해요.' });
  try {
    const [rows] = await db.query('SELECT nickname FROM member WHERE member_id = ?', [memberId]);
    const generated = '프렙_' + crypto.createHash('sha256').update(memberId).digest('hex').slice(0, 20);
    const nickname = rows[0]?.nickname;
    return res.json({ name: typeof nickname === 'string' && nickname.trim() && nickname !== generated
      ? nickname : null });
  } catch (error) {
    console.error('프로필 조회 실패:', error.code);
    return res.status(500).json({ error: '프로필 이름을 불러오지 못했어요.' });
  }
});

router.post('/profile', async (req, res) => {
  const memberId = res.locals.memberId;
  if (!memberId) return res.status(401).json({ error: '로그인이 필요해요.' });
  let connection;
  try {
    const name = text(req.body?.name, 20, '이름');
    connection = await db.getConnection();
    await connection.beginTransaction();
    await ensureMember(connection, req, memberId);
    await connection.query('SELECT member_id FROM member WHERE member_id = ? FOR UPDATE', [memberId]);
    await connection.query('UPDATE member SET nickname = ? WHERE member_id = ?', [name, memberId]);
    await connection.commit();
    return res.json({ ok: true, name });
  } catch (error) {
    if (connection) await connection.rollback().catch(() => {});
    if (!error.status) console.error('프로필 저장 실패:', error.code);
    return res.status(error.status || (error.code === 'ER_DUP_ENTRY' ? 409 : 500)).json({
      error: error.status ? error.message : error.code === 'ER_DUP_ENTRY'
        ? '이미 사용 중인 이름이에요. 다른 이름을 입력해 주세요.'
        : '프로필 이름을 저장하지 못했어요.'
    });
  } finally {
    if (connection) connection.release();
  }
});

module.exports = router;
