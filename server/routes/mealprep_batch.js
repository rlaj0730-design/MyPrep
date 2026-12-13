const express = require('express');
const crypto = require('node:crypto');
const db = require('../config/db');

const router = express.Router();

router.use((req, res, next) => {
  res.set('Cache-Control', 'private, no-store');

  const expected = process.env.APP_SERVER_SECRET;
  if (!expected) {
    return res.status(503).json({
      error: '서버 인증 설정이 필요해요.'
    });
  }

  const supplied = req.get('x-myprep-server-key') || '';
  const a = Buffer.from(expected);
  const b = Buffer.from(supplied);

  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({
      error: '인증이 필요해요.'
    });
  }

  const memberId = req.get('x-myprep-member-id');
  if (!memberId || !memberId.trim() || memberId.length > 50) {
    return res.status(401).json({
      error: '회원 인증 정보가 필요해요.'
    });
  }

  res.locals.memberId = memberId;
  next();
});

const recordColumns = `
  CAST(b.batch_id AS CHAR) AS batch_id,
  CAST(b.recipe_id AS CHAR) AS recipe_id,
  r.recipe_name,
  b.total_meals,
  b.eaten_meals,
  b.discarded_meals,
  b.remaining_meals,
  b.storage_location,
  DATE_FORMAT(b.cooked_on, '%Y-%m-%d') AS cooked_on
`;

router.get('/', async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT ${recordColumns}
       FROM mealprep_batch AS b
       JOIN recipe AS r ON r.recipe_id = b.recipe_id
       WHERE b.member_id = ?
       ORDER BY b.cooked_on DESC, b.batch_id DESC`,
      [res.locals.memberId]
    );

    return res.json(rows);
  } catch (error) {
    console.error('조리 기록 조회 실패:', error.code);
    return res.status(500).json({
      error: '조리 기록을 불러오지 못했어요.'
    });
  }
});

function validDate(value) {
  if (
    typeof value !== 'string' ||
    !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)
  ) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

router.post('/', async (req, res) => {
  const body = req.body || {};
  const recipeId =
    typeof body.recipe_id === 'string'
      ? body.recipe_id
      : Number.isSafeInteger(body.recipe_id)
        ? String(body.recipe_id)
        : '';

  if (
    !/^[1-9]\d{0,18}$/.test(recipeId) ||
    BigInt(recipeId) > 9223372036854775807n ||
    !Number.isInteger(body.total_meals) ||
    body.total_meals < 1 ||
    body.total_meals > 99 ||
    !['fridge', 'freezer'].includes(body.storage_location) ||
    !validDate(body.cooked_on)
  ) {
    return res.status(400).json({
      error: '레시피, 끼니 수(1~99), 보관 위치, 조리 날짜를 확인해 주세요.'
    });
  }

  // 인증된 프론트 서버가 전달한 프로필만 사용한다.
  let profile;
  try {
    profile = JSON.parse(
      decodeURIComponent(req.get('x-myprep-member-profile') || '')
    );
  } catch {
    return res.status(400).json({
      error: '회원 프로필을 확인할 수 없어요.'
    });
  }

  if (
    !profile ||
    typeof profile.name !== 'string' ||
    !profile.name.trim() ||
    profile.name.length > 50 ||
    (
      profile.email != null &&
      (
        typeof profile.email !== 'string' ||
        profile.email.length > 255
      )
    )
  ) {
    return res.status(400).json({
      error: '회원 프로필 형식이 올바르지 않아요.'
    });
  }

  const memberId = res.locals.memberId;
  let connection;

  try {
    connection = await db.getConnection();
    await connection.beginTransaction();

    const [recipes] = await connection.query(
      'SELECT recipe_id FROM recipe WHERE recipe_id = ?',
      [recipeId]
    );

    if (!recipes.length) {
      await connection.rollback();
      return res.status(404).json({
        error: '레시피를 찾을 수 없어요.'
      });
    }

    const [members] = await connection.query(
      'SELECT member_id FROM member WHERE member_id = ?',
      [memberId]
    );

    if (!members.length) {
      const nickname = '프렙_' + crypto
        .createHash('sha256')
        .update(memberId)
        .digest('hex')
        .slice(0, 20);

      await connection.query(
        `INSERT INTO member
         (member_id, password_hash, member_name, nickname, email, phone)
         VALUES (?, NULL, ?, ?, ?, NULL)`,
        [
          memberId,
          profile.name.trim(),
          nickname,
          profile.email || null
        ]
      );
    }

    await connection.query(
      `INSERT INTO mealprep_batch
       (member_id, recipe_id, total_meals, storage_location, cooked_on)
       VALUES (?, ?, ?, ?, ?)`,
      [
        memberId,
        recipeId,
        body.total_meals,
        body.storage_location,
        body.cooked_on
      ]
    );

    const [rows] = await connection.query(
      `SELECT ${recordColumns}
       FROM mealprep_batch AS b
       JOIN recipe AS r ON r.recipe_id = b.recipe_id
       WHERE b.batch_id = LAST_INSERT_ID()
         AND b.member_id = ?`,
      [memberId]
    );

    await connection.commit();
    return res.status(201).json(rows[0]);
  } catch (error) {
    if (connection) {
      await connection.rollback().catch(() => {});
    }

    console.error('조리 기록 저장 실패:', error.code);

    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        error: '회원 정보가 충돌했어요. 다시 시도해 주세요.'
      });
    }

    return res.status(500).json({
      error: '조리 기록을 저장하지 못했어요.'
    });
  } finally {
    if (connection) connection.release();
  }
});

module.exports = router;