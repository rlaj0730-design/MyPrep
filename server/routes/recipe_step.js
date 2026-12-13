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
      `SELECT step_no, instruction, review_status
       FROM recipe_step
       WHERE recipe_id = CAST(? AS UNSIGNED)
         AND review_status IN ('official_source_recovered', 'sample_fixture')
       ORDER BY step_no`,
      [recipeId],
    );

    res.json(rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "조리 단계를 불러오지 못했어요." });
  }
});

module.exports = router;
