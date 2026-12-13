const express = require("express");
const { timingSafeEqual, createHash } = require("node:crypto");
const db = require("../config/db");

const router = express.Router();

router.use((req, res, next) => {
  const secret = process.env.APP_SERVER_SECRET;

  if (!secret) {
    return res.status(503).json({
      error: "앱 서버 연결 설정이 필요해요.",
    });
  }

  const supplied = Buffer.from(req.get("x-myprep-server-key") || "");
  const expected = Buffer.from(secret);

  if (
    supplied.length !== expected.length ||
    !timingSafeEqual(supplied, expected)
  ) {
    return res.status(401).json({ error: "인증이 필요해요." });
  }

  const memberId = req.get("x-myprep-member-id");

  if (!memberId || memberId.length > 50) {
    return res.status(401).json({ error: "회원 정보를 확인해 주세요." });
  }

  res.locals.memberId = memberId;
  next();
});

router.get("/", async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT
          r.recipe_id,
          r.recipe_name,
          r.total_time_min,
          r.cuisine,
          r.description,
          f.favorited_at
       FROM favorite AS f
       JOIN recipe AS r ON r.recipe_id = f.recipe_id
       WHERE f.member_id = ?
       ORDER BY f.favorited_at DESC, f.favorite_id DESC`,
      [res.locals.memberId],
    );

    res.set("Cache-Control", "no-store");
    res.json(rows);
  } catch (error) {
    console.error("favorite read failed", error.code);
    res.status(500).json({ error: "찜 목록을 불러오지 못했어요." });
  }
});

router.put("/:recipeId", async (req, res) => {
  const { recipeId } = req.params;
  const memberId = res.locals.memberId;

  if (!/^[1-9]\d{0,18}$/.test(recipeId)) {
    return res.status(400).json({ error: "레시피 ID를 확인해 주세요." });
  }

  let profile;

  try {
    profile = JSON.parse(
      decodeURIComponent(req.get("x-myprep-member-profile") || ""),
    );
  } catch {
    return res.status(400).json({ error: "회원 정보를 확인해 주세요." });
  }

  if (
    typeof profile !== "object" ||
    profile === null ||
    typeof profile.name !== "string" ||
    (profile.email !== null && typeof profile.email !== "string")
  ) {
    return res.status(400).json({ error: "회원 정보를 확인해 주세요." });
  }

  const name = profile.name.trim();
  const email = profile.email?.trim() || null;

  if (
    !name ||
    Array.from(name).length > 50 ||
    (email !== null && Array.from(email).length > 255)
  ) {
    return res.status(400).json({ error: "회원 정보를 확인해 주세요." });
  }

  try {
    const [recipes] = await db.execute(
      "SELECT recipe_id FROM recipe WHERE recipe_id = CAST(? AS UNSIGNED)",
      [recipeId],
    );

    if (recipes.length === 0) {
      return res.status(404).json({ error: "레시피를 찾을 수 없어요." });
    }

    const [members] = await db.execute(
      "SELECT member_id FROM member WHERE member_id = ?",
      [memberId],
    );

    if (members.length === 0) {
      const nickname =
        "프렙_" +
        createHash("sha256").update(memberId).digest("hex").slice(0, 20);

      try {
        await db.execute(
          `INSERT INTO member
              (member_id, member_name, nickname, email, password_hash, phone)
           VALUES (?, ?, ?, ?, NULL, NULL)`,
          [memberId, name, nickname, email],
        );
      } catch (error) {
        if (error.code !== "ER_DUP_ENTRY") throw error;

        const [existing] = await db.execute(
          "SELECT member_id FROM member WHERE member_id = ?",
          [memberId],
        );

        if (existing.length === 0) {
          return res.status(409).json({
            error: "기존 회원 정보와 겹쳐 계정 연결을 확인해야 해요.",
          });
        }
      }
    }

    try {
      await db.execute(
        `INSERT INTO favorite (member_id, recipe_id)
         VALUES (?, CAST(? AS UNSIGNED))`,
        [memberId, recipeId],
      );
    } catch (error) {
      if (error.code !== "ER_DUP_ENTRY") throw error;
    }

    res.json({ saved: true, recipe_id: recipeId });
  } catch (error) {
    console.error("favorite save failed", error.code);
    res.status(500).json({ error: "찜을 저장하지 못했어요." });
  }
});

router.delete("/:recipeId", async (req, res) => {
  const { recipeId } = req.params;

  if (!/^[1-9]\d{0,18}$/.test(recipeId)) {
    return res.status(400).json({ error: "레시피 ID를 확인해 주세요." });
  }

  try {
    await db.execute(
      `DELETE FROM favorite
       WHERE member_id = ?
         AND recipe_id = CAST(? AS UNSIGNED)`,
      [res.locals.memberId, recipeId],
    );

    res.json({ saved: false, recipe_id: recipeId });
  } catch (error) {
    console.error("favorite delete failed", error.code);
    res.status(500).json({ error: "찜을 해제하지 못했어요." });
  }
});

module.exports = router;