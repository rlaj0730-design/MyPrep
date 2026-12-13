const express = require("express");
const db = require("../config/db");

const router = express.Router();
// 공개 레시피 응답은 화면에 필요한 필드만 반환한다.
const recipeColumns = `r.recipe_id, r.raw_id, r.recipe_name, r.category, r.servings,
  r.total_time_min, r.difficulty, r.description, r.image_url, r.video_url,
  r.cuisine, r.sub_cuisine, r.brief`;
const { NOVEMBER_FEATURED, withNovemberImage, selectNovemberRecipes } = require("../lib/november-seasonal");

router.get("/", async (req, res) => {
  try {
    const [rows] = await db.query(`SELECT ${recipeColumns} FROM recipe r ORDER BY r.recipe_id`);
    res.json(rows.map(withNovemberImage));
  } catch (error) {
    console.error('recipe read failed:', error.code || error.name);
    res.status(500).json({ error: "레시피를 불러오지 못했어요." });
  }
});

router.get("/seasonal", async (req, res) => {
  const month = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Seoul",
      month: "numeric",
    }).format(new Date()),
  );

  try {
    if (month === 11) {
      const ids = NOVEMBER_FEATURED.map(entry => entry.recipe_id);
      const placeholders = ids.map(() => "?").join(",");
      const [rows] = await db.query(
        `SELECT ${recipeColumns} FROM recipe AS r WHERE r.recipe_id IN (${placeholders})`, ids,
      );
      return res.json({ month, recipes: selectNovemberRecipes(rows), selection_method: "reviewed_primary_ingredient" });
    }
    const [rows] = await db.query(
      `SELECT
          r.recipe_id,
          r.recipe_name,
          r.total_time_min,
          r.cuisine,
          r.description,
          r.image_url,
          matched.seasonal_ingredients
       FROM recipe AS r
       JOIN (
          SELECT
              ri.recipe_id,
              COUNT(DISTINCT s.ingredient_id) AS seasonal_count,
              GROUP_CONCAT(
                  DISTINCT COALESCE(NULLIF(s.ingredient_name, ''), ri.raw_name)
                  ORDER BY COALESCE(NULLIF(s.ingredient_name, ''), ri.raw_name)
                  SEPARATOR ' · '
              ) AS seasonal_ingredients
          FROM ingredient_season AS s
          JOIN recipe_ingredient AS ri
              ON ri.ingredient_id = s.ingredient_id
          WHERE s.season_month = ?
            AND ri.review_status = 'source_name_resolved'
          GROUP BY ri.recipe_id
       ) AS matched ON matched.recipe_id = r.recipe_id
       ORDER BY matched.seasonal_count DESC, r.recipe_id
       LIMIT 20`,
      [month],
    );

    res.json({ month, recipes: rows });
  } catch (error) {
    console.error('recipe read failed:', error.code || error.name);
    res.status(500).json({ error: "제철 레시피를 불러오지 못했어요." });
  }
});

// 푸드렌즈: 가격이나 수량 추정 없이 DB의 재료 이름으로만 레시피를 연결한다.
const lensAliases = new Map([
  ['계란', '달걀'], ['쇠고기', '소고기'], ['양송이', '양송이버섯'],
  ['쥬키니', '주키니호박'], ['주키니', '주키니호박'],
]);
const lensKey = name => name.normalize('NFKC').replace(/\s+/g, '').toLowerCase();
const lensCanonical = name => lensKey(lensAliases.get(lensKey(name)) || name);

router.get('/ingredient-candidates', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    const [rows] = await db.query(`SELECT CAST(ingredient_id AS CHAR) AS ingredient_id,
      ingredient_name FROM ingredient ORDER BY ingredient_id`);
    return res.json({ ingredients: rows });
  } catch (error) {
    console.error('식재료 후보 조회 실패:', error.code);
    return res.status(500).json({ error: '식재료 목록을 불러오지 못했어요.' });
  }
});

router.post('/by-ingredients', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const names = req.body?.ingredients;
  if (!Array.isArray(names) || !names.length || names.length > 20 ||
      names.some(n => typeof n !== 'string' || !n.trim() || n.length > 40)) {
    return res.status(400).json({ error: '재료 이름은 각 40자, 최대 20개까지 입력해 주세요.' });
  }
  try {
    const [ingredients] = await db.query(`SELECT CAST(ingredient_id AS CHAR) AS ingredient_id,
      ingredient_name FROM ingredient ORDER BY ingredient_id`);
    const byKey = new Map();
    for (const item of ingredients) {
      const key = lensKey(item.ingredient_name);
      if (!byKey.has(key)) byKey.set(key, []);
      byKey.get(key).push(item);
    }
    const selected = new Map();
    const unmatched = [];
    for (const name of names) {
      const candidates = byKey.get(lensCanonical(name));
      // 표준화 후 서로 다른 ID가 겹치면 자동으로 고르지 않는다.
      if (!candidates || candidates.length !== 1) { unmatched.push(name.trim()); continue; }
      const candidate = candidates[0];
      selected.set(String(candidate.ingredient_id), candidate.ingredient_name);
    }
    if (!selected.size) return res.json({ results: [], unmatched: [...new Set(unmatched)] });
    const ids = [...selected.keys()];
    const [rows] = await db.query(`
      SELECT CAST(r.recipe_id AS CHAR) AS recipe_id, r.recipe_name,
        r.total_time_min, r.cuisine, r.description,
        CAST(ri.ingredient_id AS CHAR) AS ingredient_id,
        i.ingredient_name, ri.line_no, ri.raw_text
      FROM recipe r JOIN recipe_ingredient ri ON ri.recipe_id = r.recipe_id
      LEFT JOIN ingredient i ON i.ingredient_id = ri.ingredient_id
      WHERE ri.review_status NOT IN ('excluded_tool','merged_fragment','source_heading')
        AND EXISTS (
          SELECT 1 FROM recipe_ingredient matched
          WHERE matched.recipe_id = r.recipe_id AND matched.ingredient_id IN (${ids.map(() => '?').join(',')})
            AND matched.review_status NOT IN ('excluded_tool','merged_fragment','source_heading')
        )
      ORDER BY r.recipe_id, ri.line_no`, ids);
    const grouped = new Map();
    for (const row of rows) {
      let result = grouped.get(row.recipe_id);
      if (!result) {
        result = { recipe: { recipe_id: row.recipe_id, recipe_name: row.recipe_name,
          total_time_min: row.total_time_min, cuisine: row.cuisine, description: row.description },
          matched: new Map(), missing: new Set(), unresolved_count: 0 };
        grouped.set(row.recipe_id, result);
      }
      const id = row.ingredient_id == null ? null : String(row.ingredient_id);
      if (id && selected.has(id)) result.matched.set(id, row.ingredient_name);
      else if (row.ingredient_name) result.missing.add(row.ingredient_name);
      else result.unresolved_count++;
    }
    const results = [...grouped.values()].map(row => ({ recipe: row.recipe,
      matches: [...row.matched.values()], missing: [...row.missing], unresolved_count: row.unresolved_count,
    })).sort((a, b) => b.matches.length - a.matches.length ||
      (a.missing.length + a.unresolved_count) - (b.missing.length + b.unresolved_count) ||
      (BigInt(a.recipe.recipe_id) < BigInt(b.recipe.recipe_id) ? -1 :
       BigInt(a.recipe.recipe_id) > BigInt(b.recipe.recipe_id) ? 1 : 0));
    return res.json({ results, unmatched: [...new Set(unmatched)] });
  } catch (error) {
    console.error('푸드렌즈 레시피 조회 실패:', error.code);
    return res.status(500).json({ error: '재료에 맞는 레시피를 불러오지 못했어요.' });
  }
});

// 재료 탭의 끼니 수·보유 재료·합성 가격 참고 계산. DB 쓰기는 하지 않는다.
router.get('/preparation/:recipeId', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const { SOURCE, VERSION, buildPreparation } = require('../lib/recipe-preparation');
  const positive = value => typeof value === 'string' && /^[1-9]\d?$/.test(value) && Number(value) <= 99;
  const recipeId = req.params.recipeId;
  if (!/^[1-9]\d{0,18}$/.test(recipeId) || BigInt(recipeId) > 9223372036854775807n ||
      (req.query.meals !== undefined && !positive(req.query.meals)) ||
      (req.query.base_meals !== undefined && !positive(req.query.base_meals)) ||
      (req.query.assume_single_meal !== undefined && req.query.assume_single_meal !== '1') ||
      (req.query.owned !== undefined && (typeof req.query.owned !== 'string' ||
        req.query.owned.length > 5000 || !/^\d+(?:,\d+)*$/.test(req.query.owned)))) {
    return res.status(400).json({ error: '레시피와 끼니 수 입력을 확인해 주세요.' });
  }
  const meals = Number(req.query.meals || 3);
  const baseMeals = req.query.base_meals ? Number(req.query.base_meals) : null;
  const owned = req.query.owned ? req.query.owned.split(',') : [];
  try {
    const [[headers], [lines], [dates]] = await Promise.all([
      db.query(`SELECT CAST(r.recipe_id AS CHAR) AS recipe_id, q.servings_status,
        e.servings_from_text FROM recipe r
        LEFT JOIN recipe_data_quality q ON q.recipe_id = r.recipe_id
        LEFT JOIN myprep_recipe_estimate e ON e.recipe_id = r.recipe_id
        WHERE r.recipe_id = ?`, [recipeId]),
      db.query(`SELECT ri.line_no, CAST(ri.ingredient_id AS CHAR) AS ingredient_id,
        i.ingredient_name, ri.raw_name, ri.raw_text, CAST(ri.quantity AS CHAR) AS quantity,
        ri.unit, CAST(ri.base_quantity AS CHAR) AS base_quantity, ri.base_unit, ri.flags
        FROM recipe_ingredient ri LEFT JOIN ingredient i ON i.ingredient_id = ri.ingredient_id
        WHERE ri.recipe_id = ?
          AND ri.review_status NOT IN ('excluded_tool','merged_fragment','source_heading')
        ORDER BY ri.line_no`, [recipeId]),
      db.query(`SELECT DATE_FORMAT(MAX(p.price_date), '%Y-%m-%d') AS price_date
        FROM myprep_price_provenance v JOIN ingredient_price p ON p.price_id = v.price_id
        JOIN price_item_mapping m ON m.mapping_id = v.mapping_id AND m.ingredient_id = v.ingredient_id
        WHERE v.source_version = ? AND v.data_kind = 'SYNTHETIC' AND p.source_name = ?
          AND p.mapping_id = v.mapping_id AND p.price_date = v.price_date`, [VERSION, SOURCE]),
    ]);
    if (!headers.length) return res.status(404).json({ error: '레시피를 찾을 수 없어요.' });
    const ids = [...new Set(lines.filter(row => row.ingredient_id != null).map(row => String(row.ingredient_id)))];
    const date = dates[0]?.price_date || null;
    let prices = [], purchases = [];
    if (ids.length) {
      const slots = ids.map(() => '?').join(',');
      const [[priceRows], [purchaseRows]] = await Promise.all([
        db.query(`SELECT CAST(v.ingredient_id AS CHAR) AS ingredient_id,
          CAST(p.price_krw AS CHAR) AS price_krw, CAST(p.unit_quantity AS CHAR) AS unit_quantity,
          p.unit_name FROM myprep_price_provenance v
          JOIN ingredient_price p ON p.price_id = v.price_id
          JOIN price_item_mapping m ON m.mapping_id = v.mapping_id AND m.ingredient_id = v.ingredient_id
          WHERE v.ingredient_id IN (${slots}) AND v.price_date = ?
            AND v.source_version = ? AND v.data_kind = 'SYNTHETIC' AND p.source_name = ?
            AND p.mapping_id = v.mapping_id AND p.price_date = v.price_date`, [...ids, date, VERSION, SOURCE]),
        db.query(`SELECT CAST(purchase_unit_id AS CHAR) AS purchase_unit_id,
          CAST(ingredient_id AS CHAR) AS ingredient_id, unit_name,
          CAST(unit_quantity AS CHAR) AS unit_quantity, quantity_unit, is_default, source_note
          FROM ingredient_purchase_unit WHERE ingredient_id IN (${slots})
            AND is_default = 1 AND source_note = ? ORDER BY purchase_unit_id`, [...ids, SOURCE]),
      ]);
      prices = priceRows; purchases = purchaseRows;
    }
    return res.json(buildPreparation({ header: headers[0], lines, prices, purchases,
      priceDate: date, meals, baseMeals, owned, allowAssumedBase: req.query.assume_single_meal === '1' }));
  } catch (error) {
    console.error('레시피 분량 계산 실패:', error.code || error.name);
    return res.status(500).json({ error: '재료 분량과 비용을 불러오지 못했어요.' });
  }
});

module.exports = router;

