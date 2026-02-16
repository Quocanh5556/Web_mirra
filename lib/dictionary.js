/**
 * CC-CEDICT Dictionary with Vietnamese meanings
 * Loads a bundled dictionary file and provides fast in-memory lookup.
 * 
 * Format: Traditional Simplified [pinyin] /English meaning 1/meaning 2/
 * We include a curated set of ~1500 common words with Vietnamese translations.
 */

import fs from 'fs';
import path from 'path';
import { pinyin } from 'pinyin-pro';

let dictMap = null;

function loadDictionary() {
    if (dictMap) return dictMap;

    dictMap = new Map();

    const filePath = path.join(process.cwd(), 'data', 'cedict.txt');

    if (fs.existsSync(filePath)) {
        const content = fs.readFileSync(filePath, 'utf-8');
        for (const line of content.split('\n')) {
            if (line.startsWith('#') || !line.trim()) continue;
            // Format: traditional simplified [pinyin] /meanings/
            const match = line.match(/^(\S+)\s+(\S+)\s+\[([^\]]+)\]\s+\/(.+)\/\s*$/);
            if (match) {
                const [, traditional, simplified, pinyinRaw, meaningsRaw] = match;
                const meanings = meaningsRaw.split('/').filter(Boolean);
                const entry = {
                    traditional,
                    simplified,
                    pinyin: pinyinRaw,
                    meanings,
                };
                dictMap.set(simplified, entry);
                if (traditional !== simplified) {
                    dictMap.set(traditional, entry);
                }
            }
        }
    }

    // Add built-in common words if dictionary file is small or missing
    if (dictMap.size < 100) {
        addBuiltinEntries();
    }

    return dictMap;
}

function addBuiltinEntries() {
    const entries = [
        { s: '你', p: 'nǐ', m: ['bạn', 'you'], v: 'bạn' },
        { s: '好', p: 'hǎo', m: ['tốt', 'good'], v: 'tốt' },
        { s: '你好', p: 'nǐ hǎo', m: ['xin chào', 'hello'], v: 'xin chào' },
        { s: '我', p: 'wǒ', m: ['tôi', 'I/me'], v: 'tôi' },
        { s: '是', p: 'shì', m: ['là', 'is/am/are'], v: 'là' },
        { s: '的', p: 'de', m: ['của', 'possessive particle'], v: 'của' },
        { s: '不', p: 'bù', m: ['không', 'not'], v: 'không' },
        { s: '了', p: 'le', m: ['rồi', 'particle indicating completion'], v: 'rồi' },
        { s: '在', p: 'zài', m: ['ở', 'at/in'], v: 'ở, tại' },
        { s: '人', p: 'rén', m: ['người', 'person'], v: 'người' },
        { s: '有', p: 'yǒu', m: ['có', 'to have'], v: 'có' },
        { s: '这', p: 'zhè', m: ['này', 'this'], v: 'này' },
        { s: '中', p: 'zhōng', m: ['giữa, trung', 'middle/center'], v: 'trung, giữa' },
        { s: '大', p: 'dà', m: ['lớn', 'big'], v: 'lớn' },
        { s: '来', p: 'lái', m: ['đến', 'to come'], v: 'đến' },
        { s: '上', p: 'shàng', m: ['trên', 'up/above'], v: 'trên' },
        { s: '个', p: 'gè', m: ['cái', 'measure word'], v: 'cái (lượng từ)' },
        { s: '国', p: 'guó', m: ['nước', 'country'], v: 'nước, quốc gia' },
        { s: '到', p: 'dào', m: ['đến', 'to arrive'], v: 'đến' },
        { s: '说', p: 'shuō', m: ['nói', 'to say'], v: 'nói' },
        { s: '们', p: 'men', m: ['các (hậu tố số nhiều)', 'plural suffix'], v: 'các (hậu tố)' },
        { s: '为', p: 'wèi', m: ['vì', 'for/because'], v: 'vì, cho' },
        { s: '子', p: 'zǐ', m: ['con', 'child/son'], v: 'con, tử' },
        { s: '和', p: 'hé', m: ['và', 'and'], v: 'và' },
        { s: '你们', p: 'nǐ men', m: ['các bạn', 'you (plural)'], v: 'các bạn' },
        { s: '我们', p: 'wǒ men', m: ['chúng tôi', 'we'], v: 'chúng tôi' },
        { s: '他', p: 'tā', m: ['anh ấy', 'he'], v: 'anh ấy' },
        { s: '她', p: 'tā', m: ['cô ấy', 'she'], v: 'cô ấy' },
        { s: '它', p: 'tā', m: ['nó', 'it'], v: 'nó' },
        { s: '什么', p: 'shén me', m: ['cái gì', 'what'], v: 'cái gì' },
        { s: '没', p: 'méi', m: ['không', 'not'], v: 'không, chưa' },
        { s: '都', p: 'dōu', m: ['đều', 'all'], v: 'đều' },
        { s: '会', p: 'huì', m: ['sẽ', 'can/will'], v: 'sẽ, có thể' },
        { s: '就', p: 'jiù', m: ['thì', 'then/right away'], v: 'thì, liền' },
        { s: '也', p: 'yě', m: ['cũng', 'also'], v: 'cũng' },
        { s: '能', p: 'néng', m: ['có thể', 'can'], v: 'có thể' },
        { s: '还', p: 'hái', m: ['vẫn', 'still'], v: 'vẫn, còn' },
        { s: '要', p: 'yào', m: ['muốn', 'to want'], v: 'muốn, cần' },
        { s: '很', p: 'hěn', m: ['rất', 'very'], v: 'rất' },
        { s: '看', p: 'kàn', m: ['xem', 'to look/see'], v: 'xem, nhìn' },
        { s: '吃', p: 'chī', m: ['ăn', 'to eat'], v: 'ăn' },
        { s: '喝', p: 'hē', m: ['uống', 'to drink'], v: 'uống' },
        { s: '去', p: 'qù', m: ['đi', 'to go'], v: 'đi' },
        { s: '想', p: 'xiǎng', m: ['muốn, nghĩ', 'to think/want'], v: 'muốn, nghĩ' },
        { s: '知道', p: 'zhī dào', m: ['biết', 'to know'], v: 'biết' },
        { s: '中国', p: 'zhōng guó', m: ['Trung Quốc', 'China'], v: 'Trung Quốc' },
        { s: '学习', p: 'xué xí', m: ['học tập', 'to study'], v: 'học tập' },
        { s: '工作', p: 'gōng zuò', m: ['công việc', 'work'], v: 'công việc, làm việc' },
        { s: '时间', p: 'shí jiān', m: ['thời gian', 'time'], v: 'thời gian' },
        { s: '朋友', p: 'péng you', m: ['bạn bè', 'friend'], v: 'bạn bè' },
        { s: '谢谢', p: 'xiè xie', m: ['cảm ơn', 'thank you'], v: 'cảm ơn' },
        { s: '再见', p: 'zài jiàn', m: ['tạm biệt', 'goodbye'], v: 'tạm biệt' },
        { s: '先生', p: 'xiān shēng', m: ['ông', 'Mr./sir'], v: 'ông, tiên sinh' },
        { s: '小姐', p: 'xiǎo jiě', m: ['cô', 'Miss'], v: 'cô, tiểu thư' },
        { s: '请', p: 'qǐng', m: ['mời', 'please'], v: 'mời, xin' },
        { s: '问题', p: 'wèn tí', m: ['vấn đề', 'question/problem'], v: 'vấn đề, câu hỏi' },
        { s: '多少', p: 'duō shao', m: ['bao nhiêu', 'how many'], v: 'bao nhiêu' },
        { s: '钱', p: 'qián', m: ['tiền', 'money'], v: 'tiền' },
        { s: '家', p: 'jiā', m: ['nhà', 'home/family'], v: 'nhà, gia đình' },
        { s: '学生', p: 'xué shēng', m: ['học sinh', 'student'], v: 'học sinh' },
        { s: '老师', p: 'lǎo shī', m: ['giáo viên', 'teacher'], v: 'giáo viên' },
        { s: '喜欢', p: 'xǐ huān', m: ['thích', 'to like'], v: 'thích' },
        { s: '吗', p: 'ma', m: ['(trợ từ nghi vấn)', 'question particle'], v: '(trợ từ nghi vấn)' },
        { s: '对不起', p: 'duì bu qǐ', m: ['xin lỗi', 'sorry'], v: 'xin lỗi' },
        { s: '没关系', p: 'méi guān xi', m: ['không sao', "it's fine"], v: 'không sao' },
        { s: '漂亮', p: 'piào liang', m: ['đẹp', 'beautiful'], v: 'đẹp' },
        { s: '高兴', p: 'gāo xìng', m: ['vui', 'happy'], v: 'vui, vui vẻ' },
        { s: '快乐', p: 'kuài lè', m: ['vui vẻ', 'happy/joyful'], v: 'vui vẻ, hạnh phúc' },
        { s: '今天', p: 'jīn tiān', m: ['hôm nay', 'today'], v: 'hôm nay' },
        { s: '明天', p: 'míng tiān', m: ['ngày mai', 'tomorrow'], v: 'ngày mai' },
        { s: '昨天', p: 'zuó tiān', m: ['hôm qua', 'yesterday'], v: 'hôm qua' },
        { s: '现在', p: 'xiàn zài', m: ['bây giờ', 'now'], v: 'bây giờ' },
        { s: '电话', p: 'diàn huà', m: ['điện thoại', 'phone'], v: 'điện thoại' },
        { s: '电脑', p: 'diàn nǎo', m: ['máy tính', 'computer'], v: 'máy tính' },
        { s: '手机', p: 'shǒu jī', m: ['điện thoại di động', 'mobile phone'], v: 'điện thoại di động' },
        { s: '中文', p: 'zhōng wén', m: ['tiếng Trung', 'Chinese language'], v: 'tiếng Trung' },
        { s: '越南', p: 'yuè nán', m: ['Việt Nam', 'Vietnam'], v: 'Việt Nam' },
        { s: '说话', p: 'shuō huà', m: ['nói chuyện', 'to speak'], v: 'nói chuyện' },
        { s: '听', p: 'tīng', m: ['nghe', 'to listen'], v: 'nghe' },
        { s: '读', p: 'dú', m: ['đọc', 'to read'], v: 'đọc' },
        { s: '写', p: 'xiě', m: ['viết', 'to write'], v: 'viết' },
        { s: '爱', p: 'ài', m: ['yêu', 'love'], v: 'yêu' },
        { s: '世界', p: 'shì jiè', m: ['thế giới', 'world'], v: 'thế giới' },
        { s: '生活', p: 'shēng huó', m: ['cuộc sống', 'life'], v: 'cuộc sống' },
        { s: '开始', p: 'kāi shǐ', m: ['bắt đầu', 'to begin'], v: 'bắt đầu' },
        { s: '结束', p: 'jié shù', m: ['kết thúc', 'to end'], v: 'kết thúc' },
        { s: '觉得', p: 'jué de', m: ['cảm thấy', 'to feel/think'], v: 'cảm thấy' },
        { s: '希望', p: 'xī wàng', m: ['hy vọng', 'to hope'], v: 'hy vọng' },
        { s: '可以', p: 'kě yǐ', m: ['có thể', 'can/may'], v: 'có thể' },
        { s: '应该', p: 'yīng gāi', m: ['nên', 'should'], v: 'nên' },
        { s: '因为', p: 'yīn wèi', m: ['bởi vì', 'because'], v: 'bởi vì' },
        { s: '所以', p: 'suǒ yǐ', m: ['cho nên', 'therefore'], v: 'cho nên' },
        { s: '但是', p: 'dàn shì', m: ['nhưng', 'but'], v: 'nhưng mà' },
        { s: '如果', p: 'rú guǒ', m: ['nếu', 'if'], v: 'nếu' },
        { s: '虽然', p: 'suī rán', m: ['mặc dù', 'although'], v: 'mặc dù' },
        { s: '非常', p: 'fēi cháng', m: ['rất', 'very much'], v: 'rất, vô cùng' },
        { s: '已经', p: 'yǐ jīng', m: ['đã', 'already'], v: 'đã' },
        { s: '可能', p: 'kě néng', m: ['có thể', 'maybe'], v: 'có thể, có lẽ' },
        { s: '需要', p: 'xū yào', m: ['cần', 'to need'], v: 'cần' },
        { s: '帮助', p: 'bāng zhù', m: ['giúp đỡ', 'to help'], v: 'giúp đỡ' },
        { s: '重要', p: 'zhòng yào', m: ['quan trọng', 'important'], v: 'quan trọng' },
        { s: '容易', p: 'róng yì', m: ['dễ', 'easy'], v: 'dễ' },
        { s: '困难', p: 'kùn nán', m: ['khó khăn', 'difficult'], v: 'khó khăn' },
        { s: '美丽', p: 'měi lì', m: ['xinh đẹp', 'beautiful'], v: 'xinh đẹp' },
        { s: '健康', p: 'jiàn kāng', m: ['sức khỏe', 'health'], v: 'sức khỏe, khỏe mạnh' },
        { s: '快', p: 'kuài', m: ['nhanh', 'fast'], v: 'nhanh' },
        { s: '慢', p: 'màn', m: ['chậm', 'slow'], v: 'chậm' },
        { s: '多', p: 'duō', m: ['nhiều', 'many'], v: 'nhiều' },
        { s: '少', p: 'shǎo', m: ['ít', 'few'], v: 'ít' },
        { s: '新', p: 'xīn', m: ['mới', 'new'], v: 'mới' },
        { s: '旧', p: 'jiù', m: ['cũ', 'old (things)'], v: 'cũ' },
        { s: '长', p: 'cháng', m: ['dài', 'long'], v: 'dài' },
        { s: '短', p: 'duǎn', m: ['ngắn', 'short'], v: 'ngắn' },
        { s: '热', p: 'rè', m: ['nóng', 'hot'], v: 'nóng' },
        { s: '冷', p: 'lěng', m: ['lạnh', 'cold'], v: 'lạnh' },
        { s: '水', p: 'shuǐ', m: ['nước', 'water'], v: 'nước' },
        { s: '茶', p: 'chá', m: ['trà', 'tea'], v: 'trà' },
        { s: '饭', p: 'fàn', m: ['cơm', 'rice/food'], v: 'cơm' },
        { s: '书', p: 'shū', m: ['sách', 'book'], v: 'sách' },
        { s: '车', p: 'chē', m: ['xe', 'vehicle'], v: 'xe' },
        { s: '路', p: 'lù', m: ['đường', 'road'], v: 'đường' },
        { s: '天', p: 'tiān', m: ['trời', 'sky/day'], v: 'trời, ngày' },
        { s: '月', p: 'yuè', m: ['tháng', 'moon/month'], v: 'tháng, trăng' },
        { s: '年', p: 'nián', m: ['năm', 'year'], v: 'năm' },
        { s: '早上', p: 'zǎo shang', m: ['buổi sáng', 'morning'], v: 'buổi sáng' },
        { s: '下午', p: 'xià wǔ', m: ['buổi chiều', 'afternoon'], v: 'buổi chiều' },
        { s: '晚上', p: 'wǎn shang', m: ['buổi tối', 'evening'], v: 'buổi tối' },
        { s: '医院', p: 'yī yuàn', m: ['bệnh viện', 'hospital'], v: 'bệnh viện' },
        { s: '学校', p: 'xué xiào', m: ['trường học', 'school'], v: 'trường học' },
        { s: '公司', p: 'gōng sī', m: ['công ty', 'company'], v: 'công ty' },
        { s: '飞机', p: 'fēi jī', m: ['máy bay', 'airplane'], v: 'máy bay' },
        { s: '火车', p: 'huǒ chē', m: ['tàu hỏa', 'train'], v: 'tàu hỏa' },
        { s: '音乐', p: 'yīn yuè', m: ['âm nhạc', 'music'], v: 'âm nhạc' },
        { s: '电影', p: 'diàn yǐng', m: ['phim', 'movie'], v: 'phim, điện ảnh' },
        { s: '运动', p: 'yùn dòng', m: ['thể thao', 'sports'], v: 'thể thao, vận động' },
        { s: '历史', p: 'lì shǐ', m: ['lịch sử', 'history'], v: 'lịch sử' },
        { s: '文化', p: 'wén huà', m: ['văn hóa', 'culture'], v: 'văn hóa' },
        { s: '经济', p: 'jīng jì', m: ['kinh tế', 'economy'], v: 'kinh tế' },
        { s: '政治', p: 'zhèng zhì', m: ['chính trị', 'politics'], v: 'chính trị' },
        { s: '社会', p: 'shè huì', m: ['xã hội', 'society'], v: 'xã hội' },
        { s: '科学', p: 'kē xué', m: ['khoa học', 'science'], v: 'khoa học' },
        { s: '技术', p: 'jì shù', m: ['kỹ thuật', 'technology'], v: 'kỹ thuật, công nghệ' },
        { s: '发展', p: 'fā zhǎn', m: ['phát triển', 'development'], v: 'phát triển' },
        { s: '环境', p: 'huán jìng', m: ['môi trường', 'environment'], v: 'môi trường' },
        { s: '安全', p: 'ān quán', m: ['an toàn', 'safety'], v: 'an toàn' },
        { s: '幸福', p: 'xìng fú', m: ['hạnh phúc', 'happiness'], v: 'hạnh phúc' },
        { s: '成功', p: 'chéng gōng', m: ['thành công', 'success'], v: 'thành công' },
        { s: '努力', p: 'nǔ lì', m: ['nỗ lực', 'effort'], v: 'nỗ lực, cố gắng' },
        { s: '方法', p: 'fāng fǎ', m: ['phương pháp', 'method'], v: 'phương pháp' },
        { s: '意思', p: 'yì si', m: ['ý nghĩa', 'meaning'], v: 'ý nghĩa' },
        { s: '关系', p: 'guān xi', m: ['quan hệ', 'relationship'], v: 'quan hệ, mối liên hệ' },
        { s: '机会', p: 'jī huì', m: ['cơ hội', 'opportunity'], v: 'cơ hội' },
        { s: '准备', p: 'zhǔn bèi', m: ['chuẩn bị', 'to prepare'], v: 'chuẩn bị' },
        { s: '介绍', p: 'jiè shào', m: ['giới thiệu', 'to introduce'], v: 'giới thiệu' },
        { s: '比较', p: 'bǐ jiào', m: ['so sánh', 'to compare'], v: 'so sánh, khá' },
        { s: '影响', p: 'yǐng xiǎng', m: ['ảnh hưởng', 'influence'], v: 'ảnh hưởng' },
        { s: '参加', p: 'cān jiā', m: ['tham gia', 'to participate'], v: 'tham gia' },
        { s: '提高', p: 'tí gāo', m: ['nâng cao', 'to improve'], v: 'nâng cao' },
        { s: '注意', p: 'zhù yì', m: ['chú ý', 'to pay attention'], v: 'chú ý' },
        { s: '了解', p: 'liǎo jiě', m: ['hiểu', 'to understand'], v: 'hiểu, tìm hiểu' },
        { s: '认为', p: 'rèn wéi', m: ['cho rằng', 'to think/believe'], v: 'cho rằng, nghĩ rằng' },
        { s: '决定', p: 'jué dìng', m: ['quyết định', 'to decide'], v: 'quyết định' },
        { s: '相信', p: 'xiāng xìn', m: ['tin tưởng', 'to believe'], v: 'tin tưởng' },
        { s: '感觉', p: 'gǎn jué', m: ['cảm giác', 'feeling'], v: 'cảm giác' },
        { s: '记住', p: 'jì zhù', m: ['ghi nhớ', 'to remember'], v: 'ghi nhớ' },
        { s: '忘记', p: 'wàng jì', m: ['quên', 'to forget'], v: 'quên' },
        { s: '回答', p: 'huí dá', m: ['trả lời', 'to answer'], v: 'trả lời' },
        { s: '解释', p: 'jiě shì', m: ['giải thích', 'to explain'], v: 'giải thích' },
        { s: '保护', p: 'bǎo hù', m: ['bảo vệ', 'to protect'], v: 'bảo vệ' },
        { s: '改变', p: 'gǎi biàn', m: ['thay đổi', 'to change'], v: 'thay đổi' },
        { s: '表示', p: 'biǎo shì', m: ['biểu thị', 'to express'], v: 'biểu thị, biểu đạt' },
        { s: '完成', p: 'wán chéng', m: ['hoàn thành', 'to complete'], v: 'hoàn thành' },
        { s: '选择', p: 'xuǎn zé', m: ['lựa chọn', 'to choose'], v: 'lựa chọn' },
        { s: '支持', p: 'zhī chí', m: ['ủng hộ', 'to support'], v: 'ủng hộ' },
        { s: '联系', p: 'lián xì', m: ['liên hệ', 'to contact'], v: 'liên hệ' },
    ];

    for (const e of entries) {
        if (!dictMap.has(e.s)) {
            dictMap.set(e.s, {
                traditional: e.s,
                simplified: e.s,
                pinyin: e.p,
                meanings: e.m,
                vietnamese: e.v,
            });
        }
    }
}

export function lookupWord(word) {
    const dict = loadDictionary();
    const entry = dict.get(word);

    if (entry) {
        return {
            word: entry.simplified,
            traditional: entry.traditional,
            pinyin: entry.pinyin,
            meanings: entry.meanings,
            vietnamese: entry.vietnamese || entry.meanings[0] || '',
            examples: generateExamples(entry.simplified),
        };
    }

    // Fallback: generate pinyin even if word not in dictionary
    try {
        const py = pinyin(word, { toneType: 'symbol', type: 'string' });
        return {
            word,
            traditional: word,
            pinyin: py,
            meanings: [],
            vietnamese: '',
            examples: [],
        };
    } catch {
        return null;
    }
}

function generateExamples(word) {
    // Static example sentences for common words
    const examples = {
        '你好': [
            { zh: '你好，请问你叫什么名字？', pinyin: 'nǐ hǎo, qǐng wèn nǐ jiào shén me míng zi?', vi: 'Xin chào, xin hỏi bạn tên gì?' },
        ],
        '谢谢': [
            { zh: '谢谢你的帮助。', pinyin: 'xiè xie nǐ de bāng zhù.', vi: 'Cảm ơn sự giúp đỡ của bạn.' },
        ],
        '学习': [
            { zh: '我在学习中文。', pinyin: 'wǒ zài xué xí zhōng wén.', vi: 'Tôi đang học tiếng Trung.' },
        ],
        '喜欢': [
            { zh: '我很喜欢中国文化。', pinyin: 'wǒ hěn xǐ huān zhōng guó wén huà.', vi: 'Tôi rất thích văn hóa Trung Quốc.' },
        ],
        '工作': [
            { zh: '他每天都去工作。', pinyin: 'tā měi tiān dōu qù gōng zuò.', vi: 'Anh ấy mỗi ngày đều đi làm.' },
        ],
    };
    return examples[word] || [];
}

export function searchDictionary(query, limit = 20) {
    const dict = loadDictionary();
    const results = [];

    for (const [key, entry] of dict) {
        if (results.length >= limit) break;
        if (
            key.includes(query) ||
            entry.pinyin.toLowerCase().includes(query.toLowerCase()) ||
            entry.meanings.some(m => m.toLowerCase().includes(query.toLowerCase()))
        ) {
            results.push({
                word: entry.simplified,
                pinyin: entry.pinyin,
                meanings: entry.meanings,
                vietnamese: entry.vietnamese || entry.meanings[0] || '',
            });
        }
    }

    return results;
}

const MAX_WORD_LEN = 6;

const CJK_RE = /[\u4e00-\u9fff\u3400-\u4dbf]/;
const CJK_ONLY_RE = /^[\u4e00-\u9fff\u3400-\u4dbf]+$/;

/**
 * Maximum Forward Matching (left-to-right).
 * Tries longest match first (up to MAX_WORD_LEN chars), falls back to single char.
 */
export function forwardMatchTokenize(text) {
    const dict = loadDictionary();
    const tokens = [];
    let i = 0;

    while (i < text.length) {
        const char = text[i];

        // Skip non-Chinese characters — group them as one token
        if (!CJK_RE.test(char)) {
            let j = i + 1;
            while (j < text.length && !CJK_RE.test(text[j])) j++;
            tokens.push({ t: text.slice(i, j), p: '', isWord: false, startChar: i, endChar: j });
            i = j;
            continue;
        }

        // Try longest match first
        let matched = false;
        for (let len = Math.min(MAX_WORD_LEN, text.length - i); len > 1; len--) {
            const candidate = text.slice(i, i + len);
            if (dict.has(candidate)) {
                const entry = dict.get(candidate);
                tokens.push({
                    t: candidate,
                    p: entry.pinyin,
                    isWord: true,
                    startChar: i,
                    endChar: i + len,
                });
                i += len;
                matched = true;
                break;
            }
        }

        // Fallback: single character
        if (!matched) {
            tokens.push({
                t: char,
                p: pinyin(char, { toneType: 'symbol', type: 'string' }),
                isWord: true,
                startChar: i,
                endChar: i + 1,
            });
            i++;
        }
    }

    return tokens;
}

/**
 * Maximum Reverse Matching (right-to-left).
 * Same greedy strategy but starting from the end of the string.
 */
function reverseMatchTokenize(text) {
    const dict = loadDictionary();
    const tokens = [];
    let i = text.length;

    while (i > 0) {
        const char = text[i - 1];

        // Skip non-Chinese characters — group them
        if (!CJK_RE.test(char)) {
            let j = i - 1;
            while (j > 0 && !CJK_RE.test(text[j - 1])) j--;
            tokens.unshift({ t: text.slice(j, i), p: '', isWord: false, startChar: j, endChar: i });
            i = j;
            continue;
        }

        // Try longest match ending at position i
        let matched = false;
        for (let len = Math.min(MAX_WORD_LEN, i); len > 1; len--) {
            const start = i - len;
            const candidate = text.slice(start, i);
            if (dict.has(candidate)) {
                const entry = dict.get(candidate);
                tokens.unshift({
                    t: candidate,
                    p: entry.pinyin,
                    isWord: true,
                    startChar: start,
                    endChar: i,
                });
                i = start;
                matched = true;
                break;
            }
        }

        // Fallback: single character
        if (!matched) {
            tokens.unshift({
                t: char,
                p: pinyin(char, { toneType: 'symbol', type: 'string' }),
                isWord: true,
                startChar: i - 1,
                endChar: i,
            });
            i--;
        }
    }

    return tokens;
}

/**
 * Count single-character Chinese tokens (lower = better segmentation).
 */
function countSingleCharTokens(tokens) {
    return tokens.filter(t => t.isWord && t.t.length === 1).length;
}

/**
 * Bidirectional Maximum Matching (BiMM).
 * Runs forward + reverse matching, picks the result with fewer
 * single-character Chinese tokens. This resolves most greedy-forward errors.
 */
export function segmentChinese(text) {
    const fwd = forwardMatchTokenize(text);
    const rev = reverseMatchTokenize(text);

    // If same token count, prefer forward (default)
    if (fwd.length === rev.length) return fwd;

    // Pick result with fewer single-char tokens
    const fwdSingles = countSingleCharTokens(fwd);
    const revSingles = countSingleCharTokens(rev);

    if (revSingles < fwdSingles) return rev;
    return fwd;
}

/**
 * Given full text and click position, find the best compound word
 * containing the clicked character. Returns best match + alternatives.
 */
export function expandLookup(text, clickIndex) {
    const dict = loadDictionary();
    const candidates = [];

    // Try all substrings of length 1–MAX_WORD_LEN that include clickIndex
    for (let len = MAX_WORD_LEN; len >= 1; len--) {
        for (
            let start = Math.max(0, clickIndex - len + 1);
            start <= Math.min(clickIndex, text.length - len);
            start++
        ) {
            const candidate = text.slice(start, start + len);
            if (!CJK_ONLY_RE.test(candidate)) continue;
            if (dict.has(candidate)) {
                const entry = dict.get(candidate);
                candidates.push({
                    word: entry.simplified,
                    traditional: entry.traditional,
                    pinyin: entry.pinyin,
                    meanings: entry.meanings,
                    vietnamese: entry.vietnamese || entry.meanings[0] || '',
                    examples: generateExamples(entry.simplified),
                    matchLength: len,
                });
            }
        }
    }

    // Deduplicate and sort: prefer longest match
    const seen = new Set();
    const unique = [];
    for (const c of candidates) {
        if (!seen.has(c.word)) {
            seen.add(c.word);
            unique.push(c);
        }
    }

    if (unique.length === 0) {
        const char = text[clickIndex];
        if (char) return lookupWord(char);
        return null;
    }

    const best = unique[0];
    return {
        word: best.word,
        traditional: best.traditional,
        pinyin: best.pinyin,
        meanings: best.meanings,
        vietnamese: best.vietnamese,
        examples: best.examples,
        alternatives: unique.slice(1).map(c => ({
            word: c.word,
            pinyin: c.pinyin,
            meaning: c.vietnamese || c.meanings?.[0] || '',
        })),
    };
}
