const express = require('express');
const multer = require('multer');
const router = express.Router();
const db = require('../config/db');

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 3 * 1024 * 1024, files: 1 },
});

function imageMime(buf) {
    if (buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
    if (buf[0] === 255 && buf[1] === 216 && buf[2] === 255) return 'image/jpeg';
    if (buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
    return null;
}
const norm = (s) => String(s).replace(/\s/g, '');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));


// 503(과부하)·429(사용량)이면 잠깐 쉬고 재시도, 계속 안 되면 예비 모델로 넘어가요
async function callGemini(key, body) {
    const models = [process.env.GEMINI_MODEL, process.env.GEMINI_FALLBACK_MODEL].filter(Boolean);
    let last = null;
    for (const model of models) {
        for (let attempt = 1; attempt <= 3; attempt++) {
            const started = Date.now();
            let response;
            try {
                response = await fetch(
                    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
                    {
                        method: 'POST',
                        signal: AbortSignal.timeout(45000),   // 45000 → 20000
                        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
                        body,
                    }
                );
            } catch (e) {
                if (e.name === 'TimeoutError') {
                    console.log(`Gemini ${model} 시도${attempt}: 20초 초과`);
                    break;   // 이 모델은 포기하고 다음(예비) 모델로
                }
                throw e;
            }
            console.log(`Gemini ${model} 시도${attempt}:`, response.status, `${Date.now() - started}ms`);
            if (response.ok) return response;
            last = response;
            if (![429, 500, 503].includes(response.status)) return response; // 재시도해도 소용없는 에러
            await sleep(attempt * 1500); // 1.5초, 3초, 4.5초 대기
        }
    }
    return last;
}


router.post('/', upload.single('photo'), async (req, res) => {
    try {
        const key = process.env.GEMINI_API_KEY;
        const model = process.env.GEMINI_MODEL;
        if (!key || !model) return res.status(503).json({ error: '사진 인식 API 설정이 필요합니다.' });
        if (!req.file) return res.status(400).json({ error: '사진을 선택해주세요.' });
        const mime = imageMime(req.file.buffer);
        if (!mime) return res.status(400).json({ error: 'PNG, JPG, WebP 사진만 가능합니다.' });

        // DB 재료 목록을 AI에게 "정답 후보"로 알려줘요
        const [known] = await db.query('SELECT ingredient_name FROM ingredient');
        const names = known.map((x) => x.ingredient_name);
        const knownSet = new Set(names.map(norm));

        const prompt =
            '이 사진에 실제로 보이는 식재료(채소, 과일, 육류, 해산물, 달걀, 두부 등)를 모두 찾아 한국어로 답하세요.\n' +
            '규칙:\n' +
            '- 눈에 보이는 것만 답하고, 가려지거나 확실하지 않은 것은 확신도를 낮게 주세요.\n' +
            '- 가능하면 아래 목록의 이름을 그대로 쓰세요. 목록에 없으면 가장 일반적인 한국어 이름을 쓰세요.\n' +
            '- 그릇, 도마, 포장지 같은 식재료가 아닌 것은 제외하세요.\n' +
            '- 같은 재료는 한 번만 쓰세요.\n' +
            '- confidence는 0~1 사이 숫자입니다.\n' +
            '재료 목록: ' + names.join(', ');


        const body = JSON.stringify({
            contents: [{
                parts: [
                    { text: prompt },
                    { inline_data: { mime_type: mime, data: req.file.buffer.toString('base64') } },
                ]
            }],
            generationConfig: {
                temperature: 0,
                responseMimeType: 'application/json',
                thinkingConfig: { thinkingLevel: 'low' },
                responseSchema: {
                    type: 'OBJECT',
                    properties: {
                        ingredients: {
                            type: 'ARRAY',
                            items: {
                                type: 'OBJECT',
                                properties: { name: { type: 'STRING' }, confidence: { type: 'NUMBER' } },
                                required: ['name', 'confidence'],
                            },
                        },
                    },
                    required: ['ingredients'],
                },
            },
        });
        console.log('입력 크기:', '재료명', names.length, '개 / 프롬프트', prompt.length, '자 / 사진', Math.round(req.file.size / 1024), 'KB');
        const response = await callGemini(key, body);


        if (!response.ok) {
            console.error('Gemini 최종 실패', response.status, await response.text());
            const busy = [429, 503].includes(response.status);
            return res.status(502).json({
                error: busy
                    ? 'AI 서버가 지금 많이 바빠요. 잠시 후 다시 시도하거나, 아래에서 직접 입력해 주세요.'
                    : `사진 인식 서비스 호출에 실패했습니다. (Gemini ${response.status})`,
            });
        }

        const result = await response.json();
        const raw = result.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('');
        const list = JSON.parse(raw).ingredients;
        if (!Array.isArray(list)) return res.status(502).json({ error: '인식 결과 형식이 잘못되었습니다.' });

        // 중복 제거 + 확신도 높은 순 정렬
        const seen = new Set();
        const ingredients = list
            .filter((x) => x && typeof x.name === 'string' && x.name.trim())
            .map((x) => ({
                name: x.name.trim(),
                confidence: Math.max(0, Math.min(1, Number(x.confidence) || 0)),
                inDb: knownSet.has(norm(x.name)),
            }))
            .filter((x) => !seen.has(norm(x.name)) && seen.add(norm(x.name)))
            .sort((a, b) => b.confidence - a.confidence)
            .slice(0, 30);

        res.json({ ingredients });
    } catch (error) {
        console.error('recognize 오류:', error.name, error.message, error.cause || '');
        if (error.name === 'TimeoutError') {
            return res.status(504).json({ error: 'AI 응답이 너무 오래 걸려요. 잠시 후 다시 시도해 주세요.' });
        }
        res.status(500).json({ error: '사진 인식 중 오류가 났어요. 다시 시도해 주세요.' });
    }
});

module.exports = router;