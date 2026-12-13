-- MyPrep SELECT-only API queries. %s placeholders are mysql.connector bound parameters.
-- Never use Python string interpolation. Parameter order is documented in README_서비스조회검증.md.

-- price_dates
SELECT DISTINCT p.price_date
 FROM myprep_price_provenance v JOIN ingredient_price p ON p.price_id=v.price_id
 WHERE v.data_kind='SYNTHETIC' AND v.source_version=%s AND p.source_name=%s
 ORDER BY p.price_date DESC LIMIT 2;

-- price_drop_top5
SELECT i.ingredient_id,i.ingredient_name,p.price_date,
 b.price_date AS previous_date,p.price_krw,b.price_krw AS previous_price_krw,
 p.unit_quantity,p.unit_name,'SYNTHETIC' AS data_kind,
 ROUND((b.price_krw-p.price_krw)/NULLIF(b.price_krw,0)*100,4) AS drop_rate_pct
 FROM myprep_price_provenance v
 JOIN ingredient_price p ON p.price_id=v.price_id
 JOIN myprep_price_provenance bv ON bv.mapping_id=v.mapping_id
   AND bv.price_date=%s AND bv.source_version=v.source_version AND bv.data_kind='SYNTHETIC'
 JOIN ingredient_price b ON b.price_id=bv.price_id
 JOIN ingredient i ON i.ingredient_id=v.ingredient_id
 WHERE v.price_date=%s AND v.source_version=%s AND v.data_kind='SYNTHETIC'
   AND p.source_name=%s AND b.source_name=p.source_name AND b.price_krw>0
   AND p.unit_name=b.unit_name AND p.unit_quantity=b.unit_quantity AND p.price_krw<b.price_krw
 ORDER BY drop_rate_pct DESC,i.ingredient_id LIMIT 5;

-- ingredient_coverage
SELECT i.ingredient_id,i.ingredient_name,i.category,i.default_unit,
 (SELECT COUNT(*) FROM myprep_price_profile f WHERE f.ingredient_id=i.ingredient_id AND f.data_kind='SYNTHETIC') AS profiles,
 (SELECT COUNT(*) FROM price_item_mapping m WHERE m.ingredient_id=i.ingredient_id AND m.mapping_note=%s) AS synthetic_mappings,
 (SELECT COUNT(*) FROM ingredient_purchase_unit u WHERE u.ingredient_id=i.ingredient_id AND u.source_note=%s) AS synthetic_purchase_units,
 (SELECT COUNT(*) FROM myprep_price_provenance v WHERE v.ingredient_id=i.ingredient_id AND v.source_version=%s AND v.data_kind='SYNTHETIC') AS synthetic_prices,
 (SELECT COUNT(*) FROM ingredient_season s WHERE s.ingredient_id=i.ingredient_id) AS season_months,
 ss.status AS season_status
 FROM ingredient i LEFT JOIN myprep_season_status ss ON ss.ingredient_id=i.ingredient_id
 ORDER BY i.ingredient_id;

-- unresolved
SELECT ri.recipe_id,r.recipe_name,ri.line_no,ri.raw_name,ri.raw_text,
 ri.candidate_name,ri.quantity,ri.unit,ri.base_quantity,ri.base_unit,ri.flags,ri.review_status
 FROM recipe_ingredient ri JOIN recipe r ON r.recipe_id=ri.recipe_id
 WHERE ri.ingredient_id IS NULL AND ri.review_status NOT IN ('excluded_tool','merged_fragment','source_heading') ORDER BY ri.recipe_id,ri.line_no;

-- recipe_inventory
SELECT r.recipe_id,r.recipe_name,
 (SELECT COUNT(*) FROM recipe_ingredient x WHERE x.recipe_id=r.recipe_id AND x.review_status NOT IN ('excluded_tool','merged_fragment','source_heading')) AS ingredient_lines,
 (SELECT COUNT(*) FROM recipe_ingredient x WHERE x.recipe_id=r.recipe_id AND x.ingredient_id IS NULL AND x.review_status NOT IN ('excluded_tool','merged_fragment','source_heading')) AS unresolved_lines,
 (SELECT COUNT(*) FROM recipe_step s WHERE s.recipe_id=r.recipe_id) AS step_count,
 (SELECT MIN(s.step_no) FROM recipe_step s WHERE s.recipe_id=r.recipe_id) AS first_step_no,
 (SELECT COUNT(*) FROM recipe_storage s WHERE s.recipe_id=r.recipe_id) AS storage_count,
 q.ingredient_status,q.step_status,q.servings_status
 FROM recipe r LEFT JOIN recipe_data_quality q ON q.recipe_id=r.recipe_id ORDER BY r.recipe_id;

-- recipe_header
SELECT r.recipe_id,r.recipe_name,r.category,r.servings,
 r.total_time_min,r.difficulty,q.ingredient_status,q.step_status,q.servings_status,
 e.estimated_time_min,e.estimated_difficulty,e.servings_from_text,e.status AS estimate_status,
 c.partial_cost_krw,c.parsed_lines,c.costed_lines,c.data_kind,c.status AS cost_status,c.price_date
 FROM recipe r LEFT JOIN recipe_data_quality q ON q.recipe_id=r.recipe_id
 LEFT JOIN myprep_recipe_estimate e ON e.recipe_id=r.recipe_id
 LEFT JOIN myprep_recipe_cost c ON c.recipe_id=r.recipe_id AND c.price_date=%s AND c.source_version=%s
 WHERE r.recipe_id=%s;

-- recipe_ingredients
SELECT ri.line_no,ri.ingredient_id,i.ingredient_name,
 ri.raw_text,ri.raw_name,ri.quantity,ri.unit,ri.base_quantity,ri.base_unit,
 ri.preparation,ri.flags,ri.review_status
 FROM recipe_ingredient ri LEFT JOIN ingredient i ON i.ingredient_id=ri.ingredient_id
 WHERE ri.recipe_id=%s AND ri.review_status NOT IN ('excluded_tool','merged_fragment','source_heading') ORDER BY ri.line_no;

-- recipe_steps
SELECT step_no,instruction,review_status FROM recipe_step
 WHERE recipe_id=%s ORDER BY step_no;

-- recipe_storage
SELECT s.suitability_status,s.review_status,s.portion_guide,s.freezing_guide,
 s.reheating_guide,s.texture_note,s.reviewed_at,m.fridge_max_c,m.freezer_max_c,
 m.reheat_target_c,m.fridge_days,m.freezer_quality_months,m.status AS guideline_status,m.source_urls
 FROM recipe_storage s LEFT JOIN myprep_storage_metadata m ON m.storage_id=s.storage_id
 WHERE s.recipe_id=%s;

-- cost_dates
SELECT DISTINCT price_date FROM myprep_recipe_cost WHERE source_version=%s ORDER BY price_date;

-- cost_recompute
SELECT r.recipe_id,r.recipe_name,c.price_date,
 c.partial_cost_krw AS stored_cost,c.parsed_lines AS stored_parsed_lines,c.costed_lines AS stored_costed_lines,
 a.recomputed_cost,COALESCE(a.parsed_lines,0) AS recomputed_parsed_lines,
 COALESCE(a.costed_lines,0) AS recomputed_costed_lines,c.status,c.data_kind
 FROM recipe r
 LEFT JOIN myprep_recipe_cost c ON c.recipe_id=r.recipe_id AND c.price_date=%s AND c.source_version=%s
 LEFT JOIN (
   SELECT ri.recipe_id,COUNT(*) AS parsed_lines,
     SUM(CASE WHEN ri.base_quantity IS NOT NULL AND BINARY ri.base_unit=BINARY p.unit_name
       AND p.unit_quantity>0 AND NOT JSON_OVERLAPS(ri.flags,JSON_ARRAY(
         'multiple_amounts','range_or_dimensions','unbalanced_parentheses',
         'processed_state_requires_yield','soaked_state_requires_yield')) THEN 1 ELSE 0 END) AS costed_lines,
     CASE WHEN SUM(CASE WHEN ri.base_quantity IS NOT NULL AND BINARY ri.base_unit=BINARY p.unit_name
       AND p.unit_quantity>0 AND NOT JSON_OVERLAPS(ri.flags,JSON_ARRAY(
         'multiple_amounts','range_or_dimensions','unbalanced_parentheses',
         'processed_state_requires_yield','soaked_state_requires_yield')) THEN 1 ELSE 0 END)>0
     THEN ROUND(SUM(CASE WHEN ri.base_quantity IS NOT NULL AND BINARY ri.base_unit=BINARY p.unit_name
       AND p.unit_quantity>0 AND NOT JSON_OVERLAPS(ri.flags,JSON_ARRAY(
         'multiple_amounts','range_or_dimensions','unbalanced_parentheses',
         'processed_state_requires_yield','soaked_state_requires_yield'))
       THEN ROUND(CAST(ri.base_quantity AS DECIMAL(30,12))*p.price_krw/CAST(p.unit_quantity AS DECIMAL(20,8)),8) ELSE 0 END),2) ELSE NULL END AS recomputed_cost
   FROM recipe_ingredient ri
   LEFT JOIN myprep_price_provenance v ON v.ingredient_id=ri.ingredient_id AND v.price_date=%s
     AND v.source_version=%s AND v.data_kind='SYNTHETIC'
   LEFT JOIN ingredient_price p ON p.price_id=v.price_id AND p.source_name=%s
   WHERE ri.review_status NOT IN ('excluded_tool','merged_fragment','source_heading')
   GROUP BY ri.recipe_id
 ) a ON a.recipe_id=r.recipe_id ORDER BY r.recipe_id;

-- price_quality
SELECT COUNT(*) AS synthetic_rows,COUNT(DISTINCT v.ingredient_id) AS ingredients,
 COUNT(DISTINCT p.price_date) AS dates,MIN(p.price_date) AS first_date,MAX(p.price_date) AS last_date,
 SUM(p.price_krw<=0 OR p.unit_quantity<=0 OR p.unit_quantity IS NULL) AS invalid_numeric,
 SUM(p.mapping_id<>v.mapping_id OR p.price_date<>v.price_date OR v.ingredient_id<>m.ingredient_id) AS provenance_mismatch
 FROM myprep_price_provenance v JOIN ingredient_price p ON p.price_id=v.price_id
 JOIN price_item_mapping m ON m.mapping_id=v.mapping_id
 WHERE v.source_version=%s AND v.data_kind='SYNTHETIC' AND p.source_name=%s;
