'use strict';

// 앱의 호출 경로를 조사한 뒤 폐기한 24개 개발용 전체 조회 API.
const retiredRoutes = Object.freeze([
  "/api/cooking",
  "/api/community_like",
  "/api/recipe_storage",
  "/api/ingredient",
  "/api/retail_price_staging",
  "/api/myprep_price_provenance",
  "/api/myprep_season_status",
  "/api/community_commnet",
  "/api/myprep_storage_metadata",
  "/api/myprep_recipe_estimate",
  "/api/myprep_repair_state",
  "/api/recipe_raw",
  "/api/ingredient_purchase_unit",
  "/api/myprep_source_supplement",
  "/api/ingredient_curation",
  "/api/recommendation",
  "/api/price_item_mapping",
  "/api/ingredient_price",
  "/api/myprep_recipe_cost",
  "/api/community_attachment",
  "/api/myprep_price_profile",
  "/api/recipe_data_quality",
  "/api/ingredient_season",
  "/api/myprep_season_provenance"
]);
module.exports = { retiredRoutes };
