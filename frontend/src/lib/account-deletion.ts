export const accountDeletionStatements = [
  "DELETE FROM community_comment WHERE member_id=? OR post_id IN (SELECT post_id FROM community WHERE member_id=?)",
  "DELETE FROM community_like WHERE member_id=? OR post_id IN (SELECT post_id FROM community WHERE member_id=?)",
  "DELETE FROM community_view WHERE member_id=? OR post_id IN (SELECT post_id FROM community WHERE member_id=?)",
  "DELETE FROM community WHERE member_id=?",
  ...[
    "favorite",
    "hidden_recipe",
    "cooked_recipe",
    "mealprep_inventory",
    "pantry_item",
    "community_attachment",
    "member",
  ].map((table) => `DELETE FROM ${table} WHERE member_id=?`),
];
