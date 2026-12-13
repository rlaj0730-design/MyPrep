-- 이 패치가 NULL에서 변경한 행에만 사용. 이전 SELECT 결과를 먼저 확인하세요.
START TRANSACTION;
UPDATE safety_db.recipe SET image_url=NULL WHERE recipe_id=195 AND recipe_name='미니 함박스테이크' AND image_url='/images/recipes/195.png';
UPDATE safety_db.recipe SET image_url=NULL WHERE recipe_id=258 AND recipe_name='꽃게 바지락찌개' AND image_url='/images/recipes/258.png';
UPDATE safety_db.recipe SET image_url=NULL WHERE recipe_id=336 AND recipe_name='알파벳 스프' AND image_url='/images/recipes/336.png';
UPDATE safety_db.recipe SET image_url=NULL WHERE recipe_id=364 AND recipe_name='매실장아찌와 과매기구이' AND image_url='/images/recipes/364.png';
COMMIT;
