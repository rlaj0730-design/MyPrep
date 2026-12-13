const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.join(__dirname, '.env') });

async function syncRecipeImages() {
    // Read the same local database settings as the Express server.
    for (const name of ['DB_USER', 'DB_NAME']) {
        if (!process.env[name]) throw new Error(`Missing database setting: ${name}`);
    }
    const connection = await mysql.createConnection({
        host: process.env.DB_HOST || 'localhost',
        port: Number(process.env.DB_PORT || 3306),
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME,
    });

    // 2. 이미지가 저장되어 있는 실제 폴더 경로 (server 폴더 기준 위치 조정)
    // 만약 public 폴더가 server 내부에 있다면: path.join(__dirname, 'public', 'images', 'recipes')
    // 만약 server 바깥(루트)에 있다면: path.join(__dirname, '..', 'public', 'images', 'recipes')
    const imageDir = path.join(__dirname, '..', 'server', 'public', 'images', 'recipes'); 

    try {
        // 3. 폴더가 존재하는지 확인
        if (!fs.existsSync(imageDir)) {
            console.error(`[에러] 이미지 폴더를 찾을 수 없습니다: ${imageDir}`);
            console.log('💡 폴더 경로(imageDir)가 올바른지 코드를 확인해 주세요.');
            return;
        }

        // 4. 폴더 안의 파일 목록을 읽어 유효한 recipe_id 추출
        const files = fs.readdirSync(imageDir);
        const validIds = files
            .map(file => {
                const parsed = path.parse(file);
                // 이미지 확장자(.jpg, .png, .jpeg 등)인 파일명만 숫자로 추출 (예: '123.jpg' -> 123)
                if (['.jpg', '.jpeg', '.png', '.webp'].includes(parsed.ext.toLowerCase())) {
                    const id = Number(parsed.name);
                    return isNaN(id) ? null : id;
                }
                return null;
            })
            .filter(id => id !== null);

        console.log(`📁 폴더에서 발견된 이미지 파일 개수: ${validIds.length}개`);

        // 5. 트랜잭션 시작
        await connection.beginTransaction();

        // [1단계] 일단 모든 레시피의 image_url을 NULL로 초기화
        await connection.execute('UPDATE recipe SET image_url = NULL');
        console.log('🧹 전체 레시피의 image_url을 NULL로 초기화했습니다.');

        // [2단계] 폴더에 실제 파일이 존재하는 ID들에만 경로 부여
        if (validIds.length > 0) {
            const placeholders = validIds.map(() => '?').join(',');
            const query = `
                UPDATE recipe 
                SET image_url = CONCAT('/images/recipes/', recipe_id, '.jpg') 
                WHERE recipe_id IN (${placeholders})
            `;
            
            await connection.execute(query, validIds);
            console.log('✨ 이미지가 존재하는 레시피들의 경로 업데이트가 완료되었습니다!');
        }

        // 변경사항 최종 반영
        await connection.commit();
        console.log('🎉 데이터베이스 동기화가 성공적으로 끝났습니다.');

    } catch (err) {
        // 에러 발생 시 롤백
        await connection.rollback();
        console.error('❌ 동기화 중 에러가 발생했습니다:', err.message);
    } finally {
        // 연결 종료
        await connection.end();
    }
}

syncRecipeImages();