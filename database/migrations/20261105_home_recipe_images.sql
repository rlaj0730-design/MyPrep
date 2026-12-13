-- MySQL Workbench에서 전체 실행. 4개 행의 NULL 이미지 주소만 연결합니다.
START TRANSACTION;
SELECT recipe_id,recipe_name,image_url FROM safety_db.recipe WHERE recipe_id IN (195,258,336,364) FOR UPDATE;
UPDATE safety_db.recipe SET image_url='/images/recipes/195.png' WHERE recipe_id=195 AND recipe_name='미니 함박스테이크' AND image_url IS NULL;
UPDATE safety_db.recipe SET image_url='/images/recipes/258.png' WHERE recipe_id=258 AND recipe_name='꽃게 바지락찌개' AND image_url IS NULL;
UPDATE safety_db.recipe SET image_url='/images/recipes/336.png' WHERE recipe_id=336 AND recipe_name='알파벳 스프' AND image_url IS NULL;
UPDATE safety_db.recipe SET image_url='/images/recipes/364.png' WHERE recipe_id=364 AND recipe_name='매실장아찌와 과매기구이' AND image_url IS NULL;
SELECT recipe_id,recipe_name,image_url FROM safety_db.recipe WHERE recipe_id IN (195,258,336,364);
COMMIT;
