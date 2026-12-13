const express = require('express');
const router = express.Router();
const db = require('../config/db');

const norm = (s) => String(s).replace(/\s/g, '');

router.post('/recommend', async (req, res) => {
  try {
    const input = Array.isArray(req.body.ingredients) ? req.body.ingredients : [];
    const names = [...new Set(input.filter((x) => typeof x === 'string').map(norm).filter(Boolean))].slice(0, 30);
    if (!names.length) return res.status(400).json({ error: '재료를 하나 이상 선택해 주세요.' });

    // 1) 입력 재료 이름 → ingredient_id (정확히 같은 이름 우선, 없으면 포함 관계)
    const [all] = await db.query('SELECT ingredient_id, ingredient_name FROM ingredient');
    const ids = new Set();
    const unknown = [];
    for (const n of names) {
      let hits = all.filter((i) => norm(i.ingredient_name) === n);
      if (!hits.length && n.length >= 2) {
        hits = all.filter((i) => {
          const m = norm(i.ingredient_name);
          return m.length >= 2 && (m.includes(n) || n.includes(m));
        });
      }
      if (hits.length) hits.forEach((h) => ids.add(h.ingredient_id));
      else unknown.push(n);
    }
    if (!ids.size) return res.json({ recipes: [], unknown });
    const idList = [...ids];

    // 2) 일치 재료가 많은 순으로 레시피 20개
    const [top] = await db.query(
      `SELECT r.recipe_id, r.recipe_name, r.category, r.total_time_min, r.difficulty, r.image_url, r.brief,
              COUNT(DISTINCT CASE WHEN ri.ingredient_id IN (?) THEN ri.ingredient_id END) AS matched_count,
              COUNT(*) AS total_lines
         FROM recipe r
         JOIN recipe_ingredient ri ON ri.recipe_id = r.recipe_id
        GROUP BY r.recipe_id
       HAVING matched_count > 0
        ORDER BY matched_count DESC, matched_count / total_lines DESC, r.total_time_min ASC
        LIMIT 20`,
      [idList]
    );
    if (!top.length) return res.json({ recipes: [], unknown });

    // 3) 각 레시피의 재료 목록 (일치/부족 표시용)
    const [lines] = await db.query(
      `SELECT ri.recipe_id, ri.line_no, ri.ingredient_id, ri.raw_text,
              COALESCE(i.ingredient_name, ri.candidate_name) AS name
         FROM recipe_ingredient ri
         LEFT JOIN ingredient i ON i.ingredient_id = ri.ingredient_id
        WHERE ri.recipe_id IN (?)
        ORDER BY ri.recipe_id, ri.line_no`,
      [top.map((t) => t.recipe_id)]
    );

    const recipes = top.map((t) => {
      const mine = lines.filter((l) => l.recipe_id === t.recipe_id);
      const matched = [...new Set(mine.filter((l) => ids.has(l.ingredient_id)).map((l) => l.name))];
      const missing = [...new Set(mine.filter((l) => !ids.has(l.ingredient_id)).map((l) => l.name))];
      return {
        recipe_id: t.recipe_id,
        recipe_name: t.recipe_name,
        category: t.category,
        total_time_min: t.total_time_min,
        image_url: t.image_url,
        brief: t.brief,
        matched,
        missing,
        total: Number(t.total_lines),
        lines: mine.map((l) => l.raw_text),
      };
    });

    res.json({ recipes, unknown });
  } catch (error) {
    console.error('foodlens 오류:', error);
    res.status(500).json({ error: '레시피 추천 중 오류가 났어요.' });
  }
});

module.exports = router;