const express = require("express");
const db = require("../config/db");

const router = express.Router();

router.get("/:recipeId", async (req, res) => {
  const { recipeId } = req.params;

  if (!/^[1-9]\d{0,18}$/.test(recipeId)) {
    return res.status(400).json({ error: "올바른 레시피 ID가 필요해요." });
  }

  try {
    const [rows] = await db.execute(
      `SELECT line_no, raw_text
       FROM recipe_ingredient
       WHERE recipe_id = CAST(? AS UNSIGNED)
         AND TRIM(raw_text) <> ''
       ORDER BY line_no`,
      [recipeId],
    );

    res.json(rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "레시피 재료를 불러오지 못했어요." });
  }
});

module.exports = router;
