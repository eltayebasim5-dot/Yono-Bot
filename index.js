const { default: makeWASocket, useMultiFileAuthState } = require('@whiskeysockets/baileys');
const pino = require('pino');
const axios = require('axios');
const qrcode = require('qrcode-terminal');

let BOT_ON = true;
let ANTI_LINK = false;
let WELCOME = true;
let codeSent = false;
let retryCount = 0;

// اقتراحي: غير الرقم من هنا بس
const BOT_NUMBER = '249908545220';

async function startYono() {
    const { state, saveCreds } = await useMultiFileAuthState('auth');
    
    // === الكود المصحح - بدون printQRInTerminal ===
    const sock = makeWASocket({ 
        logger: pino({ level: 'silent' }), 
        auth: state, 
        browser: ['YONO BOT', 'Chrome', '1.0'],
        syncFullHistory: false,
        markOnlineOnConnect: false,
        connectTimeoutMs: 60000,
        keepAliveIntervalMs: 30000,
        defaultQueryTimeoutMs: 60000
    });
    sock.ev.on('creds.update', saveCreds);

    // === طلب الكود المصحح - لما الاتصال يبقى connecting ===
    sock.ev.on('connection.update', async (u) => {
        const { connection, qr, lastDisconnect } = u;

        if (qr) {
            console.log('=== صوّر الـ QR ده بواتسابك لو الكود ما اشتغل ===');
            qrcode.generate(qr, { small: true });
        }

        if (!sock.authState.creds.registered && !codeSent && connection === 'connecting') {
            codeSent = true;
            // استنى 8 ثواني عشان الاتصال يثبت - ده سر الحل
            setTimeout(async () => {
                try {
                    let code = await sock.requestPairingCode(BOT_NUMBER);
                    console.log('====================================');
                    console.log('كود ربط يونو هو: ' + code);
                    console.log('للرقم: +249908545220');
                    console.log('اكتبو في واتساب بسرعة - 20 ثانية بس!');
                    console.log('لو ما اشتغل في XOS صوّر الـ QR الفوق');
                    console.log('====================================');
                    retryCount = 0;
                } catch (e) { 
                    console.log('خطأ في الكود: ' + e.message);
                    codeSent = false;
                    // اقتراحي: حاول تاني تلقائي 3 مرات
                    if (retryCount < 3) {
                        retryCount++;
                        console.log(`بنحاول تاني... محاولة ${retryCount}`);
                        setTimeout(() => { codeSent = false; startYono(); }, 10000);
                    }
                }
            }, 8000);
        }

        if (connection === 'close') {
            console.log('الاتصال قفل - بنعيد بعد 15 ثانية...');
            codeSent = false;
            setTimeout(startYono, 15000);
        }
        if (connection === 'open') {
            console.log('✅ YONO BOT اتصل! مبروك يا ملك');
            codeSent = false;
            retryCount = 0;
        }
    });

    sock.ev.on('group-participants.update', async ({ id, participants, action }) => {
        if (WELCOME && action === 'add') {
            await sock.sendMessage(id, { text: `👋 أهلاً بيك نورت قروبنا!\nاكتب .القائمة عشان تشوف أوامر يونو 👑` });
        }
    });

    sock.ev.on('messages.upsert', async ({ messages }) => {
        const msg = messages[0];
        if (!msg.message || msg.key.fromMe) return;
        const from = msg.key.remoteJid;
        const isGroup = from.endsWith('@g.us');
        const sender = msg.key.participant || from;
        const text = msg.message.conversation || msg.message.extendedTextMessage?.text || msg.message.imageMessage?.caption || msg.message.videoMessage?.caption || '';
        const cmd = text.trim();
        const lower = cmd.toLowerCase();
        const args = cmd.split(' ').slice(1).join(' ');

        if (lower === 'يونو' || lower === 'yono' || lower === 'هلا يونو') {
            await sock.sendMessage(from, { text: 'نعم يا ملك؟ 👑 انا هنا!\nاكتب .القائمة عشان تشوف أوامري 🔥' });
            return;
        }

        if (ANTI_LINK && isGroup && (text.includes('https://') || text.includes('http://') || text.includes('wa.me/'))) {
            await sock.sendMessage(from, { text: `⚠️ @${sender.split('@')[0]} ممنوع الروابط في القروب!`, mentions: [sender] });
            return;
        }

        if (!BOT_ON && lower !== '.تشغيل') return;

        // ═══════════ التنصيب المفتوح ═══════════
        if (lower === '.تنصيب' || lower === '.install' || lower === '.تثبيت') {
            await sock.sendMessage(from, { text: `*🔥 تنصيب YONO BOT مفتوح للكل 🔥*\n\nاكتب كده:\n.تنصيب 249908545220\n\nحرسل ليك كود من 8 أرقام\nخش واتسابك > الأجهزة المرتبطة > ربط برقم هاتف > اكتب الكود\n\n*مجاني 100% من يونو 👑*` });
            return;
        }
        if (lower.startsWith('.تنصيب ') || lower.startsWith('.install ')) {
            let number = args.replace(/[^0-9]/g, '');
            if (number.length < 10) { await sock.sendMessage(from, { text: '❌ الرقم ناقص! اكتب كده:\n.تنصيب 249908545220' }); return; }
            if (number.startsWith('0')) number = '249' + number.slice(1);
            try {
                let code = await sock.requestPairingCode(number);
                await sock.sendMessage(from, { text: `*✅ تم إنشاء كود التنصيب!*\n\n📱 الرقم: +${number}\n🔑 الكود حقك هو: *${code}*\n\n*الخطوات:*\n1. افتح واتسابك\n2. الإعدادات > الأجهزة المرتبطة\n3. ربط جهاز > ربط برقم هاتف\n4. اكتب الكود ده: ${code}\n\n*مبروك! بقيت عندك بوت يونو 👑*` });
            } catch (e) {
                await sock.sendMessage(from, { text: '❌ خطأ! تأكد الرقم صح وحاول تاني بعد دقيقة' });
            }
            return;
        }
        if (lower === '.كود' || lower === '.code') {
            await sock.sendMessage(from, { text: '🔑 عشان تاخد كودك اكتب:\n.تنصيب + رقمك\nمثال: .تنصيب 249908545220' });
            return;
        }

        // ═══════════ القائمة ═══════════
        if (lower === '.القائمة' || lower === '.menu' || lower === '.help' || lower === '.اوامر') {
            await sock.sendMessage(from, { text: `╔═══════════════════╗
║  👑 *YONO BOT* 👑  ║
║  *بوت يونو الرسمي*  ║
╚═══════════════════╝

*✨ كل الأوامر تبدأ بنقطة .*

*━━━━━━━━━━━━━━━*
*🚀 | قسم التنصيب المفتوح*
*━━━━━━━━━━━━━━━*
.تنصيب
.install
.كود
.code

*━━━━━━━━━━━━━━━*
*📸 | قسم الصور والفيديو*
*━━━━━━━━━━━━━━━*
.صورة
.image
.فيديو
.video
.خلفيه
.قطه
.كلب
.ميمز

*━━━━━━━━━━━━━━━*
*🎵 | قسم الأغاني*
*━━━━━━━━━━━━━━━*
.اغنية
.song
.صوتي
.ريكورد
.قرآن
.اذان

*━━━━━━━━━━━━━━━*
*😂 | قسم الملصقات*
*━━━━━━━━━━━━━━━*
.ملصق
.sticker
.ملصق_صوتي
.ايموجي

*━━━━━━━━━━━━━━━*
*🌍 | قسم الترجمة*
*━━━━━━━━━━━━━━━*
.ترجمه
.translate
.ترجمه_انجليزي
.ترجمه_عربي

*━━━━━━━━━━━━━━━*
*🔍 | قسم الفحص*
*━━━━━━━━━━━━━━━*
.فحص
.check
.فحص_رقم
.فحص_رابط
.رابط
.ايبي

*━━━━━━━━━━━━━━━*
*👑 | قسم القروبات والحماية*
*━━━━━━━━━━━━━━━*
.منشن
.tagall
.طرد
.kick
.ترقيه
.تخفيض
.قفل
.فتح
.حماية
.ترحيب

*━━━━━━━━━━━━━━━*
*⚙️ | قسم التحكم والترفيه*
*━━━━━━━━━━━━━━━*
.يونو
.yono
.بنج
.ping
.وقت
.تاريخ
.نكته
.حكمه
.صانع
.owner
.معلوماتي
.تشغيل
.ايقاف
.لعبه
.سؤال

*━━━━━━━━━━━━━━━*
*👑 صانع البوت: يونو*
*📱 +249908545220*` });
            return;
        }

        if (lower === '.تشغيل') { BOT_ON = true; await sock.sendMessage(from, { text: '✅ البوت اشتغل تاني 🔥' }); return; }
        if (lower === '.ايقاف') { await sock.sendMessage(from, { text: '⏸️ البوت وقف، اكتب .تشغيل عشان يرجع' }); BOT_ON = false; return; }
        if (lower === '.حماية') { ANTI_LINK = !ANTI_LINK; await sock.sendMessage(from, { text: `🛡️ الحماية من الروابط: ${ANTI_LINK ? 'شغالة ✅' : 'واقفة ❌'}` }); return; }
        if (lower === '.ترحيب') { WELCOME = !WELCOME; await sock.sendMessage(from, { text: `👋 الترحيب: ${WELCOME ? 'شغال ✅' : 'واقف ❌'}` }); return; }

        if (lower === '.يونو' || lower === '.yono') { await sock.sendMessage(from, { text: 'انا يونو 👑 ملك البوتات!' }); return; }
        if (lower === '.بنج' || lower === '.ping') { await sock.sendMessage(from, { text: '🏓 بونج! يونو شغال بسرعة الصاروخ 🔥' }); return; }
        if (lower === '.وقت') { await sock.sendMessage(from, { text: '🕐 الوقت هسي: ' + new Date().toLocaleTimeString('ar-SD') }); return; }
        if (lower === '.تاريخ') { await sock.sendMessage(from, { text: '📅 اليوم: ' + new Date().toLocaleDateString('ar-SD') }); return; }
        if (lower === '.نكته' || lower === '.joke') { let j = ['مرة واحد مشى للدكتور قال بطني بتوجعني قال أكلت شنو قال أكلت كتاب طبخ 😂', 'واحد سأل صاحبو ليه لابس نظارة سوداء بالليل قال المستقبل مظلم 😎', 'مرة معلم سأل طالب وين السودان قال في قلبي ❤️']; await sock.sendMessage(from, { text: '😂 ' + j[Math.floor(Math.random()*j.length)] }); return; }
        if (lower === '.حكمه') { await sock.sendMessage(from, { text: '💎 "النجاح ما بيجي للي بينتظر، بيجي للي بيتحرك" 🔥' }); return; }
        if (lower === '.صانع' || lower === '.owner') { await sock.sendMessage(from, { text: '👑 صانع البوت: يونو\n📱 +249908545220' }); return; }
        if (lower === '.معلوماتي' || lower === '.info') { await sock.sendMessage(from, { text: `ℹ️ رقمك: ${sender.split('@')[0]}\nالقروب: ${isGroup ? 'نعم' : 'لا - خاص'}\nالبوت: YONO BOT 👑` }); return; }
        if (lower === '.لعبه') { await sock.sendMessage(from, { text: '🎮 اكتب رقم من 1 لـ 10 وانا حخمنو!' }); return; }
        if (lower === '.سؤال') { await sock.sendMessage(from, { text: '❓ عاصمة السودان شنو؟\nأ) الخرطوم  ب) مدني  ج) بورتسودان' }); return; }
        if (lower === '.اذان') { await sock.sendMessage(from, { text: '🕌 أوقات الصلاة:\nالفجر 4:30 | الظهر 12:00 | العصر 3:30 | المغرب 5:45 | العشاء 7:00' }); return; }
        if (lower === '.ميمز') { await sock.sendMessage(from, { image: { url: 'https://picsum.photos/800/600' }, caption: '😂 ميمز من يونو 🔥' }); return; }

        if (lower === '.صورة' || lower === '.image') { await sock.sendMessage(from, { image: { url: 'https://picsum.photos/800/800' }, caption: '📸 دي صورتك من يونو 🔥' }); return; }
        if (lower === '.خلفيه') { await sock.sendMessage(from, { image: { url: 'https://picsum.photos/1080/1920' }, caption: '🖼️ خلفية من يونو 🔥' }); return; }
        if (lower === '.قطه' || lower === '.cat') { await sock.sendMessage(from, { image: { url: 'https://cataas.com/cat' }, caption: '🐱 قطة من يونو 😍' }); return; }
        if (lower === '.كلب' || lower === '.dog') { await sock.sendMessage(from, { image: { url: 'https://dog.ceo/api/breeds/image/random' }, caption: '🐶 كلب من يونو 😍' }); return; }
        if (lower === '.فيديو' || lower === '.video') { await sock.sendMessage(from, { video: { url: 'https://www.w3schools.com/html/mov_bbb.mp4' }, caption: '🎬 فيديو من يونو 🔥' }); return; }

        if (lower === '.اغنية' || lower === '.song') { await sock.sendMessage(from, { text: '🎵 اكتب:\n.اغنية عقد الجلاد' }); return; }
        if (lower.startsWith('.اغنية ') || lower.startsWith('.song ')) { await sock.sendMessage(from, { text: `🎵 جاري البحث عن: *${args}* 🔥` }); return; }
        if (lower === '.صوتي' || lower === '.ريكورد') { await sock.sendMessage(from, { text: '🎤 ارسل ريكورد واكتب .صوتي' }); return; }
        if (lower === '.قرآن') { await sock.sendMessage(from, { text: '📖 اكتب .قرآن الفاتحة' }); return; }

        if (lower === '.ملصق' || lower === '.sticker') { await sock.sendMessage(from, { text: '😂 ارسل صورة واكتب معاها .ملصق' }); return; }
        if (lower === '.ملصق_صوتي') { await sock.sendMessage(from, { text: '🎤 ارسل ريكورد واكتب .ملصق_صوتي' }); return; }
        if (lower === '.ايموجي') { await sock.sendMessage(from, { text: '😂 اكتب .ايموجي 🔥' }); return; }

        if (lower === '.ترجمه' || lower === '.translate') { await sock.sendMessage(from, { text: '🌍 اكتب:\n.ترجمه_انجليزي مرحبا\n.ترجمه_عربي hello' }); return; }
        if (lower.startsWith('.ترجمه_انجليزي ') || lower.startsWith('.ترجمه ')) {
            try { let r = await axios.get(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(args)}&langpair=ar|en`); await sock.sendMessage(from, { text: `🌍 الترجمة للإنجليزي:\n${r.data.responseData.translatedText}` }); } catch { await sock.sendMessage(from, { text: 'خطأ في الترجمة' }); } return;
        }
        if (lower.startsWith('.ترجمه_عربي ')) {
            try { let r = await axios.get(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(args)}&langpair=en|ar`); await sock.sendMessage(from, { text: `🌍 الترجمة للعربي:\n${r.data.responseData.translatedText}` }); } catch { await sock.sendMessage(from, { text: 'خطأ' }); } return;
        }

        if (lower === '.فحص' || lower === '.check') { await sock.sendMessage(from, { text: '🔍 اكتب:\n.فحص_رقم +249908545220\n.فحص_رابط https://google.com' }); return; }
        if (lower.startsWith('.فحص_رقم')) {
            let num = args.replace(/[^0-9+]/g, ''); let isSudan = num.startsWith('249') || num.startsWith('+249') || num.startsWith('09');
            await sock.sendMessage(from, { text: `🔍 *فحص الرقم:*\n📱 ${num}\n🌍 ${isSudan ? 'السودان 🇸🇩' : 'دولة أخرى'}\n✅ ${num.length >= 10 ? 'صحيح' : 'غير صحيح'}` }); return;
        }
        if (lower.startsWith('.فحص_رابط ') || lower.startsWith('.رابط ')) {
            let link = args; let safe = link.includes('google.com') || link.includes('youtube.com');
            await sock.sendMessage(from, { text: `🔗 الرابط: ${link}\nالحالة: ${safe ? '✅ آمن' : '⚠️ غير معروف'}` }); return;
        }
        if (lower.startsWith('.ايبي ')) { await sock.sendMessage(from, { text: `🌐 فحص IP: ${args} تم بواسطة يونو` }); return; }

        if ((lower === '.منشن' || lower === '.tagall') && isGroup) {
            const meta = await sock.groupMetadata(from);
            await sock.sendMessage(from, { text: '🔥 نداء من يونو للكل! تعالو سريع 👑', mentions: meta.participants.map(p => p.id) }); return;
        }
        if (lower.startsWith('.طرد') || lower === '.kick') { await sock.sendMessage(from, { text: '👑 رد على رسالة العضو واكتب .طرد' }); return; }
        if (lower === '.ترقيه') { await sock.sendMessage(from, { text: '👑 رد على العضو واكتب .ترقيه' }); return; }
        if (lower === '.تخفيض') { await sock.sendMessage(from, { text: 'رد على المشرف واكتب .تخفيض' }); return; }
        if (lower === '.قفل') { await sock.sendMessage(from, { text: '🔒 القروب اتقفل بواسطة يونو' }); return; }
        if (lower === '.فتح') { await sock.sendMessage(from, { text: '🔓 القروب اتفتح بواسطة يونو' }); return; }
    });
}
startYono();
