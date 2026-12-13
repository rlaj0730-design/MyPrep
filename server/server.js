const express = require('express');
const cors = require('cors');
require('dotenv').config();

const app = express();

app.use(cors({
  origin: process.env.APP_PUBLIC_ORIGIN || 'http://localhost:5173'
}));
app.use(express.json());

// DB 연결 모듈
const db = require('./config/db');


// MyPrep 회원 인증 (기존 라우터보다 먼저 등록)
app.use('/api/auth', require('./routes/auth'));

// 폐기한 전체 테이블 조회 API는 DB에 접근하지 않고 410을 반환한다.
const { retiredRoutes } = require('./lib/retired-routes');
app.use(retiredRoutes, (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.status(410).json({ error: '폐기된 개발용 API입니다. 앱 전용 API를 이용해 주세요.' });
});

const path = require('path');


// 라우터 연결
app.use('/api/community', require('./routes/community'));
app.use('/api/favorite', require('./routes/favorite'));
app.use('/api/mealprep_batch', require('./routes/mealprep_batch'));
app.use('/api/member', require('./routes/member'));
app.use('/api/recipe_ingredient', require('./routes/recipe_ingredient'));
app.use('/api/recipe_step', require('./routes/recipe_step'));
app.use('/api/recipe', require('./routes/recipe'));
app.use('/api/recognize', require('./routes/recognize'));
app.use('/api/foodlens', require('./routes/foodlens'));
app.use('/images', express.static(path.join(__dirname, 'public', 'images')));

// 서버 상태 확인
app.get('/api/health', async (req, res) => {
  try {
    await db.query('SELECT 1');
    res.json({
      success: true,
      message: '서버와 DB 연결 정상'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'DB 연결 실패'
    });
  }
});


if (require.main === module) {
  const port = Number(process.env.PORT || 3001);
  app.listen(port, () => console.log(`서버 실행 중: http://localhost:${port}`));
}

module.exports = app;
